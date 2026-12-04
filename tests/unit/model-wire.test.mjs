import assert from 'node:assert/strict'
import { test } from 'node:test'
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