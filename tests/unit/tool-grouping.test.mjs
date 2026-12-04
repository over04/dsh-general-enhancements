import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

let grouping
vm.runInNewContext(readFileSync(new URL('../../lib/client.toolgroup.js', import.meta.url), 'utf8'), {
  window: {__ModuleLoader__: {load: definition => {
    assert.equal(definition.id, 'dsh-general-enhancements')
    assert.equal(definition.chunk, 'client.toolgroup.js')
    grouping = definition.factory()
  }}},
})
const item = (id, kind = 'read', step = '1:1', path) => ({id, kind, step, path})
const ids = entries => JSON.parse(JSON.stringify(grouping.runs(entries).map(group => group.map(({id}) => id))))

test('groups consecutive verified rows only; preserves separators other than plugin decorations', () => {
  assert.deepEqual(ids([
    item('a'), undefined, item('b', 'search'), null, item('isolated'), null,
    item('new-step', 'search', '1:2'), item('new-step-2', 'read', '1:2'),
    item('new-turn', 'search', '2:2'),
  ]), [['a', 'b'], ['new-step', 'new-step-2']])
  assert.deepEqual(ids([item('a'), null, item('b'), null, item('c')]), [])
})

test('does not claim multiple distinct files when the target is unknown or repeated', () => {
  const read1 = item('r1', 'read', '1:1', 'a.md'), search = item('s', 'search')
  assert.equal(grouping.counts([read1, item('r2', 'read', '1:1', 'b.md'), search], true), '读取 2 个文件 · 搜索 1 次')
  assert.equal(grouping.counts([read1, item('r2', 'read', '1:1', 'a.md')], true), '读取 2 次')
  assert.equal(grouping.counts([item('unknown'), search], false), '1 read · 1 search')
})

test('only indexes recognized read-only native names with explicit turn and step', () => {
  const calls = new Map()
  const frame = (data, type = 'tool/call') => ({event: {type, data}})
  grouping.indexCalls(calls, [
    frame({callId: 'r', turn: 1, step: 2, name: 'read', arguments: '{"file_path":"a.md"}'}),
    frame({callId: 's', turn: 2, step: 1, name: 'web_search'}),
    frame({callId: 'p', turn: 1, step: 2, name: 'run_code'}),
    frame({callId: 'w', turn: 1, step: 2, name: 'write'}),
    frame({callId: 'b', turn: 1, step: 2, name: 'bash'}),
    frame({callId: 'u', turn: 1, name: 'grep'}),
    frame({callId: 'e', turn: 1, step: 2, name: 'read'}, 'tool/result'),
  ])
  assert.deepEqual([...calls.keys()], ['r', 's'])
  assert.equal(calls.get('r').path, 'a.md')
  assert.equal(calls.get('r').step, '1:2')
  assert.equal(calls.get('s').step, '2:1')
})
