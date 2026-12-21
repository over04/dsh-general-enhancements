import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AsyncResource } from 'node:async_hooks'
import { channel } from 'node:diagnostics_channel'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { mountModelWire } from '../../lib/model-wire.js'

const raw = Buffer.from('data: {"text":"' + '中文'.repeat(500) + '"}\n\n')
const packed = gzipSync(raw)
const nativeBody = 'payload 中文🙂'
const streamedChunks = ['模型 ', 'context 🙂', 'very last chunk'].map(value => Buffer.from(value))
const uploads = new Map()

test('Counts streamed and fixed uploads, and compressed and plain downloads, per request', async () => {
  let route
  const events = new Map()
  const dispose = mountModelWire({
    on(name, fn) { events.set(name, fn); return () => events.delete(name) },
    connection: {fetch: { register(value) { route = value; return () => {} } }},
  })
  const server = createServer(async (req, res) => {
    const gzip = req.url?.includes('compressed')
    const received = []
    for await (const chunk of req) received.push(chunk)
    uploads.set(gzip ? 'responses' : 'native', Buffer.concat(received))
    const body = gzip ? packed : raw
    res.writeHead(200, { 'content-type': 'text/event-stream', ...(gzip ? {'content-encoding':'gzip'} : {}) })
    for (let i = 0; i < body.length; i += 113) {
      res.write(body.subarray(i, i + 113))
      await new Promise(resolve => setTimeout(resolve, 1))
    }
    res.end()
  })
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const baseURL = 'http://127.0.0.1:' + server.address().port
    await Promise.all(['native', 'responses'].map(async session => {
      const agent = {session:{id:session}}
      events.get('agent/assistant-stream')({agent, frame:{type:'start',turn:1,step:2,attemptId:session}})
      if (session === 'responses') events.get('llm-pi-ai/request-headers')({sessionId:session,baseURL}, new Headers(), () => {})
      const response = await fetch(baseURL + (session === 'native' ? '/v1/messages' : '/v1/responses?compressed=1'), {
        method:'POST', headers: session === 'native' ? {'x-deepseek-harness-session-id':session} : {},
        body: session === 'native' ? nativeBody : (async function* () { yield* streamedChunks })(),
        duplex:'half',
      })
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), raw, 'The meter does not alter the model response')
    }))
    const reading = session => route.fetch(new Request('http://localhost'+route.path+'?session='+session+'&turn=1&step=2')).then(r => r.json())
    const [native] = (await reading('native')).samples
    const [responses] = (await reading('responses')).samples
    assert.equal(native.sent, Buffer.byteLength(nativeBody))
    assert.deepEqual(uploads.get('native'), Buffer.from(nativeBody))
    assert.equal(responses.sent, Buffer.concat(streamedChunks).byteLength)
    assert.deepEqual(uploads.get('responses'), Buffer.concat(streamedChunks))
    assert.equal(native.uploadEnded, true)
    assert.equal(responses.uploadEnded, true)
    assert.equal(native.attempt, 'native')
    assert.equal(responses.attempt, 'responses')
    assert.equal(native.bytes, raw.byteLength)
    assert.equal(responses.bytes, packed.byteLength)
    assert.equal(native.ended, true)
    assert.equal(responses.ended, true)
    assert.deepEqual(await reading('other'), {samples:[]})
  } finally {
    dispose()
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
  }
})

// Replay the request shapes emitted by Undici without depending on a running DSH profile.
function wireFixture(t) {
  const hooks = new Map()
  let route
  const dispose = mountModelWire({
    on(name, fn) {
      const list = hooks.get(name) ?? []
      hooks.set(name, list)
      list.push(fn)
      return () => {}
    },
    connection: {fetch: {register(value) { route = value; return () => {} }}},
  })
  const queue = new AsyncResource('sdk-queue')
  t.after(() => { queue.emitDestroy(); dispose() })
  const emit = (name, ...args) => hooks.get(name).forEach(fn => fn(...args))
  const frame = (id, type = 'start', attemptId = id) => emit('agent/assistant-stream', {
    agent: {session: {id}}, frame: {type, turn: 1, step: 2, attemptId},
  })
  const prepare = (sessionId, purpose) => {
    const headers = new Headers()
    emit('llm-pi-ai/request-headers', {sessionId, purpose, baseURL: 'http://gateway.test/v1'}, headers, () => headers)
    assert.deepEqual([...headers], [], 'no private correlation header is sent')
  }
  const samples = async session => {
    const request = new Request('http://localhost' + route.path + '?session=' + session + '&turn=1&step=2')
    const response = await route.fetch(request)
    return (await response.json()).samples
  }
  const stream = (sessionId, purpose) => {
    const source = {}
    const [hook] = hooks.get('llm/stream')
    assert.equal(hook({sessionId, purpose}, () => source), source)
  }
  return {frame, prepare, samples, stream, detached: fn => queue.runInAsyncScope(fn)}
}

