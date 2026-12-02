import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { wireMeter } from '../lib/model-wire.js'

const event = data => 'data: ' + JSON.stringify(data) + '\r\n\r\n'
test('Counts only exact tool intervals across real HTTP response packet boundaries', async () => {
  const start = event({ type: 'response.output_item.added', output_index: 2,
    item: { type: 'function_call', call_id: 'call_1', id: 'fc_1', name: 'edit' } })
  const delta = event({ type: 'response.function_call_arguments.delta', output_index: 2,
    delta: '{"new_string":"中文字符"}' })
  const ping = ': keepalive\r\n\r\n'
  const end = event({ type: 'response.function_call_arguments.done', output_index: 2 })
  const before = event({ type: 'response.created' })
  const after = event({ type: 'response.output_item.done', output_index: 2 }) + event({ type: 'response.completed' })
  const expected = [start, delta, ping, end].reduce((n, s) => n + Buffer.byteLength(s), 0)
  const wire = Buffer.from(before + start + delta + ping + end + after)
  const observations = []
  const dispose = wireMeter((session, id, measurement) => observations.push({session, id, ...measurement}))
  const server = createServer(async (_, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    for (let i = 0; i < wire.length; i += 7) {
      res.write(wire.subarray(i, i + 7))
      await new Promise(resolve => setTimeout(resolve, 1))
    }
    res.end()
  })
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/v1/responses', { method: 'POST' })
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), wire, 'The observer does not consume or alter the response')
    assert.equal(observations[0].bytes, Buffer.byteLength(start))
    assert.equal(observations.at(-1).id, 'call_1|fc_1')
    assert.equal(observations.at(-1).ended, true)
    assert.equal(observations.at(-1).bytes, expected)
    assert.equal(observations.length, 4)
  } finally {
    dispose()
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
  }
})
