import assert from 'node:assert/strict'
import {test} from 'node:test'
import {apply} from '../../lib/index.js'
import {pendingUserId, queuePath, resumeIdPrefix, resumePath, stoppedTurn} from '../../src/features/composer/stopped.ts'

const ended = (reason, turn = 2) => ({end: {seq: turn * 5, data: {turn, reason}}})
const manual = {kind:'aborted', reason:{kind:'user'}}

test('only a user cancellation at the end of the current timeline offers an idle action', () => {
  assert.equal(stoppedTurn(undefined), undefined)
  const timeline = {turnOrder:[], turns:new Map()}
  assert.equal(stoppedTurn(timeline), undefined)
  timeline.turnOrder.push(1)
  timeline.turns.set(1, ended(manual, 1))
  assert.equal(stoppedTurn(timeline), timeline.turns.get(1).end)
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
  timeline.turns.set(2, ended(manual, 1))
  assert.equal(stoppedTurn(timeline), undefined, 'a stop from another turn is stale')
  timeline.turns.set(2, ended(manual))
  assert.equal(stoppedTurn(timeline).seq, 10, 'a later manual stop has its own end sequence')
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

function stoppedHost() {
  const routes = new Map()
  const calls = []
  const end = {type:'turn/end', ...ended(manual).end}
  const agent = {
    status:'idle', phase:{kind:'idle', lastTurn:2},
    session:{seq:11, readEvents:async (from, to) => from === 10 && to === 11 ? [end] : []},
    inbox:{nextStep:[], nextTurn:[]},
    followup(message) { calls.push(message); this.status = 'running' },
    wakeDriver() { calls.push('wake'); this.status = 'running' },
  }
  apply({inject(services, mount) {
    if (!services.includes('sessionController')) return
    mount({
      effect: fn => fn(),
      sessionController:{resolveAgent: async () => ({agent})},
      connection:{fetch:{register(route) { routes.set(route.path, route.fetch) }}},
    })
  }})
  const post = async (patch = {}, path = resumePath) => {
    const response = await routes.get(path)(new Request('http://localhost' + path, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({sessionId:'s', turn:2, endSeq:10, ...patch}),
    }))
    return response.status
  }
  return {agent, calls, end, post}
}

test('pending steering prefers the public wake API and never wakes twice', async () => {
  const {agent, calls, post} = stoppedHost()
  agent.inbox.nextStep.push({id:'steer',source:{kind:'user'}})
  agent.wake = function () { assert.equal(this, agent); calls.push('public'); this.status = 'running' }
  assert.equal(await post({itemId:'steer'}, queuePath), 204)
  assert.equal(await post({itemId:'steer'}, queuePath), 409)
  assert.deepEqual(calls, ['public'])
})

test('concurrent resume clicks create one empty trigger; an unclaimed trigger is reused', async () => {
  const {agent, calls, post} = stoppedHost()
  agent.inbox.nextStep.push({id:'context', source:{kind:'plugin'}})
  assert.deepEqual((await Promise.all([post(), post()])).sort(), [204,409])
  assert.equal(calls.length, 1)
  const [receipt] = calls
  assert.ok(receipt.id.startsWith(resumeIdPrefix))
  assert.equal(receipt.source.kind, 'manual-resume')
  assert.deepEqual(receipt.content, [])
  assert.equal(agent.inbox.nextStep[0].id, 'context')
  agent.status = 'idle'
  agent.inbox.nextTurn.push(receipt)
  assert.equal(await post(), 204)
  assert.deepEqual(calls, [receipt, 'wake'])
})

test('resume validates the stop and rechecks the live inbox after reading the event', async () => {
  const {agent, calls, end, post} = stoppedHost()
  assert.equal(await post({endSeq:null}), 400)
  assert.equal(await post({endSeq:9}), 409)
  assert.equal(await post({turn:1}), 409)
  end.data.reason = {kind:'completed'}
  assert.equal(await post(), 409)
  end.data.reason = manual
  agent.session.readEvents = async () => {
    agent.inbox.nextTurn.push({id:'human', source:{kind:'user'}})
    return [end]
  }
  assert.equal(await post(), 409)
  assert.deepEqual(calls, [])
  assert.equal(await post({itemId:'human'}, queuePath), 204)
  assert.deepEqual(calls, ['wake'])
})
