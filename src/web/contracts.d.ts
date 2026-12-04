
interface DshToolEventData {
  callId?: string
  subCallId?: string
  rootCallId?: string
  turn?: number
  step?: number
  name?: string
  arguments?: unknown
  error?: {code?: string; reason?: string}
  content?: unknown
  isError?: boolean
  reason?: {kind?: string}
  attemptId?: string | number
  chunk?: {type: string; id?: string}
  message?: {source?: {callId?: string}; callId?: string; content?: unknown; isError?: boolean}
}

interface DshToolEventEntry {event: {type: string; data: DshToolEventData; time: number; surfaceOp?: string | {op: string}}}
interface DshToolSessionSnapshot {
  revision: number
  entries: readonly DshToolEventEntry[]
  change?: {kind: 'append' | 'prepend'; entries: readonly DshToolEventEntry[]}
    | {kind: 'replace'; entries?: readonly DshToolEventEntry[]}
    | {kind: 'settle-assistant'; entry?: DshToolEventEntry; attemptId: string | number}
}

interface DshToolEventSource {
  getSnapshot(): DshToolSessionSnapshot
  subscribe(listener: () => void): () => void
}

interface DshToolSessions {
  binding(id: string): {eventSource?: DshToolEventSource} | undefined
}

/** Structural contract supplied by DSH's injected browser module loader. */
interface DshBrowserModules {}
interface DshBrowserChunk {
  mount(sessions: DshToolSessions): () => void
}

interface DshBrowserRequire {
  <Name extends keyof DshBrowserModules>(name: Name): DshBrowserModules[Name]
  async(path: './client.toolduration.js' | './client.toolgroup.js' | './client.toolpreview.js'): Promise<DshBrowserChunk>
}

interface Window {
  __ModuleLoader__: {
    load(definition: {
      id: string
      chunk?: 'client.toolduration.js' | 'client.toolgroup.js' | 'client.toolpreview.js'
      factory(require: DshBrowserRequire): object
    }): void
  }
}