function exchange({origin = 'http://gateway.test', path = '/v1/responses', headers = []} = {}) {
  const request = {method: 'POST', origin, path, headers}
  const send = (type, chunk) => channel('undici:request:' + type).publish({request, chunk})
  send('create')
  send('bodyChunkSent', '上行')
  send('bodySent')
  send('bodyChunkReceived', Buffer.from('data: ok'))
  send('trailers')
}

test('OpenAI via an HTTP forward proxy matches the absolute target, not the proxy or query', async t => {
  const {frame, prepare, samples} = wireFixture(t)
  frame('alpha')
  prepare('alpha')
  exchange({path: 'http://other.test/v1/responses'})
  exchange({path: '/other?next=/v1/responses'})
  assert.deepEqual(await samples('alpha'), [])
  exchange({origin: 'http://proxy.test:8080', path: 'http://gateway.test/v1/chat/completions?stream=1'})
  assert.deepEqual(await samples('alpha'), [
    {id: 1, attempt: 'alpha', sent: 6, bytes: 8, uploadEnded: true, ended: true},
  ])
})

test('OpenAI dispatch outside the header hook recovers only the exact active session and origin', async t => {
  const {frame, prepare, samples, detached} = wireFixture(t)
  frame('alpha')
  prepare('alpha')
  frame('beta')
  prepare('beta')
  const headers = ['X-Client-Request-Id', 'alpha']
  detached(() => {
    exchange() // Neither an origin nor a single guessed session is an owner.
    exchange({headers, origin: 'http://other.test'})
    exchange({headers: [...headers, 'session-id', 'beta']})
    exchange({headers: [...headers, 'x-client-request-id', 'beta']})
    exchange({headers: [...headers, 'x-deepseek-harness-compact', '1']})
    exchange({headers})
    exchange({headers: ['x-session-affinity', 'beta'], path: '/v1/chat/completions'})
  })
  prepare('beta', 'title')
  exchange({headers: ['x-client-request-id', 'beta']})
  frame('alpha', 'end')
  detached(() => exchange({headers}))
  assert.deepEqual((await samples('alpha')).map(s => [s.attempt, s.sent, s.bytes]), [['alpha', 6, 8]])
  assert.deepEqual((await samples('beta')).map(s => [s.attempt, s.sent, s.bytes]), [['beta', 6, 8]])
})

test('chat completions without SDK affinity headers keep their agent binding across header preparation', async t => {
  const {frame, prepare, samples} = wireFixture(t)
  frame('alpha')
  const previous = new AsyncResource('previous-attempt')
  t.after(() => previous.emitDestroy())
  previous.runInAsyncScope(() => prepare('alpha'))
  const request = {path: '/v1/chat/completions'}
  exchange({...request, origin: 'http://other.test'})
  exchange(request)
  frame('alpha', 'start', 'retry')
  prepare('alpha')
  previous.runInAsyncScope(() => exchange(request))
  exchange(request)
  assert.deepEqual((await samples('alpha')).map(s => s.attempt), ['alpha', 'retry'])
})

test('custom OpenAI adapters without pi-ai are metered only inside the matching conversation stream', async t => {
  const {frame, stream, samples} = wireFixture(t)
  // DSH creates a lazy stream, emits the start frame, then iterates the stream.
  stream('alpha')
  const scheduled = new AsyncResource('adapter')
  t.after(() => scheduled.emitDestroy())
  frame('alpha')
  scheduled.runInAsyncScope(() => exchange({path: '/v1/chat/completions'}))
  exchange({path: '/v1/messages'})
  stream('alpha', 'title')
  exchange()
  stream('other')
  exchange()
  assert.deepEqual((await samples('alpha')).map(s => [s.sent, s.bytes]), [[6, 8]])
})
