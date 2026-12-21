import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles} = await build({
  bundle:true, write:false, platform:'node', format:'esm',
  stdin:{resolveDir:fileURLToPath(new URL('../..', import.meta.url)), contents:[
    "export * from './src/features/plugin-updates/service.ts'",
    "export * from './src/features/plugin-updates/plan.ts'",
    "export * from './src/features/plugin-updates/queue.ts'",
    "export * from './src/features/plugin-updates/host.ts'",
    "export * from './src/features/plugin-updates/browser.ts'",
    "export * from './src/features/plugin-updates/batch-protocol.ts'",
  ].join('\n')},
})
const {bindManager, bindMarket, makePlan, Queue, makeRuns, bulkEndpoint, bulkPath, tabHeader} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const managed = (name, version = '1.0.0', extra = {}) => ({
  name, version, installed:true, enabled:true, official:false, update:'registry', source:'^' + version, ...extra,
})
const version = (version, overrides = {}) => ({version, bundle:true, ...overrides})
const listed = (installed, versions, options = {}) => ({status:'listed', installed,
  registry:'https://registry.example.test/npm', versions, omitted:0, ...options})
const configured = 'git+https://example.test/index?path=list.json&ref=main'
const pinned = id => 'git+https://example.test/source.git#' + id.repeat(40)
const git = (name, installedVersion, versions) => ({name, installation:{installedVersion}, versions})
const gitVersion = (version, spec, overrides = {}) => ({version, install:{spec},
  update:true, compatibility:{compatible:true}, ...overrides})
const ok = value => ({ok:true, value})
const app = (application, extra = {}) => ({application, changed:application === 'applied', ...extra})
const changes = (state, name, version) => state.set(name, {...state.get(name), version})
function harness(initial, updater = async (state, name, from, to) => {
  changes(state, name, to)
  return {from, to, step:'install', result:app('applied')}
}, guard = async action => { await action(); return true }) {
  const state = new Map(initial.map(item => [item.name,item]))
  const calls = []
  const manager = bindManager({
    listBundles: async () => ok([...state.values()]),
    listVersions: async name => ok(listed(state.get(name).version, [version('1.1.0')])),
    updateBundle: async (name, to, options) => {
      const from = state.get(name).version
      calls.push({name, to, options})
      return ok(await updater(state, name, from, to))
    },
  })
  let requests = 0
  const queue = new Queue(manager, guard, () => 'request-' + ++requests)
  return {state, calls, queue}
}
function market(read) { return bindMarket({listIndexes: async () => ok([{url:configured}]), search: read}) }
function page(entries, fetchedAt = 200, nextOffset = null) { return ok({entries, fetchedAt, nextOffset}) }

test('negotiates and remembers the two published listBundles wire signatures', async () => {
  for (const needsOptions of [false,true]) {
    const seen = []
    const manager = bindManager({
      listBundles: async (...args) => {
        seen.push(args)
        return args.length === Number(needsOptions) ? ok([managed('plugin')]) : {ok:false}
      },
      listVersions: () => assert.fail('no version lookup'),
      updateBundle: () => assert.fail('no write'),
    })
    for (let attempt = 0; attempt < 2; attempt++) assert.equal((await manager.bundles())[0].name,'plugin')
    assert.deepEqual(seen,needsOptions ? [[],[{}],[{}]] : [[],[]])
  }
})

