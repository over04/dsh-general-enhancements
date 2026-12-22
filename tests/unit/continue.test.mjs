import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stoppedByUser} from '../../src/features/composer/continue.ts'

const ended = reason => ({end: {data: {reason}}})
const manual = {kind:'aborted', reason:{kind:'user'}}

test('only a user cancellation at the end of the current timeline offers Continue', () => {
  assert.equal(stoppedByUser(undefined), false)
  const timeline = {turnOrder:[], turns:new Map()}
  assert.equal(stoppedByUser(timeline), false)
  timeline.turnOrder.push(1)
  timeline.turns.set(1, ended(manual))
  assert.equal(stoppedByUser(timeline), true)
  timeline.turnOrder.push(2)
  timeline.turns.set(2, {})
  assert.equal(stoppedByUser(timeline), false, 'next turn in progress')
  for (const kind of ['completed','interrupted','error','blocked','max-tokens','aborted']) {
    timeline.turns.set(2, ended({kind}))
    assert.equal(stoppedByUser(timeline), false, kind)
  }
  for (const kind of ['hook','disposed','parent','legacy']) {
    timeline.turns.set(2, ended({kind:'aborted', reason:{kind}}))
    assert.equal(stoppedByUser(timeline), false, kind)
  }
  timeline.turns.set(2, ended(manual))
  assert.equal(stoppedByUser(timeline), true, 'a later manual stop offers Continue again')
})
