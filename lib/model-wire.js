import { subscribe, unsubscribe } from 'node:diagnostics_channel'

const path = '/api/dsh-general-enhancements/model-wire'
const limit = 2 * 1024 * 1024

function header(headers, name) {
  if (!Array.isArray(headers)) return ''
  for (let i = 0; i + 1 < headers.length; i += 2) {
    if (String(headers[i]).toLowerCase() === name) return String(headers[i + 1])
  }
  return ''
}

// Observe Undici's HTTP response body bytes without reading, cloning or
// replacing its stream. Record boundaries use the actual SSE byte framing.
export function wireMeter(publish, now = Date.now) {
  const requests = new WeakMap()
  const inspect = (state, event, bytes) => {
    let data
    try {
      const payload = event.toString('utf8').split(/\r?\n/)
        .filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, '')).join('\n')
      if (payload) data = JSON.parse(payload)
    } catch { /* Any non-JSON SSE record still contributes its bytes. */ }
    const item = data?.item
    const start = data?.content_block?.type === 'tool_use' && data.type === 'content_block_start'
      ? [data.index, data.content_block.id]
      : data?.type === 'response.output_item.added' && item?.type === 'function_call' &&
          typeof item.call_id === 'string' && typeof item.id === 'string'
        ? [data.output_index, item.call_id + '|' + item.id] : null
    if (start && Number.isSafeInteger(start[0]) && typeof start[1] === 'string' && state.active.size < 32) {
      state.active.set(start[0], { callId: start[1], bytes: 0, started: now() })
    }
    for (const [index, call] of state.active) {
      call.bytes += bytes
      const ended = (data?.type === 'content_block_stop' && data.index === index) ||
        ((data?.type === 'response.function_call_arguments.done' || data?.type === 'response.output_item.done') &&
          data.output_index === index)
      publish(state.sessionId, call.callId, { bytes: call.bytes, ended, elapsed: now() - call.started })
      if (ended) state.active.delete(index)
    }
  }
  const listeners = {
    'undici:request:headers'({request, response}) {
      const sessionId = header(request.headers, 'x-deepseek-harness-session-id')
      const tracked = (sessionId && sessionId.length <= 160 && /\/messages(?:\?|$)/.test(request.path)) ||
        /\/responses(?:\?|$)/.test(request.path)
      if (!tracked || request.method !== 'POST' || response.statusCode !== 200 ||
        !/^text\/event-stream(?:\s*;|$)/i.test(header(response.headers, 'content-type')) ||
        !/^(?:identity)?$/i.test(header(response.headers, 'content-encoding'))) return
      requests.set(request, {sessionId, active: new Map(), lines: [], length: 0, parts: [], partLength: 0, discarding: false})
    },
    'undici:request:bodyChunkReceived'({request, chunk}) {
      const state = requests.get(request)
      if (!state || !chunk?.byteLength) return
      // Incoming chunk boundaries need not coincide with lines or SSE events.
      const input = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
      for (let start = 0; start < input.length;) {
        const lf = input.indexOf(10, start)
        const end = lf < 0 ? input.length : lf + 1
        const piece = input.subarray(start, end)
        state.partLength += piece.length
        if (!state.discarding && state.length + state.partLength <= limit) state.parts.push(Buffer.from(piece))
        else { state.discarding = true; state.parts.length = 0; state.lines.length = 0 }
        start = end
        if (lf < 0) break
        const line = state.discarding ? null : Buffer.concat(state.parts, state.partLength)
        const delimiter = state.partLength === 1 || (state.partLength === 2 && input[lf - 1] === 13) ||
          (state.partLength === 2 && line?.[0] === 13)
        state.length += state.partLength
        state.parts = []
        state.partLength = 0
        if (delimiter) {
          inspect(state, state.discarding ? Buffer.alloc(0) : Buffer.concat(state.lines), state.length)
          state.lines = []
          state.length = 0
          state.discarding = false
        } else if (line) state.lines.push(line)
      }
    },
    'undici:request:trailers'({request}) { finish(request) },
    'undici:request:error'({request}) { finish(request) },
  }
  function finish(request) {
    const state = requests.get(request)
    requests.delete(request)
    if (!state) return
    for (const call of state.active.values()) publish(state.sessionId, call.callId, {
      bytes: call.bytes + state.length + state.partLength, ended: true, elapsed: now() - call.started,
    })
  }
  // A diagnostics subscriber must never throw into the originating request.
  const safe = Object.entries(listeners).map(([name, listener]) =>
    [name, input => { try { listener(input) } catch { /* Failure disables only the meter. */ } }])
  for (const [name, listener] of safe) subscribe(name, listener)
  return () => { for (const [name, listener] of safe) unsubscribe(name, listener) }
}

export function mountModelWire(ctx) {
  const readings = new Map()
  const responseOwners = new Map()
  const stop = wireMeter((session, call, reading) => {
    const key = JSON.stringify([session, call])
    readings.delete(key)
    readings.set(key, reading)
    if (readings.size > 2048) readings.delete(readings.keys().next().value)
  })
  // Pi-ai exposes Responses tool ids as call_id|item_id. Bind an otherwise
  // anonymous observation only after DSH emits that exact id for a Session.
  const disown = ctx.on('agent/assistant-stream', ({agent, frame}) => {
    const id = frame?.chunk?.type === 'tool-call-delta' ? frame.chunk.id : undefined
    if (typeof id !== 'string' || !id.includes('|') || id.length > 250) return
    const session = String(agent.session.id)
    const previous = responseOwners.get(id)
    responseOwners.set(id, previous === undefined || previous === session ? session : null)
    if (responseOwners.size > 2048) responseOwners.delete(responseOwners.keys().next().value)
  }, {global: true})
  const disposeRoute = ctx.connection.fetch.register({
    path, methods: ['GET'], requestBody: 'buffered',
    async fetch(request) {
      const params = new URL(request.url).searchParams
      const session = params.get('session')
      const call = params.get('call')
      const reading = session?.length <= 160 && call?.length <= 250
        ? readings.get(JSON.stringify([session, call])) ??
          (responseOwners.get(call) === session ? readings.get(JSON.stringify(['', call])) : undefined)
        : undefined
      return Response.json(reading ?? null, {headers: {'Cache-Control': 'no-store'}})
    },
  })
  return () => { stop(); disown(); readings.clear(); responseOwners.clear(); return disposeRoute() }
}
