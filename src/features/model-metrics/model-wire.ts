import {modelWirePath, type WireSample} from '../../shared/metrics.js'
import { AsyncLocalStorage } from 'node:async_hooks'
import { subscribe, unsubscribe } from 'node:diagnostics_channel'
import {object, validId, type HostConnection} from '../../shared/host.js'
import { keyOf, mountTokenCounter } from './token-counter.js'
import type { Disposer, TokenCounterContext } from './token-counter.js'

interface ModelRequest {
  sessionId?: string
  purpose?: string
}
interface PiAiRequest extends ModelRequest {
  baseURL: string
}

type StreamHook = (request: ModelRequest, next: () => AsyncIterable<unknown>) => AsyncIterable<unknown>
type PiAiRequestHeadersHook = (request: PiAiRequest, headers: Headers, next: () => Headers) => Headers

export type ModelWireContext = TokenCounterContext & {
  on(event: 'llm/stream', listener: StreamHook, options: { global: true }): Disposer
  on(event: 'llm-pi-ai/request-headers', listener: PiAiRequestHeadersHook, options: { global: true }): Disposer
  connection: HostConnection
}

type ActiveAttempt = { session: string; key: string; attempt: string | number; providerOrigin?: string }
type DispatchScope = { session: string; owner?: ActiveAttempt }
type WireRequest = { method: string; path: string; origin: string | URL; headers: unknown }
type WireEvent = {request: WireRequest; chunk?: unknown}
type WireCounter = { owner: ActiveAttempt; bytes: number; sent: number; uploadEnded: boolean; id?: number }

const openAIPath = /\/(?:responses|chat\/completions)\/?$/
const otherPath = /\/(?:messages|[^/]+:streamGenerateContent)\/?$/
const affinityHeaders = new Set(['x-client-request-id', 'session-id', 'session_id', 'x-session-id', 'x-session-affinity'])

function header(headers: unknown, name: string) {
  if (!Array.isArray(headers)) return ''
  for (let i = 0; i + 1 < headers.length; i += 2)
    if (String(headers[i]).toLowerCase() === name) return String(headers[i + 1])
  return ''
}

// pi-ai may dispatch on an SDK queue outside both async scopes. Accept only
// an existing, unambiguous session hint; never guess from the host alone.
function openAISession(headers: unknown) {
  if (!Array.isArray(headers)) return
  let session: string | undefined
  for (let i = 0; i + 1 < headers.length; i += 2) {
    if (!affinityHeaders.has(String(headers[i]).toLowerCase())) continue
    const value = String(headers[i + 1])
    if (!value) continue
    if (session && value !== session) return
    session = value
  }
  return session
}

// Count the entity bytes delivered to/from the transport, excluding framing.
export function observeModelResponses(
  resolve: (request: WireRequest, target: URL) => ActiveAttempt | undefined,
  publish: (sample: WireCounter, ended: boolean) => void,
) {
  const inflight = new WeakMap<object, WireCounter>()
  function chunk(input: WireEvent, direction: 'sent' | 'bytes') {
    const item = inflight.get(input.request)
    if (!item) return
    const part = input.chunk
    const size = typeof part === 'string' ? Buffer.byteLength(part) :
      ArrayBuffer.isView(part) ? part.byteLength : 0
    if (size === 0) return
    item[direction] += size
    publish(item, false)
  }
  function finish(input: WireEvent) {
    const item = inflight.get(input.request)
    if (!item) return
    inflight.delete(input.request)
    item.uploadEnded = true
    if (item.sent || item.bytes) publish(item, true)
  }

  const listeners: ReadonlyArray<readonly [string, (input: WireEvent) => void]> = [
    ['undici:request:create', input => {
      const request = input.request
      if (request.method !== 'POST' || typeof request.path !== 'string') return
      // For forward proxies origin is the proxy, and path is the absolute model URL.
      const target = new URL(request.path.startsWith('/') ? String(request.origin) + request.path : request.path)
      if (target.protocol !== 'https:' && target.protocol !== 'http:') return
      if (!openAIPath.test(target.pathname) && !otherPath.test(target.pathname)) return
      const owner = resolve(request, target)
      if (owner) inflight.set(request, {owner, bytes: 0, sent: 0, uploadEnded: false})
    }],
    ['undici:request:bodyChunkSent', input => chunk(input, 'sent')],
    ['undici:request:bodySent', input => {
      const item = inflight.get(input.request)
      if (!item || item.uploadEnded) return
      item.uploadEnded = true
      if (item.sent) publish(item, false)
    }],
    ['undici:request:bodyChunkReceived', input => chunk(input, 'bytes')],
    ['undici:request:trailers', finish],
    ['undici:request:error', finish],
  ]
  const safe = listeners.map(([name, listener]) => [
    name, (input: unknown) => {
      try {
        if (object(input) && object(input.request)) listener(input as WireEvent)
      } catch { /* A meter failure cannot fail a model request. */ }
    },
  ] as const)
  for (const [name, listener] of safe) subscribe(name, listener)
  return () => { for (const [name, listener] of safe) unsubscribe(name, listener) }
}

