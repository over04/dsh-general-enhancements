import {bulkPath, bulkProtocol, cleanView, decodeBadRequest, decodeView, draftKey, tabKey, validTab,
  type Action, type BadRequest, type View} from './batch-protocol.js'

export function getStored(key: string): string | null {
  try { return sessionStorage.getItem(key) } catch { return null }
}
export function setStored(key: string, value: string | null): void {
  try { if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key,value) }
  catch { /* The update works without browser storage; a reload cannot reopen its UI. */ }
}
function tabId(): string {
  const current = getStored(tabKey)
  if (validTab(current)) return current
  const id = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')
  setStored(tabKey,id)
  return id
}
export function bulkEndpoint(base: string, origin: string): URL {
  // Match the host page's <base>, as the native client does. Never send a
  // preview ticket or body to another origin.
  const url = new URL(bulkPath.slice(1),base)
  if (url.origin !== origin) throw Error('invalid update service origin')
  return url
}
function readDraft(): Set<string> | undefined {
  try {
    const stored: unknown = JSON.parse(getStored(draftKey) ?? 'null')
    if (Array.isArray(stored) && stored.every(key => typeof key === 'string')) return new Set(stored)
  } catch { /* A missing draft must not prevent a preview. */ }
}

type Problem = 'connection' | 'timeout' | 'route' | 'service' | 'access' | 'missing' | 'request' | 'version'
export interface ClientState {
  view: View; selected: readonly number[]; pending: boolean; write?: Action['action']; problem?: Problem
  status?: number; issue?: BadRequest; tracking: boolean
}
type Listener = () => void
export class BulkClient {
  private readonly id = tabId()
  private state: ClientState = {view:cleanView(),selected:[],pending:false,tracking:false}
  private listeners = new Set<Listener>()
  private active?: AbortController
  private visible = false
  private disposed = false
  private timer?: number
  private expiry?: number
  private deadline = 0
  private failures = 0
  private draft = readDraft()
  private remember(view: View, selected: readonly number[]) {
    this.draft = new Set(selected.flatMap(i => view.items[i]?.key ?? []))
    setStored(draftKey,JSON.stringify([...this.draft]))
  }
  forgetSelection() {
    this.draft = undefined
    setStored(draftKey,null)
  }
  private selection(view: View): readonly number[] {
    if (view.phase === 'refreshing') return this.state.selected
    if (view.phase !== 'ready' || !view.ticket || view.protocol !== bulkProtocol) return []
    const next = view.items.flatMap((item,i) => !this.draft || item.key && this.draft.has(item.key) ? [i] : [])
    if (!view.stale && view.items.length) this.remember(view,next)
    return next
  }
  get = () => this.state
  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  private patch(update: Partial<ClientState>) {
    if (this.disposed) return
    this.state = {...this.state,...update}
    for (const listener of this.listeners) listener()
  }
  monitor(visible: boolean, recovering = false) {
    this.visible = visible
    if (recovering) {
      this.patch({pending:true})
      void this.request()
    }
    if (!recovering) this.schedule()
  }
  preview = (mode?: 'force'|'failed') => {
    if (this.state.tracking || this.state.view.phase === 'running') return
    void this.request({action:'preview',mode})
  }
  retry = () => {
    const {view,problem,tracking} = this.state
    if (tracking || view.phase === 'running' || problem === 'connection' || problem === 'timeout') void this.request()
    else this.preview(!problem && view.unread && !view.issues.some(i=>i.reason==='conflict') ? 'failed' : 'force')
  }
  private changeSelection(selected: number[]) {
    const {pending,view,tracking} = this.state
    if (pending || tracking || view.phase !== 'ready' || view.stale || !view.ticket) return
    this.remember(view,selected)
    this.patch({selected})
  }
  select = (index: number, checked: boolean) => {
    const {selected,view} = this.state
    if (!Number.isInteger(index) || index < 0 || index >= view.items.length) return
    this.changeSelection(checked ? [...new Set([...selected,index])].sort((a,b) => a-b) : selected.filter(i => i !== index))
  }
  selectAll = (checked: boolean) => this.changeSelection(checked ? this.state.view.items.map((_,index) => index) : [])
  start = () => {
    const {view,selected,problem,tracking,pending} = this.state
    if (this.deadline && Date.now() >= this.deadline) { this.patch({view:{...view,stale:true}}); return }
    if (view.phase === 'ready' && view.protocol === bulkProtocol && view.ticket &&
        !view.stale && !problem && !tracking && !pending && selected.length) {
      void this.request({action:'start',ticket:view.ticket,selected:[...selected]})
    }
  }
  stop = () => {
    const view = this.state.view
    if (view.phase === 'running' && view.ticket) void this.request({action:'stop',ticket:view.ticket})
  }
  dispose(): void {
    this.disposed = true
    window.clearTimeout(this.expiry)
    window.clearTimeout(this.timer)
    this.active?.abort()
    this.listeners.clear()
  }
  private schedule() {
    window.clearTimeout(this.timer)
    if (this.disposed || this.active) return
    const {problem,view,tracking} = this.state
    const transient = problem === 'timeout' || problem === 'connection'
    if (problem && !transient) return
    const busy = tracking || view.phase === 'running' || view.phase === 'refreshing'
    if (!busy && !transient) return
    if (!this.visible && transient && this.failures >= 5) return
    const delay = transient ? Math.min(15000,1000 * 2 ** Math.min(4,this.failures++))
      : !this.visible || document.hidden ? 2500 : 650
    this.timer = window.setTimeout(() => { void this.request() },delay)
  }
  private expire(view: View) {
    window.clearTimeout(this.expiry)
    this.deadline = 0
    if (view.phase!=='ready' || view.stale || view.expiresIn===undefined) return
    this.deadline = Date.now()+view.expiresIn
    this.expiry=window.setTimeout(() => {
      if (this.state.view === view) this.patch({view:{...view,stale:true}})
    },view.expiresIn)
  }
  private async request(action?: Action): Promise<void> {
    if (this.disposed || this.state.write || (!action && this.active)) return
    window.clearTimeout(this.timer)
    if (action) {
      this.active?.abort()
      this.patch({pending:true,write:action.action,problem:undefined,status:undefined,issue:undefined,
        ...(action.action === 'start' ? {tracking:true} : {}),
        ...(action.action === 'preview' && this.state.view.phase === 'done' ? {view:cleanView(),selected:[]} : {})})
    } else if (this.state.problem) this.patch({pending:true})
    const control = this.active = new AbortController()
    // Only bound a stalled exchange. A slow index or install has no UI deadline.
    // After a lost response, only poll status. Never resubmit a command.
    const timeout = window.setTimeout(() => control.abort(),30_000)
    let stage: 'route' | 'network' | 'response' = 'route'
    try {
      const endpoint = bulkEndpoint(document.baseURI,location.origin)
      stage = 'network'
      const response = await fetch(endpoint,{
        method:'POST', cache:'no-store', credentials:'same-origin', redirect:'manual', signal:control.signal,
        headers:{'content-type':'application/json'}, body:JSON.stringify({tab:this.id,...(action ?? {action:'status'})}),
      })
      if (this.active !== control || this.disposed) return
      stage = 'response'
      const http = response.status
      if (http === 401 || http === 403) { this.patch({problem:'access',status:http}); return }
      if (http === 404 || http === 405 || response.type === 'opaqueredirect') {
        this.patch({problem:'route',status:http || undefined}); return
      }
      const isJSON = /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')
      if (http === 400) {
        const reply = isJSON ? await response.json().catch(() => undefined) : undefined
        if (this.active !== control || this.disposed) return
        if (typeof reply?.protocol === 'number' && reply.protocol !== bulkProtocol) {
          this.patch({problem:'version',status:http})
          return
        }
        const issue = decodeBadRequest(reply)
        // A recognized rejection happened before start was accepted. For an
        // unrecognized proxy reply, keep the receipt/retry read-only.
        this.patch({problem:'request',status:http,issue,
          ...(issue && action?.action === 'start' ? {tracking:false} : {})})
        return
      }
      if (http===408 || http===429 || http>=500) {
        this.patch({problem:'connection',status:http})
        return
      }
      if (!response.ok && http !== 409) { this.patch({problem:'service',status:http}); return }
      if (!isJSON) {
        this.patch({problem:'route',status:http}); return
      }
      const view = decodeView(await response.json())
      if (this.active !== control || this.disposed) return
      this.failures=0
      this.expire(view)
      const missing = view.phase === 'idle'
      const replaced = http===409 && view.ticket!==this.state.view.ticket
      this.patch({view, selected:this.selection(view), tracking:view.phase === 'running',
        problem:view.protocol !== bulkProtocol ? 'version' : missing ? 'missing' : replaced ? 'request' : undefined,
        status:undefined,issue:undefined})
    } catch {
      if (this.active === control) {
        const problem = control.signal.aborted ? 'timeout' : stage === 'route' ? 'route'
          : stage === 'response' ? 'service' : 'connection'
        this.patch({problem,status:undefined})
      }
    } finally {
      window.clearTimeout(timeout)
      if (this.active === control) {
        this.active = undefined
        this.patch({pending:false,write:undefined})
        this.schedule()
      }
    }
  }
}
