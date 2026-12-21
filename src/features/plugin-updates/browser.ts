import {bulkPath, bulkProtocol, cleanView, decodeBadRequest, decodeView, draftKey, tabHeader, tabKey, validSelection, validTab,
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
function selection(view: View): readonly number[] {
  if (view.phase !== 'ready' || !view.ticket) return []
  try {
    const saved = JSON.parse(getStored(draftKey) ?? 'null') as {ticket?: unknown; selected?: unknown} | null
    if (saved?.ticket === view.ticket && validSelection(saved.selected) &&
        saved.selected.every(index => index < view.items.length)) return saved.selected
  } catch { /* malformed storage does not make the module unusable */ }
  return view.items.map((_,index) => index)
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
  private recovering = false
  private disposed = false
  private timer?: number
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
      this.recovering = true
      this.patch({pending:true})
      void this.request()
    }
    if (!visible) window.clearTimeout(this.timer)
    else if (!recovering) this.schedule()
  }
  preview = () => {
    if (this.state.tracking || this.state.view.phase === 'running') return
    this.recovering = false
    void this.request({action:'preview'})
  }
  retry = () => {
    if (this.state.tracking || this.state.view.phase === 'running') void this.request()
    else this.preview()
  }
  private changeSelection(selected: number[]) {
    const {pending,view,tracking} = this.state
    if (pending || tracking || view.phase !== 'ready' || view.stale || !view.ticket) return
    setStored(draftKey,JSON.stringify({ticket:view.ticket,selected}))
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
    window.clearTimeout(this.timer)
    this.active?.abort()
    this.listeners.clear()
  }
  private schedule() {
    window.clearTimeout(this.timer)
    if (this.disposed || !this.visible) return
    const {problem,view,tracking} = this.state
    // Before confirmation, let the user retry explicitly rather than polling a
    // wrong address forever. After confirming, only query the receipt.
    if (problem === 'access' || problem === 'route' || problem === 'service' || problem === 'request' || problem === 'version') return
    const busy = view.phase === 'running' || (view.phase === 'refreshing' && !problem)
    if (tracking || busy || this.recovering && (problem === 'timeout' || problem === 'connection')) {
      this.timer = window.setTimeout(() => { void this.request() },problem || document.hidden ? 2200 : 600)
    }
  }
  private async request(action?: Action): Promise<void> {
    if (this.disposed || this.state.write || (!action && this.active)) return
    window.clearTimeout(this.timer)
    if (action) {
      this.active?.abort()
      this.patch({pending:true,write:action.action,problem:undefined,status:undefined,issue:undefined,
        ...(action.action === 'start' ? {tracking:true} : {}),
        ...(action.action === 'preview' ? {view:cleanView(),selected:[]} : {})})
    } else if (this.state.problem) this.patch({pending:true})
    const control = this.active = new AbortController()
    const timeout = window.setTimeout(() => control.abort(),7000)
    let stage: 'route' | 'network' | 'response' = 'route'
    try {
      const endpoint = bulkEndpoint(document.baseURI,location.origin)
      const headers: Record<string,string> = {[tabHeader]:this.id}
      if (action) headers['content-type'] = 'application/json'
      stage = 'network'
      const response = await fetch(endpoint,{
        method:action ? 'POST' : 'GET', cache:'no-store', credentials:'same-origin', headers, redirect:'manual',
        signal:control.signal, ...(action ? {body:JSON.stringify(action)} : {}),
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
        const issue = isJSON ? decodeBadRequest(await response.json().catch(() => undefined)) : undefined
        if (this.active !== control || this.disposed) return
        // A recognized rejection happened before start was accepted. For an
        // unrecognized proxy reply, keep the receipt/retry read-only.
        this.patch({problem:'request',status:http,issue,
          ...(issue && action?.action === 'start' ? {tracking:false} : {})})
        return
      }
      if (!response.ok && http !== 409) { this.patch({problem:'service',status:http}); return }
      if (!isJSON) {
        this.patch({problem:'route',status:http}); return
      }
      const view = decodeView(await response.json())
      if (this.active !== control || this.disposed) return
      const missing = view.phase === 'idle' && (this.recovering || this.state.tracking)
      this.patch({view, selected:selection(view), tracking:view.phase === 'running',
        problem:view.protocol !== bulkProtocol ? 'version' : missing ? 'missing' : undefined, status:undefined,issue:undefined})
      this.recovering = false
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
