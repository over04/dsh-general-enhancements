import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'

let exported
runInNewContext(await readFile(new URL('../lib/client.toolduration.js', import.meta.url), 'utf8'), {
  window: {__ModuleLoader__: {load({id, chunk, factory}) {
    assert.equal(id, 'dsh-general-enhancements')
    assert.equal(chunk, 'client.toolduration.js')
    exported = factory()
  }}},
})
const {makeTimingIndex, display} = exported
const entry = (type, time, data) => ({event:{type,time,data}})
const start = (callId, time, turn = 2, step = 0) => entry('tool/call', time, {callId,turn,step})
const done = (callId, time, error) => entry('tool/result', time, {message:{source:{callId}},error})
const verify = (index, callId, state, now, ms, live) => {
  const result = index.read(callId, state, now)
  assert.equal(result?.ms, ms)
  assert.equal(result?.live, live)
}

test('starts at dispatch and preserves native duration after settling or replay', () => {
  const timing = makeTimingIndex()
  timing.apply([entry('assistant/live-chunk', 700, {}), start('bash', 1000)])
  verify(timing, 'bash', 'preparing', 4500, undefined, undefined)
  verify(timing, 'bash', 'running', 4600, 3600, true)
  timing.apply([done('bash', 5123)])
  verify(timing, 'bash', 'running', 50000, 4123, false)
  verify(timing, 'bash', 'ok', 50000, 4123, false)
  const restored = makeTimingIndex()
  restored.apply([start('bash', 1000), done('bash', 5123)])
  verify(restored, 'bash', 'ok', 500000, 4123, false)
})

test('keeps PTC root and expanded subcall timings independent', () => {
  const timing = makeTimingIndex()
  const data = {subCallId:'code:ptc:1',rootCallId:'code',parentCallId:'code'}
  timing.apply([start('code', 1000), entry('tool/ptc-dispatch-start', 2000, data)])
  verify(timing, 'code', 'running', 2600, 1600, true)
  verify(timing, data.subCallId, 'running', 2600, 600, true)
  timing.apply([entry('tool/ptc-dispatch', 3100, data), done('code', 3200)])
  verify(timing, 'code', 'ok', 5000, 2200, false)
  verify(timing, data.subCallId, 'ok', 5000, 1100, false)
})

test('stops canceled lifecycles without making up missing durations', () => {
  const timing = makeTimingIndex()
  const ptc = {subCallId:'code:ptc:1',rootCallId:'code'}
  timing.apply([
    start('actual', 1000),
    start('skipped', 1100),
    done('skipped', 1101, {code:'ABORTED_BEFORE_DISPATCH'}),
    done('actual', 1500, {name:'AbortError'}),
    start('pending', 1500),
    start('code', 1600),
    entry('tool/ptc-dispatch-start', 1700, ptc),
    done('code', 1800, {name:'AbortError'}),
    entry('turn/end', 1900, {turn:2,reason:'abort'}),
  ])
  verify(timing, 'actual', 'stopped', 10000, 500, false)
  verify(timing, 'pending', 'running', 10000, undefined, undefined)
  verify(timing, 'skipped', 'stopped', 10000, undefined, undefined)
  verify(timing, ptc.subCallId, 'running', 10000, undefined, undefined)
})

test('handles paged-before-start history and independent sessions', () => {
  const a = makeTimingIndex()
  const b = makeTimingIndex()
  a.apply([done('same-id', 3200)])
  verify(a, 'same-id', 'ok', 5000, undefined, undefined)
  a.apply([start('same-id', 1000)])
  verify(a, 'same-id', 'ok', 5000, 2200, false)
  b.apply([start('same-id', 4400)])
  verify(b, 'same-id', 'running', 5000, 600, true)
})

test('compacts time units on narrow layouts', () => {
  assert.equal(display(20, true), '0s')
  assert.equal(display(20, false), '<1s')
  assert.equal(display(1999, false), '1s')
  assert.equal(display(61000, true), '1m 1s')
  assert.equal(display(3720000, false), '1h 2m')
})

test('supports legacy top-level tool-result call ids and compact Chinese presentation', () => {
  const timing = makeTimingIndex()
  timing.apply([start('old', 1000), entry('tool/result', 3010, {message:{callId:'old'}})])
  verify(timing, 'old', 'ok', 8000, 2010, false)
  assert.equal(display(20, false, true), '<1秒')
  assert.equal(display(61000, true, true), '1分1秒')
  assert.equal(display(3720000, false, true), '1小时2分')
})

test('compaction and repair are not native completion clocks', () => {
  const timing = makeTimingIndex()
  const prune = done('finished', 55000)
  prune.event.surfaceOp = {op:'replace',startSeq:4,endSeq:4}
  timing.apply([start('finished', 1000), done('finished', 2500), prune,
    start('repaired', 3000), done('repaired', 60000, {code:'TOOL_OUTCOME_UNKNOWN'})])
  verify(timing, 'finished', 'ok', 65000, 1500, false)
  verify(timing, 'repaired', 'error', 65000, undefined, undefined)
})