test('fresh index bypasses host cache; subsequent pages use same snapshot; npm and Git retain installed release channel', async () => {
  const queries = []
  const plan = await makePlan(bindManager({
    listBundles: async () => ok([
      managed('npm-stable'), managed('npm-dev','1.0.0-dev.9'), managed('git-dev','1.0.0-dev.9',{update:'git',source:pinned('a')}),
      managed('dsh-general-enhancements'), managed('provided',undefined,{official:true}),
    ]),
    listVersions: async name => ok(name === 'npm-stable' ? listed('1.0.0', [
      version('2.0.0-rc.3'), version('1.8.0',{bundle:false}), version('1.7.0',{deprecated:'deprecated'}),
      version('1.6.0',{incompatible:{}}), version('1.5.0'),
    ]) : listed('1.0.0-dev.9', [version('1.1.0'),version('1.0.0-dev.10')])),
    updateBundle: () => assert.fail('refresh never updates'),
  }), market(async (url, query) => {
    assert.equal(url, configured)
    queries.push(query)
    if (query.offset === 0) return page([], 200, 100)
    return page([git('git-dev','1.0.0-dev.9',[
      gitVersion('2.0.0',pinned('b')), gitVersion('1.0.0-dev.15',pinned('c'),{compatibility:{compatible:false,exempted:true}}),
      gitVersion('1.0.0-dev.13',pinned('d'),{update:false}), gitVersion('1.0.0-dev.11',pinned('e')),
      gitVersion('1.0.0-dev.10',pinned('f')),
    ])])
  }))
  assert.deepEqual(queries, [
    {sort:{kind:'index'},limit:100,offset:0,refresh:true},
    {sort:{kind:'index'},limit:100,offset:100,fetchedAt:200},
  ])
  assert.deepEqual(plan.rows.map(row => [row.name,row.candidate?.to ?? row.reason]), [
    ['npm-stable','1.5.0'],['npm-dev','1.0.0-dev.10'],['git-dev','1.0.0-dev.11'],
    ['dsh-general-enhancements','self'],['provided','unsupported'],
  ])
  assert.equal(plan.rows[2].candidate.spec,pinned('e'))
  assert.equal(plan.rows[2].candidate.index,configured)
  assert.deepEqual(plan.sources,[{url:configured,at:200}])
})

test('broken or inconsistent index pages do not offer stale Git targets; npm works without index service', async () => {
  const manager = bindManager({
    listBundles: async () => ok([managed('registry'),managed('git',undefined,{update:'git'})]),
    listVersions: async () => ok(listed('1.0.0',[version('1.2.0')])),
    updateBundle: () => assert.fail('no updates'),
  })
  const plan = await makePlan(manager,market(async (_,query) => query.offset === 0 ?
    page([],200,100) : page([git('git','1.0.0',[gitVersion('1.1.0',pinned('b'))])],201)))
  assert.deepEqual(plan.sources,[{url:configured,failed:true}])
  assert.equal(plan.rows[1].reason,'unread')
  assert.equal(plan.rows[0].candidate.to,'1.2.0')
  const without = await makePlan(manager,undefined)
  assert.equal(without.market,'off')
  assert.equal(without.rows[0].candidate.to,'1.2.0')
  assert.equal(without.rows[1].reason,'unread')
})

test('when configured indexes disagree on same version, no Git write option is offered', async () => {
  const manager = bindManager({
    listBundles: async () => ok([managed('git',undefined,{update:'git',source:pinned('a')})]),
    listVersions: () => assert.fail('Git does not use npm'),
    updateBundle: () => assert.fail('no updates'),
  })
  const plan = await makePlan(manager,bindMarket({
    listIndexes: async () => ok([{url:configured},{url:configured+'-other'}]),
    search: async url => page([git('git','1.0.0',[gitVersion('1.1.0',pinned(url === configured ? 'b' : 'c'))])]),
  }))
  assert.equal(plan.rows[0].reason,'conflict')
})

test('serializes native updates, skips changed packages, and does not approve package scripts', async () => {
  let release, finish
  const arrived = new Promise(resolve => { release = resolve })
  const first = new Promise(resolve => { finish = resolve })
  const {queue, calls, state} = harness(['first','changed','last'].map(name => managed(name)), async (state,name,from,to) => {
    if (name === 'first') { release(); await first }
    changes(state,name,to)
    return {from,to,step:'install',result:app(name === 'last' ? 'restart-required' : 'applied')}
  })
  await queue.refresh()
  const {plan} = queue.get()
  const task = queue.start(plan)
  await arrived
  await queue.start(plan)
  queue.progress('unrelated','restoring')
  assert.equal(queue.get().jobs[0].status,'starting')
  queue.progress('request-1','installing')
  assert.equal(queue.get().jobs[0].status,'installing')
  assert.deepEqual(calls.map(call => call.name), ['first'])
  changes(state,'changed','1.0.2')
  finish()
  await task
  assert.deepEqual(calls.map(call => call.name), ['first','last'])
  assert.deepEqual(queue.get().jobs.map(job => job.status), ['applied','stale','restart'])
  for (const call of calls) assert.deepEqual(Object.keys(call.options).sort(), ['registry','requestId'])
})

test('confirmed rollback continues; rollback failure pauses and does not send next update', async () => {
  const {queue,calls} = harness(['restored','broken','never'].map(name => managed(name)), async (state,name,from,to) => {
    if (name === 'broken') state.delete(name)
    return {from,to,step:'install',result:app('failed'),restore:app(name === 'broken' ? 'failed' : 'applied')}
  })
  await queue.refresh(); await queue.start(queue.get().plan)
  assert.deepEqual(queue.get().jobs.map(job => job.status), ['restored','restore-failed','not-run'])
  assert.deepEqual(calls.map(call => call.name), ['restored','broken'])
})

