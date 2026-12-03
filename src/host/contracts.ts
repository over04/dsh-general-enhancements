// Structural subset of the DSH RC and alpha host extension contracts. These
// types address only the public fields this plugin consumes; opaque tool
// arguments, execution responses and service results are narrowed before use.
export type Disposer = () => unknown
export type Next = () => Promise<unknown>
export interface FetchRoute {
  path: string
  methods: readonly string[]
  requestBody: 'buffered'
  fetch(request: Request): Response | Promise<Response>
}
export interface HostConnection {
  fetch: { register(route: FetchRoute): Disposer }
}
export interface Execution {
  callId: string
  name: string
  arguments: unknown
  signal: AbortSignal
  rootCallId?: string | null
  toolStep?: object
  toolSet?: object
  agent?: { id?: string; session?: {id?: string}; ctx?: ForeignServices }
  definition?: ToolSchema
  schema?: ToolSchema
}
export interface ToolParameter {
  type?: string
  description?: string
}
export interface ToolParameters {
  properties?: Record<string, ToolParameter>
  timeoutMs?: ToolParameter
  command?: ToolParameter
}
export interface ToolSchema {
  name?: string
  timeoutMs?: number
  parameters?: ToolParameters
}
export interface ForeignServices { get?(name: string): unknown }
export interface HostScope extends ForeignServices {
  connection: HostConnection
  tools: { get(name: string, agent?: Execution['agent']): ToolSchema | undefined }
  registry?: { values?(): Iterable<Runtime> }
  on(event: 'tools/pre-execute' | 'tools/execute', listener: (exec: Execution, next: Next) => unknown, options: {global: true}): Disposer
  on(event: 'tools/post-execute', listener: (exec: Execution, result: unknown, next: Next) => unknown, options: {global: true}): Disposer
  inject(services: ['dshSsh'], use: (scope: EffectScope & {dshSsh?: unknown}) => void): void
}
export interface EffectScope {
  effect(effect: () => Disposer | void, name: string): void
}
export interface Runtime {
  fibers?: Iterable<{
    uid?: unknown
    entry?: {disabled?: boolean; options?: {name?: string}}
    effectiveConfig?: unknown
  }>
}
export function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
export function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 384
}
