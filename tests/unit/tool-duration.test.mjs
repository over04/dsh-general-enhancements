import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'

let exported
runInNewContext(await readFile(new URL('../../lib/client.toolduration.js', import.meta.url), 'utf8'), {
  window: {__ModuleLoader__: {load({id, chunk, factory}) {
    assert.equal(id, 'dsh-general-enhancements')
    assert.equal(chunk, 'client.toolduration.js')
    exported = factory()
  }}},
})
const {makeTimingIndex, display, durationText} = exported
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

const deadline = (callId, startedAt, timeoutMs) => ({callId,startedAt,timeoutMs})

test('shows only host-effective deadlines, never the requested model argument', () => {
  const timing = makeTimingIndex()
  const call = start('normal', 1000)
  call.event.data.arguments = {timeoutMs:600_000}
  timing.apply([call])
  assert.equal(durationText(timing.read('normal', 'running', 12_003)), '11s')
  timing.applyDeadlines([deadline('normal', 11_000, 300_000)])
  assert.equal(timing.read('normal', 'preparing', 23_800), undefined)
  assert.equal(durationText(timing.read('normal', 'running', 23_800), true), '12秒 / 5分')

  timing.apply([done('normal', 41_999)])
  assert.equal(durationText(timing.read('normal', 'ok', 100_000), true), '30秒')
})

test('PTC outer and inner deadlines stay independent', () => {
  const timing = makeTimingIndex()
  const bash = {subCallId:'code:ptc:1',rootCallId:'code',parentCallId:'code'}
  const ask = {subCallId:'code:ptc:2',rootCallId:'code',parentCallId:'code'}
  timing.apply([start('code', 1000), entry('tool/ptc-dispatch-start', 2000, bash),
    entry('tool/ptc-dispatch', 9000, bash), entry('tool/ptc-dispatch-start', 9001, ask)])
  timing.applyDeadlines([deadline('code', 2000, 93_000), deadline(bash.subCallId, 3000, 41_000), deadline(ask.subCallId, 10_000, null)])
  assert.equal(durationText(timing.read('code', 'running', 12_000)), '10s / 1m 33s')
  assert.equal(durationText(timing.read(bash.subCallId, 'ok', 12_000)), '6s')
  assert.equal(durationText(timing.read(ask.subCallId, 'running', 12_000)), '2s')
})

test('live snapshot removal hides the old limit but keeps the elapsed origin', () => {
  const timing = makeTimingIndex()
  timing.apply([start('call', 1000)])
  timing.applyDeadlines([deadline('call', 2000, 50_000)], true)
  assert.equal(durationText(timing.read('call', 'running', 5000)), '3s / 50s')
  timing.applyDeadlines([], true)
  assert.equal(durationText(timing.read('call', 'running', 6000)), '4s')
})

test('earliest enforced deadline wins even on out-of-order replay', () => {
  const timing = makeTimingIndex()
  timing.applyDeadlines([deadline('call', 1200, 120_000)])
  timing.apply([start('call', 1000)])
  timing.applyDeadlines([deadline('call', 1210, 50_000), deadline('call', 1212, 0),
    deadline('call', 1213, null), deadline('call', 1200, 180_000)])
  assert.equal(durationText(timing.read('call', 'running', 3200)), '1s / 50s')
})

test('formats exact timeout without unnecessary trailing zero units', () => {
  assert.equal(durationText({ms:0, live:true, timeoutMs:750}), '0s / 750ms')
  assert.equal(durationText({ms:0, live:true, timeoutMs:1500}, true), '0秒 / 1.5秒')
  assert.equal(durationText({ms:1050, live:true, timeoutMs:94_500}), '1s / 1m 34.5s')
  assert.equal(durationText({ms:11050, live:true, timeoutMs:3_600_000}, true), '11秒 / 1小时')
})
