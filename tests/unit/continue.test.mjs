import assert from 'node:assert/strict'
import {test} from 'node:test'
import {pendingUserId, stoppedTurn} from '../../src/features/composer/stopped.ts'

const ended = reason => ({end: {data: {reason}}})
const manual = {kind:'aborted', reason:{kind:'user'}}

test('only a user cancellation at the end of the current timeline offers an idle action', () => {
  assert.equal(stoppedTurn(undefined), undefined)
  const timeline = {turnOrder:[], turns:new Map()}
  assert.equal(stoppedTurn(timeline), undefined)
  timeline.turnOrder.push(1)
  timeline.turns.set(1, ended(manual))
  assert.equal(stoppedTurn(timeline), 1)
  timeline.turnOrder.push(2)
  timeline.turns.set(2, {})
  assert.equal(stoppedTurn(timeline), undefined, 'next turn in progress')
  for (const kind of ['completed','interrupted','error','blocked','max-tokens','aborted']) {
    timeline.turns.set(2, ended({kind}))
    assert.equal(stoppedTurn(timeline), undefined, kind)
  }
  for (const kind of ['hook','disposed','parent','legacy']) {
    timeline.turns.set(2, ended({kind:'aborted', reason:{kind}}))
    assert.equal(stoppedTurn(timeline), undefined, kind)
  }
  timeline.turns.set(2, ended(manual))
  assert.equal(stoppedTurn(timeline), 2, 'a later manual stop offers Continue again')
})

test('only pending user messages can wake an idle session, in native claim order', () => {
  const context = {id:'context', source:{kind:'plugin'}}
  const queue = ['first','second'].map(id => ({id, source:{kind:'user'}}))
  assert.equal(pendingUserId([context], []), undefined)
  assert.equal(pendingUserId([context], queue), 'first')
  const steer = {id:'steer', source:{kind:'user'}}
  assert.equal(pendingUserId([context, steer], queue), 'steer')
  assert.equal(pendingUserId([steer], []), 'steer')
})