test('script approval after restored version pauses even if other packages are queued', async () => {
  const {queue,calls} = harness(['approval','never'].map(name => managed(name)), async (_,name,from,to) =>
    ({from,to,step:'install',result:app('failed',{pendingBuilds:[name]}),restore:app('applied')}))
  await queue.refresh(); await queue.start(queue.get().plan)
  assert.equal(queue.get().jobs[0].status,'approval')
  assert.equal(queue.get().jobs[0].oldVersionRestored,true)
  assert.equal(calls.length,1)
})

test('a dropped Remote result is not retried and the queue stops without claiming rollback', async () => {
  const {queue,calls} = harness(['first','never'].map(name => managed(name)), async () => {throw Error('transport reset')})
  await queue.refresh(); await queue.start(queue.get().plan)
  assert.deepEqual(queue.get().jobs.map(job => job.status), ['unknown','not-run'])
  assert.equal(calls.length,1)
})

test('explicit stop leaves outstanding update alone and avoids starting another', async () => {
  let release
  const entered = new Promise(resolve => { release = resolve })
  let done
  const outstanding = new Promise(resolve => { done = resolve })
  const {queue, calls} = harness(['first','never'].map(name => managed(name)), async (state,name,from,to) => {
    release()
    await outstanding
    changes(state,name,to)
    return {from,to,step:'install',result:app('applied')}
  })
  await queue.refresh()
  const task = queue.start(queue.get().plan)
  await entered
  queue.stop()
  done()
  await task
  assert.deepEqual(queue.get().jobs.map(job => job.status), ['applied','not-run'])
  assert.equal(calls.length,1)
})

test('a changed source invalidates confirmation; a held cross-tab lock never starts an operation', async () => {
  const stale = harness([managed('plugin')])
  await stale.queue.refresh()
  stale.queue.setMarket(market(async () => page([])))
  await stale.queue.start(stale.queue.get().plan)
  assert.equal(stale.calls.length,0)
  const held = harness([managed('plugin')],undefined,async () => false)
  await held.queue.refresh(); await held.queue.start(held.queue.get().plan)
  assert.equal(held.calls.length,0)
  assert.equal(held.queue.get().message,'busy')
})

const pane = '1'.repeat(32), otherPane = '2'.repeat(32)
const endpoint = 'http://localhost:49001' + bulkPath
async function hostCall(runs, body, tab = pane, extraHeaders = {}) {
  const response = await runs.fetch(new Request(endpoint,{
    method:body ? 'POST' : 'GET',
    headers:{[tabHeader]:tab,host:'localhost:49001',origin:'http://localhost:49001',
      'sec-fetch-site':'same-origin','content-type':'application/json',...extraHeaders},
    ...(body ? {body:JSON.stringify(body)} : {}),
  }))
  return {status:response.status,view:await response.json()}
}
async function hostPhase(runs, phase, tab = pane) {
  for(let i=0;i<40;i++) {
    const {view} = await hostCall(runs,undefined,tab)
    if (view.phase === phase) return view
    await new Promise(resolve => setTimeout(resolve,2))
  }
  assert.fail('Host never reached ' + phase)
}
function nativeManager(initial, apply) {
  const state = new Map(initial.map(item => [item.name,item]))
  const calls = []
  return {state,calls,manager:bindManager({
    listBundles: () => [...state.values()],
    listVersions: name => listed(state.get(name).version,[version('1.1.0')]),
    updateBundle: async (name,to,options) => {
      const from = state.get(name).version
      calls.push({name,options})
      if (apply) return apply(state,name,from,to)
      changes(state,name,to)
      return {from,to,step:'install',result:app('applied')}
    },
  },'host')}
}