export function mountModelWire(ctx: ModelWireContext) {
  const tokenCounter = mountTokenCounter(ctx)
  const active = new Map<string, ActiveAttempt>()
  const totals = new Map<string, Map<number, WireSample>>()
  const agentScope = new AsyncLocalStorage<ActiveAttempt>()
  // null explicitly excludes auxiliary calls; undefined means the hook is out of scope.
  const dispatchScope = new AsyncLocalStorage<DispatchScope | null | undefined>()
  let nextId = 1

  const stop = observeModelResponses((request, target) => {
    if (header(request.headers, 'x-deepseek-harness-compact') === '1') return
    const dispatch = dispatchScope.getStore()
    if (dispatch === null) return
    const native = header(request.headers, 'x-deepseek-harness-session-id')
    const scoped = dispatch?.owner ?? agentScope.getStore()
    if (scoped) {
      // A stale scope must never fall through to a newer attempt or another session.
      if (active.get(scoped.session) !== scoped || (dispatch && dispatch.session !== scoped.session)) return
      if (native) return native === scoped.session ? scoped : undefined
      if (scoped.providerOrigin) return scoped.providerOrigin === target.origin ? scoped : undefined
      // Custom OpenAI adapters can bypass pi-ai. Require both DSH hooks to agree.
      return dispatch && openAIPath.test(target.pathname) ? scoped : undefined
    }
    if (native || !openAIPath.test(target.pathname)) return
    const session = openAISession(request.headers)
    if (dispatch && dispatch.session !== session) return
    const current = session && active.get(session)
    if (current && current.providerOrigin === target.origin) return current
  }, (item, ended) => {
    item.id ??= nextId++
    let exchanges = totals.get(item.owner.key)
    if (!exchanges) {
      totals.set(item.owner.key, exchanges = new Map())
      const oldest = totals.keys().next().value
      if (totals.size > 1024 && oldest !== undefined) totals.delete(oldest)
    }
    exchanges.set(item.id, {id: item.id, attempt: String(item.owner.attempt), bytes: item.bytes,
      sent: item.sent, uploadEnded: item.uploadEnded, ended})
    const oldest = exchanges.keys().next().value
    if (exchanges.size > 32 && oldest !== undefined) exchanges.delete(oldest)
  })

  // DSH constructs the lazy stream before the start frame, then iterates it.
  // Mark the dispatch chain without wrapping the iterator or changing its headers.
  const stream = ctx.on('llm/stream', (request, next) => {
    const session = String(request.sessionId ?? '')
    dispatchScope.enterWith(session && request.purpose === undefined ? {session} : null)
    return next()
  }, {global: true})
  const agent = ctx.on('agent/assistant-stream', ({agent, frame}) => {
    const session = String(agent.session.id)
    if (frame.type === 'start') {
      const current = {session, key: keyOf(session, frame.turn, frame.step), attempt: frame.attemptId}
      active.set(session, current)
      agentScope.enterWith(current)
      const pending = dispatchScope.getStore()
      // The adapter can have scheduled work while constructing the lazy stream.
      if (pending?.session === session && !pending.owner) pending.owner = current
      else dispatchScope.enterWith(undefined)
    }
    if (frame.type === 'end' && active.get(session)?.attempt === frame.attemptId) active.delete(session)
  }, {global: true})
  const dispose = ctx.on('agent/disposed', ({agent}) => active.delete(String(agent.session.id)), {global: true})
  // Remember only the origin on this attempt. The SDK may send the request
  // after the header hook's async context has unwound.
  const headers = ctx.on('llm-pi-ai/request-headers', (request, _headers, next) => {
    const session = String(request.sessionId ?? '')
    const current = request.purpose === undefined ? active.get(session) : undefined
    let origin
    try { origin = new URL(request.baseURL).origin } catch { /* Ignore invalid/non-HTTP routes. */ }
    if (current && origin) current.providerOrigin = origin
    dispatchScope.enterWith(current && origin ? {session, owner: current} : null)
    return next()
  }, {global: true})

  const disposeRoute = ctx.connection.fetch.register({
    path: modelWirePath, methods: ['GET'], requestBody: 'buffered',
    async fetch(request) {
      const params = new URL(request.url).searchParams
      const session = params.get('session')
      const turn = params.get('turn')
      const step = params.get('step')
      const valid = validId(session) && /^\d{1,9}$/.test(turn ?? '') && /^\d{1,9}$/.test(step ?? '')
      const records = valid ? totals.get(keyOf(session, Number(turn), Number(step))) : undefined
      const tokens = valid ? tokenCounter.get(session, Number(turn), Number(step)) : undefined
      return Response.json({samples:records ? [...records.values()] : [],tokens}, {headers: {'Cache-Control': 'no-store'}})
    },
  })
  return () => {
    tokenCounter.dispose()
    stop()
    stream()
    agent()
    dispose()
    headers()
    agentScope.disable()
    dispatchScope.disable()
    active.clear()
    totals.clear()
    return disposeRoute()
  }
}
