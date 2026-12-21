/** Owner-only bulk updates, kept in the DSH Host across browser reloads. */
import {randomUUID} from 'node:crypto'
import type {Disposer, EffectScope, HostConnection} from '../../shared/host.js'
import {bulkPath, bulkProtocol, cleanView, decodeAction, maxActionBytes, validTab, viewOf, type BadRequest} from './batch-protocol.js'
import {PlanCache} from './plan.js'
import {Queue} from './queue.js'
import {enableDiscoverRevalidation,readingPlan} from './discover-refresh.js'
import {bindManager, bindMarket, readStep, record, type Manager, type Market} from './service.js'

interface HostScope extends EffectScope {
  connection: HostConnection
  pluginManager: unknown
  on(event: 'plugin-manager/update-state', callback: (value: unknown) => void): Disposer
  on(event: 'plugin-manager/changed' | 'plugin-market/changed', callback: () => void): Disposer
  inject(uses: ['pluginMarket'], callback: (scope: EffectScope & {pluginMarket: unknown}) => void): void
}
export interface BulkHostContext {
  inject(uses: ['connection','pluginManager'], callback: (scope: HostScope) => void): void
}
interface Run {
  queue: Queue; lastSeen: number; ticket?: string; started?: string
}
const keep = 24 * 60 * 60_000
const previewAge = 15 * 60_000
const cap = 24
const json = (value: unknown, status = 200) =>
  Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
const bad = (error: BadRequest) => json({protocol:bulkProtocol,error},400)
function browserPost(request: Request): boolean {
  // DSH Connection has already authenticated this request as an owner and
  // checked its ingress Host/Origin. Also refuse cross-site browser writes.
  const site = request.headers.get('sec-fetch-site'), origin = request.headers.get('origin')
  if (site && site !== 'same-origin') return false
  if (!origin) return site === 'same-origin'
  try {
    const page = new URL(origin)
    return page.origin === origin && (page.protocol === 'http:' || page.protocol === 'https:') &&
      (site === 'same-origin' || page.host === request.headers.get('host'))
  } catch { return false }
}

export function makeRuns(manager: Manager, now = Date.now) {
  const runs = new Map<string, Run>()
  const cache = new PlanCache()
  let market: Market | undefined
  let busy = false
  let alive = true
  function snapshot(run: Run) {
    const state = run.queue.get()
    if (state.phase === 'ready' && state.plan && state.plan.at < now()-previewAge && !state.stale) run.queue.invalidate()
    const view=viewOf(run.queue.get(),run.ticket)
    if (state.phase==='ready' && state.plan && !view.stale) view.expiresIn=Math.max(0,state.plan.at+previewAge-now())
    return json(view)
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
    if (!alive) return json(null,503)
    if (request.method !== 'POST') return json(null,405)
    if (!browserPost(request)) return json(null,403)
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return json(null,415)
    if (Number(request.headers.get('content-length') ?? '0') > maxActionBytes) return json(null,413)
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
    // A status check never creates a queue, starts a refresh or submits work.
    if (action.action === 'status') {
      if (!run) return json(cleanView())
      run.lastSeen = now()
      return snapshot(run)
    }
    if (action.action === 'preview') {
      if (!run) {
        trim()
        if (runs.size >= cap) return json(null,429)
        const queue = new Queue(manager,guard,randomUUID,cache)
        queue.setMarket(market)
        run = {queue,lastSeen:now()}
        runs.set(id,run)
      }
      run.lastSeen = now()
      const {phase} = run.queue.get()
      if (phase !== 'running' && phase !== 'refreshing') {
        run.ticket = randomUUID()
        run.started = undefined
        void run.queue.refresh(action.mode)
      }
      return snapshot(run)
    }

    if (!run) return json(cleanView(),409)
    run.lastSeen = now()
    if (action.ticket !== run.ticket) return json(viewOf(run.queue.get(),run.ticket),409)
    if (action.action === 'stop') {
      run.queue.stop()
      return snapshot(run)
    }
    // Selection is by index in this tab's ticket-bound snapshot, never
    // a package, registry, Git spec, build approval, or version from the browser.
    if (run.started === action.ticket) return snapshot(run)
    const s = run.queue.get()
    if (s.phase !== 'ready' || s.stale || !s.plan || !s.plan.rows.some(row => row.candidate)) {
      return json(viewOf(s,run.ticket),409)
    }
    if (s.plan.at < now() - previewAge) {
      run.queue.invalidate()
      return json(viewOf(run.queue.get(),run.ticket),409)
    }
    const candidates = s.plan.rows.flatMap(row => row.candidate ? [row.candidate] : [])
    if (action.selected.some(index => index >= candidates.length)) return bad('selection')
    run.started = action.ticket
    void run.queue.start(s.plan,action.selected)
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
    const runs = makeRuns(bindManager(scope.pluginManager,'host'))
    scope.effect(() => {
      // Exact Connection fetch routes are owner-only in the supported DSH
      // runtimes (rpc-host.ts's shared handler), unlike resources or gateway
      // methods for guests. This route is not registered on a webserver.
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
        const source = bindMarket(market.pluginMarket,'host')
        runs.setMarket({...source,page:(url,opts)=>readingPlan(()=>source.page(url,opts))})
        const change = scope.on('plugin-market/changed', () => runs.change(true))
        return () => { change(); restore(); runs.setMarket(undefined) }
      },'dsh-general-bulk-update-indexes')
    })
  })
}
