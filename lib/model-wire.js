import { AsyncLocalStorage } from 'node:async_hooks'
import { subscribe, unsubscribe } from 'node:diagnostics_channel'
import { mountTokenCounter } from './token-counter.js'

const routePath = '/api/dsh-general-enhancements/model-wire'
const requestPath = /\/(?:messages|responses|chat\/completions|[^/?]+:streamGenerateContent)(?:\?|$)/
const keyOf = (session, turn, step) => JSON.stringify([session, turn, step])

function header(headers, name) {
  if (!Array.isArray(headers)) return ''
  for (let i = 0; i + 1 < headers.length; i += 2)
    if (String(headers[i]).toLowerCase() === name) return String(headers[i + 1])
  return ''
}

// Observe HTTP entity bytes before Fetch decompresses them. No response parser,
// copied body, or network request modification is involved.
export function observeModelResponses(resolve, publish, now = Date.now) {
  const inflight = new WeakMap()
  const listeners = {
    'undici:request:create'({request}) {
      if (request.method !== 'POST' || !requestPath.test(request.path)) return
      const key = resolve(request)
      if (key !== undefined) inflight.set(request, { key, bytes: 0, created: now() })
    },
    'undici:request:bodyChunkReceived'({request, chunk}) {
      const item = inflight.get(request)
      if (!item || !chunk?.byteLength) return
      item.bytes += chunk.byteLength
      item.first ??= now()
      publish(item, false, now() - item.first)
    },
    'undici:request:trailers'({request}) { finish(request) },
    'undici:request:error'({request}) { finish(request) },
  }

  function finish(request) {
    const item = inflight.get(request)
    inflight.delete(request)
    if (item?.bytes) publish(item, true, now() - item.first)
  }

  const safe = Object.entries(listeners).map(([name, listener]) =>
    [name, input => { try { listener(input) } catch { /* A meter failure cannot fail a model request. */ } }])
  for (const [name, listener] of safe) subscribe(name, listener)
  return () => { for (const [name, listener] of safe) unsubscribe(name, listener) }
}

export function mountModelWire(ctx) {
  const tokenCounter = mountTokenCounter(ctx)
  const active = new Map()
  const totals = new Map()
  const agentScope = new AsyncLocalStorage()
  const providerScope = new AsyncLocalStorage()
  let nextId = 1

  const stop = observeModelResponses(request => {
    if (header(request.headers, 'x-deepseek-harness-compact') === '1') return
    const native = header(request.headers, 'x-deepseek-harness-session-id')
    if (native) {
      const requestAgent = agentScope.getStore()
      if (requestAgent?.session === native && active.get(native)?.attempt === requestAgent.attempt)
        return requestAgent.key
      return
    }
    const provider = providerScope.getStore()
    if (provider && provider.origin === new URL(request.origin).origin &&
      active.get(provider.session)?.key === provider.key) return provider.key
  }, (item, ended, elapsed) => {
    item.id ??= nextId++
    let exchanges = totals.get(item.key)
    if (!exchanges) {
      totals.set(item.key, exchanges = new Map())
      if (totals.size > 1024) totals.delete(totals.keys().next().value)
    }
    exchanges.set(item.id, { id: item.id, bytes: item.bytes, ended, elapsed })
    if (exchanges.size > 32) exchanges.delete(exchanges.keys().next().value)
  })

  const agent = ctx.on('agent/assistant-stream', ({agent, frame}) => {
    const session = String(agent.session.id)
    if (frame.type === 'start') {
      const current = {session, key: keyOf(session, frame.turn, frame.step), attempt: frame.attemptId}
      active.set(session, current)
      agentScope.enterWith(current)
    }
    if (frame.type === 'end' && active.get(session)?.attempt === frame.attemptId) active.delete(session)
  }, {global: true})
  const dispose = ctx.on('agent/disposed', ({agent}) => active.delete(String(agent.session.id)), {global: true})
  // Header preparation runs on the inference async chain immediately before
  // pi-ai dispatch. Carry an internal association; do not send a new header.
  const headers = ctx.on('llm-pi-ai/request-headers', (request, _headers, next) => {
    const session = String(request.sessionId ?? '')
    const current = request.purpose === undefined ? active.get(session) : undefined
    let origin
    try { origin = new URL(request.baseURL).origin } catch { /* Ignore invalid/non-HTTP routes. */ }
    providerScope.enterWith(current && origin ? { session, key: current.key, origin } : undefined)
    return next()
  }, {global: true})

  const disposeRoute = ctx.connection.fetch.register({
    path: routePath, methods: ['GET'], requestBody: 'buffered',
    async fetch(request) {
      const params = new URL(request.url).searchParams
      const session = params.get('session')
      const turn = params.get('turn')
      const step = params.get('step')
      const valid = session && session.length <= 160 && /^\d{1,9}$/.test(turn ?? '') && /^\d{1,9}$/.test(step ?? '')
      const records = valid ? totals.get(keyOf(session, Number(turn), Number(step))) : undefined
      const tokens = valid ? tokenCounter.get(session, Number(turn), Number(step)) : undefined
      return Response.json({samples:records ? [...records.values()] : [],tokens}, {headers: {'Cache-Control': 'no-store'}})
    },
  })
  return () => {
    tokenCounter.dispose()
    stop()
    agent()
    dispose()
    headers()
    agentScope.disable()
    providerScope.disable()
    active.clear()
    totals.clear()
    return disposeRoute()
  }
}
