/** Owner-only bulk updates, kept in the DSH Host across browser reloads. */
import {randomUUID} from 'node:crypto'
import type {Disposer, EffectScope, HostConnection} from '../../shared/host.js'
import {bulkPath, bulkProtocol, cleanView, decodeAction, maxActionBytes, validTab, viewOf, type BadRequest} from './batch-protocol.js'
import {PlanCache} from './plan.js'
import {Queue} from './queue.js'
import {enableDiscoverRevalidation,readingPlan} from './discover-refresh.js'
import {bindManager, bindMarket, readStep, record, type Manager, type Market, type PluginManager, type PluginMarket} from './service.js'

interface HostScope extends EffectScope {
  connection: HostConnection
  pluginManager: PluginManager
  on(event: 'plugin-manager/update-state', callback: (value: unknown) => void): Disposer
  on(event: 'plugin-manager/changed' | 'plugin-market/changed', callback: () => void): Disposer
  inject(uses: ['pluginMarket'], callback: (scope: EffectScope & {pluginMarket: PluginMarket}) => void): void
}
export interface BulkHostContext {
  inject(uses: ['connection','pluginManager'], callback: (scope: HostScope) => void): void
}
interface Run {
  queue: Queue; lastSeen: number; ticket?: string
}
const keep = 24 * 60 * 60_000
const previewAge = 15 * 60_000
const cap = 24
const json = (value: unknown, status = 200) =>
  Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
const bad = (error: BadRequest) => json({protocol:bulkProtocol,error},400)

export function makeRuns(manager: Manager, now = Date.now) {
  const runs = new Map<string, Run>()
  const cache = new PlanCache()
  let market: Market | undefined
  let busy = false
  let alive = true
  function snapshot(run: Run, status = 200) {
    const state = run.queue.get()
    const view = viewOf(state,run.ticket)
    if (state.phase === 'ready' && state.plan && !view.stale) {
      view.expiresIn = Math.max(0,state.plan.at + previewAge - now())
      view.stale = view.expiresIn === 0
    }
    return json(view,status)
  }
  async function guard(action: () => Promise<void>) {
    if (busy || !alive) return false
    busy = true
    try { await action(); return true }
    finally { busy = false }
  }
  function trim() {
    const inactive = [...runs].filter(([,run]) => {
      const {phase} = run.queue.get()
      return phase !== 'running' && phase !== 'refreshing'
    }).sort(([,a],[,b]) => a.lastSeen-b.lastSeen)
    for (const [id,run] of inactive) {
      if (run.lastSeen < now() - keep) { run.queue.dispose(); runs.delete(id) }
    }
    if (runs.size >= cap) {
      const oldest = inactive.find(([id]) => runs.has(id))
      if (oldest) { oldest[1].queue.dispose(); runs.delete(oldest[0]) }
    }
  }
  async function fetch(request: Request): Promise<Response> {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return json(null,415)
    let raw: unknown
    try {
      const body = await request.text()
      if (Buffer.byteLength(body) > maxActionBytes) return json(null,413)
      raw = JSON.parse(body)
    } catch { return bad('body') }
    if (!alive || request.signal.aborted) return json(null,503)
    const {tab:id, ...payload} = record(raw) ?? {}
    if (!validTab(id)) return bad('tab')
    const action = decodeAction(payload)
    if (!action) return bad('action')

    let run = runs.get(id)
    if (!run) {
      if (action.action !== 'preview') return json(cleanView(),action.action === 'status' ? 200 : 409)
      trim()
      if (runs.size >= cap) return json(null,429)
      const queue = new Queue(manager,guard,randomUUID,cache)
      queue.setMarket(market)
      run = {queue,lastSeen:now()}
      runs.set(id,run)
    }
    run.lastSeen = now()
    const {queue} = run
    const {phase,plan,stale} = queue.get()
    if (action.action === 'status') return snapshot(run)
    if (action.action === 'preview') {
      if (phase !== 'running' && phase !== 'refreshing') {
        run.ticket = randomUUID()
        void queue.refresh(action.mode)
      }
      return snapshot(run)
    }
    if (action.ticket !== run.ticket) return snapshot(run,409)
    if (action.action === 'stop') {
      queue.stop()
      return snapshot(run)
    }
    // A repeated confirmation reads the existing result, even after completion.
    if (phase === 'running' || phase === 'done') return snapshot(run)
    if (phase !== 'ready' || stale || !plan || plan.at + previewAge <= now()) return snapshot(run,409)
    const candidates = plan.rows.flatMap(row => row.candidate ?? [])
    if (action.selected.some(index => index >= candidates.length)) return bad('selection')
    void queue.start(action.selected.map(index => candidates[index]))
    return snapshot(run)
  }
  return {
    fetch,
    setMarket(next: Market | undefined) {
      cache.clear()
      market = next
      for (const {queue} of runs.values()) queue.setMarket(market)
    },
    indexChanged() {
      cache.git.clear()
      for (const {queue} of runs.values()) if (queue.get().phase==='ready' && queue.get().plan?.sources.length) queue.invalidate()
    },
    progress(raw: unknown) {
      const event = readStep(raw)
      if (event) for (const {queue} of runs.values()) queue.progress(event.requestId,event.step)
    },
    change(stopActive: boolean) { cache.clear(); for (const {queue} of runs.values()) queue.invalidate(stopActive) },
    dispose() { alive = false; cache.clear(); for (const {queue} of runs.values()) queue.dispose(); runs.clear() },
  }
}
export function mountBulkUpdatesHost(ctx: BulkHostContext): void {
  ctx.inject(['connection','pluginManager'], scope => {
    const runs = makeRuns(bindManager(scope.pluginManager))
    scope.effect(() => {
      // Connection enforces POST, origin and owner access. Desktop removes
      // Origin and Sec-Fetch-Site when forwarding an admitted app request.
      const release = scope.connection.fetch.register({
        path:bulkPath, methods:['POST'], requestBody:'buffered', fetch:runs.fetch,
      })
      const progress = scope.on('plugin-manager/update-state', runs.progress)
      const change = scope.on('plugin-manager/changed', () => runs.change(false))
      return () => { runs.dispose(); progress(); change(); return release() }
    },'dsh-general-bulk-update-queue')
    scope.inject(['pluginMarket'], market => {
      market.effect(() => {
        const restore = enableDiscoverRevalidation(market.pluginMarket,runs.indexChanged)
        const source = bindMarket(market.pluginMarket)
        runs.setMarket({...source,page:(url,opts)=>readingPlan(()=>source.page(url,opts))})
        const change = scope.on('plugin-market/changed', () => runs.change(true))
        return () => { change(); restore(); runs.setMarket(undefined) }
      },'dsh-general-bulk-update-indexes')
    })
  })
}
