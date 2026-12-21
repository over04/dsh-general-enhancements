import {bulkPath, cleanView, decodeView, tabHeader, tabKey, validTab, type Action, type View} from './batch-protocol.js'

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
export interface ClientState {
  view: View; pending: boolean; write?: Action['action']; problem?: 'connection' | 'service' | 'missing'
}
type Listener = () => void
export class BulkClient {
  private readonly id = tabId()
  private state: ClientState = { view:cleanView(),pending:false }
  private listeners = new Set<Listener>()
  private active?: AbortController
  private writing = false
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
  preview = () => { this.recovering = false; void this.request({action:'preview'}) }
  start = () => {
    const view = this.state.view
    if (view.phase === 'ready' && view.ticket && !view.stale) void this.request({action:'start',ticket:view.ticket})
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
    const {problem, view} = this.state
    if (problem === 'connection' || view.phase === 'running' || view.phase === 'refreshing') {
      this.timer = window.setTimeout(() => { void this.request() },document.hidden ? 1800 : 600)
    }
  }
  private async request(action?: Action): Promise<void> {
    if (this.disposed || this.writing || (!action && this.active)) return
    window.clearTimeout(this.timer)
    if (action) {
      this.writing = true
      this.active?.abort()
      this.patch({pending:true,write:action.action,problem:undefined})
    }
    const control = this.active = new AbortController()
    const timeout = window.setTimeout(() => control.abort(),7000)
    try {
      const headers: Record<string,string> = {[tabHeader]:this.id}
      if (action) headers['content-type'] = 'application/json'
      const response = await fetch(bulkPath,{
        method:action ? 'POST' : 'GET', cache:'no-store', credentials:'same-origin', headers,
        signal:control.signal, ...(action ? {body:JSON.stringify(action)} : {}),
      })
      if (this.active !== control || this.disposed) return
      if (response.status === 401 || response.status === 403 || response.status === 404) {
        this.patch({problem:'service'})
        return
      }
      if (!response.ok && response.status !== 409) throw Error('bulk status unavailable')
      const view = decodeView(await response.json())
      if (this.active !== control || this.disposed) return
      this.patch({view,problem:view.phase === 'idle' && (this.recovering || action?.action === 'start') ? 'missing' : undefined})
      this.recovering = false
    } catch {
      // A lost response cannot prove the Host did not start. Do not
      // replay any write. Read the same tab's receipt instead.
      if (this.active === control) this.patch({problem:'connection'})
    } finally {
      window.clearTimeout(timeout)
      if (this.active === control) {
        this.active = undefined
        this.writing = false
        this.patch({pending:false,write:undefined})
        this.schedule()
      }
    }
  }
}