test('Host keeps a single confirmed batch through an unrelated browser request; reload never repeats a write', async () => {
  let entered, release
  const first = new Promise(resolve => {release = resolve})
  const pending = new Promise(resolve => {entered = resolve})
  const {manager,calls} = nativeManager([managed('one'),managed('two')],async (state,name,from,to) => {
    if (name === 'one') {entered(); await first}
    changes(state,name,to)
    return {from,to,step:'install',result:app('applied')}
  })
  const runs = makeRuns(manager)
  try {
    const initial = await hostCall(runs,{action:'preview'})
    assert.equal(initial.view.phase,'refreshing')
    const preview = await hostPhase(runs,'ready')
    assert.equal(preview.items.length,2)
    assert.equal('spec' in preview.items[0],false)
    assert.equal('registry' in preview.items[0],false)
    assert.deepEqual(calls,[])
    await hostCall(runs,{action:'start',ticket:preview.ticket,selected:[0,1]})
    await pending
    assert.equal((await hostCall(runs)).view.ticket,preview.ticket)
    assert.equal((await hostCall(runs)).view.phase,'running')
    assert.equal((await hostCall(runs,undefined,otherPane)).view.phase,'idle')
    assert.equal((await hostCall(runs,{action:'start',ticket:preview.ticket,selected:[0,1]})).view.phase,'running')
    assert.equal(calls.length,1)
    release()
    const done = await hostPhase(runs,'done')
    assert.deepEqual(done.jobs.map(job => job.status),['applied','applied'])
    assert.equal((await hostCall(runs,{action:'start',ticket:preview.ticket,selected:[0,1]})).view.phase,'done')
    assert.deepEqual(calls.map(call => call.name),['one','two'])
    for (const call of calls) assert.equal('approvedBuilds' in call.options,false)
  } finally { release(); runs.dispose() }
})

test('write route rejects cross-site requests, arbitrary targets, mismatched tickets and stale previews', async () => {
  const {manager,calls} = nativeManager([managed('one')])
  let offset = 0
  const runs = makeRuns(manager,() => Date.now()+offset)
  try {
    assert.equal((await hostCall(runs,{action:'preview'},pane,{'sec-fetch-site':'cross-site',origin:'https://example.test'})).status,403)
    assert.equal((await hostCall(runs,{action:'preview',name:'forged'})).status,400)
    assert.equal((await hostCall(runs)).view.phase,'idle')
    await hostCall(runs,{action:'preview'})
    const preview = await hostPhase(runs,'ready')
    assert.equal((await hostCall(runs,{action:'start',ticket:preview.ticket,selected:[0],approvedBuilds:['arbitrary']})).status,400)
    assert.equal((await hostCall(runs,{action:'start',ticket:'ffffffff-ffff-ffff-ffff-ffffffffffff',selected:[0]})).status,409)
    assert.equal((await hostCall(runs,{action:'start',ticket:preview.ticket,selected:[0]},otherPane)).status,409)
    offset = 16*60_000
    assert.equal((await hostCall(runs,{action:'start',ticket:preview.ticket,selected:[0]})).view.stale,true)
    assert.deepEqual(calls,[])
  } finally { runs.dispose() }
})

test('only indices from the current preview can be confirmed, and duplicate writes do not add jobs', async () => {
  const {manager,calls,state} = nativeManager([managed('one'),managed('two'),managed('three')])
  const runs = makeRuns(manager)
  try {
    await hostCall(runs,{action:'preview'})
    const {ticket,items} = await hostPhase(runs,'ready')
    assert.deepEqual(items.map(item => item.name),['one','two','three'])
    for (const selected of [undefined,[],[-1],[0,0],[2,0],[3],[0.5],['two']]) {
      assert.equal((await hostCall(runs,{action:'start',ticket,selected})).status,400)
      assert.deepEqual(calls,[])
    }
    const payload = {action:'start',ticket,selected:[1]}
    assert.equal((await hostCall(runs,payload)).status,200)
    const result = await hostPhase(runs,'done')
    assert.deepEqual(result.jobs.map(job => [job.item.name,job.status]),[['two','applied']])
    assert.equal(state.get('one').version,'1.0.0')
    assert.equal(state.get('two').version,'1.1.0')
    assert.equal(state.get('three').version,'1.0.0')
    assert.equal((await hostCall(runs,{...payload,selected:[0,2]})).view.phase,'done')
    assert.deepEqual(calls.map(call => call.name),['two'])
  } finally { runs.dispose() }
})

test('the update URL honours the DSH page base and never targets another origin', () => {
  const origin = 'https://dsh.example.test'
  assert.equal(bulkEndpoint(origin+'/',origin).href,origin+bulkPath)
  assert.equal(bulkEndpoint(origin+'/tools/dsh/',origin).href,origin+'/tools/dsh'+bulkPath)
  assert.throws(() => bulkEndpoint('https://elsewhere.example.test/',origin))
})
