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
    "export * from './src/features/plugin-updates/discover-refresh.ts'",
    "export * from './src/features/plugin-updates/batch-protocol.ts'",
  ].join('\n')},
})
const {bindManager, bindMarket, makePlan, PlanCache, BulkClient, Queue, makeRuns, bulkEndpoint, bulkPath, enableDiscoverRevalidation, upstreamRefreshURL, decodeView, decodeBadRequest, bulkProtocol} = await import(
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
const app = (application, extra = {}) => ({application, changed:application === 'applied', ...extra})
const changes = (state, name, version) => state.set(name, {...state.get(name), version})
function harness(initial, updater = async (state, name, from, to) => {
  changes(state, name, to)
  return {from, to, step:'install', result:app('applied')}
}, guard = async action => { await action(); return true }) {
  const state = new Map(initial.map(item => [item.name,item]))
  const calls = []
  const manager = bindManager({
    listBundles: async () => [...state.values()],
    listVersions: async name => listed(state.get(name).version, [version('1.1.0')]),
    updateBundle: async (name, to, options) => {
      const from = state.get(name).version
      calls.push({name, to, options})
      return updater(state, name, from, to)
    },
  })
  let requests = 0
  const queue = new Queue(manager, guard, () => 'request-' + ++requests)
  return {state, calls, queue}
}
const targets = queue => queue.get().plan.rows.flatMap(row => row.candidate ?? [])
function market(read) { return bindMarket({listIndexes: () => [{url:configured}], search: read}) }
function page(entries, fetchedAt = 200, nextOffset = null) { return {entries, fetchedAt, nextOffset} }

test('a failed Host inventory read is not retried with a different signature', async () => {
  let calls = 0
  const manager = bindManager({listBundles() { calls++; throw Error('inventory unavailable') }})
  await assert.rejects(manager.bundles(),/inventory unavailable/)
  assert.equal(calls,1)
})

test('fresh index bypasses host cache; subsequent pages use same snapshot; npm and Git retain installed release channel', async () => {
  const queries = []
  const plan = await makePlan(bindManager({
    listBundles: async () => [
      managed('npm-stable'), managed('npm-dev','1.0.0-dev.9'), managed('git-dev','1.0.0-dev.9',{update:'git',source:pinned('a')}),
      managed('dsh-general-enhancements'), managed('provided',undefined,{official:true}),
    ],
    listVersions: async name => name === 'npm-stable' ? listed('1.0.0', [
      version('2.0.0-rc.3'), version('1.8.0',{bundle:false}), version('1.7.0',{deprecated:'deprecated'}),
      version('1.6.0',{incompatible:{}}), version('1.5.0'),
    ]) : listed('1.0.0-dev.9', [version('1.1.0'),version('1.0.0-dev.10')]),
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
    listBundles: async () => [managed('registry'),managed('git',undefined,{update:'git'})],
    listVersions: async () => listed('1.0.0',[version('1.2.0')]),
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
    listBundles: async () => [managed('git',undefined,{update:'git',source:pinned('a')})],
    listVersions: () => assert.fail('Git does not use npm'),
    updateBundle: () => assert.fail('no updates'),
  })
  const plan = await makePlan(manager,bindMarket({
    listIndexes: () => [{url:configured},{url:configured+'-other'}],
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
  const candidates = targets(queue)
  const task = queue.start(candidates)
  await arrived
  await queue.start(candidates)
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
  await queue.refresh(); await queue.start(targets(queue))
  assert.deepEqual(queue.get().jobs.map(job => job.status), ['restored','restore-failed','not-run'])
  assert.deepEqual(calls.map(call => call.name), ['restored','broken'])
})

test('script approval after restored version pauses even if other packages are queued', async () => {
  const {queue,calls} = harness(['approval','never'].map(name => managed(name)), async (_,name,from,to) =>
    ({from,to,step:'install',result:app('failed',{pendingBuilds:[name]}),restore:app('applied')}))
  await queue.refresh(); await queue.start(targets(queue))
  assert.equal(queue.get().jobs[0].status,'approval')
  assert.equal(queue.get().jobs[0].oldVersionRestored,true)
  assert.equal(calls.length,1)
})

test('a dropped Remote result is not retried and the queue stops without claiming rollback', async () => {
  const {queue,calls} = harness(['first','never'].map(name => managed(name)), async () => {throw Error('transport reset')})
  await queue.refresh(); await queue.start(targets(queue))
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
  const task = queue.start(targets(queue))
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
  await stale.queue.start(targets(stale.queue))
  assert.equal(stale.calls.length,0)
  const held = harness([managed('plugin')],undefined,async () => false)
  await held.queue.refresh(); await held.queue.start(targets(held.queue))
  assert.equal(held.calls.length,0)
  assert.equal(held.queue.get().message,'busy')
})

const pane = '1'.repeat(32), otherPane = '2'.repeat(32)
const endpoint = 'http://localhost:49001' + bulkPath
async function hostCall(runs, body, tab = pane) {
  const response = await runs.fetch(new Request(endpoint,{
    method:'POST',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({tab,...(body ?? {action:'status'})}),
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
  })}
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

test('Desktop can preview and read status after Connection strips the origin headers',async () => {
  const {manager,calls} = nativeManager([managed('one')])
  const runs = makeRuns(manager)
  try {
    assert.equal((await hostCall(runs,{action:'preview'})).status,200)
    assert.equal((await hostPhase(runs,'ready')).items.length,1)
    assert.deepEqual(calls,[])
  } finally { runs.dispose() }
})

test('write route rejects arbitrary targets, mismatched tickets and stale previews', async () => {
  const {manager,calls} = nativeManager([managed('one')])
  let offset = 0
  const runs = makeRuns(manager,() => Date.now()+offset)
  try {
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

test('Raw refresh nonce preserves the known CDN origin and does not rewrite configured queries or arbitrary servers', () => {
  const raw = 'https://raw.githubusercontent.com/over04/plugin-index/main/dsh-index-dev.json'
  assert.equal(upstreamRefreshURL(new URL(raw),'fresh-1'),raw+'?__dsh_index_refresh=fresh-1')
  for (const address of [raw+'?version=3',raw.replace('raw.githubusercontent.com','raw.githubusercontent.com.example.test'),
    'https://example.test/index.json','http://127.0.0.1:32000/index.json']) {
    assert.equal(upstreamRefreshURL(new URL(address),'fresh-1'),address)
  }
})

test('native document uses the same source key and revalidates only explicit HTTP index reads', async () => {
  const raw = 'https://raw.githubusercontent.com/over04/plugin-index/main/dsh-index-dev.json'
  const pending = new Map()
  const signal = new AbortController().signal
  const wire = []
  const systemFetch = globalThis.fetch
  const refs = []
  const mock = async (seen,init) => {
    if (String(seen).startsWith('https://api.github.com/')) {
      refs.push({seen:String(seen),init})
      return Response.json({ref:'refs/heads/main',object:{type:'commit',sha:(refs.length === 1 ? 'a' : 'b').repeat(40)}})
    }
    wire.push({seen,init})
    return {ok:true}
  }
  globalThis.fetch = mock
  const service = {
    pending, search() {},
    fetchIndex(url) {
      return globalThis.fetch(url,{headers:{accept:'application/json'},signal,redirect:'error'})
    },
    document(url,refresh,fetchedAt) {
      return pending.get(url) ?? this.fetchIndex(url).then(() => ({url,refresh,fetchedAt}))
    },
  }
  const original = service.document
  const dispose = enableDiscoverRevalidation(service)
  try {
    assert.notEqual(service.document,original)
    assert.deepEqual(await service.document(raw,false,42),{url:raw,refresh:false,fetchedAt:42})
    const forced = service.document(raw,true)
    assert.equal(globalThis.fetch,mock)
    assert.deepEqual(await forced,{url:raw,refresh:true,fetchedAt:undefined})
    assert.equal(globalThis.fetch,mock)
    await service.document(raw,true)
    await service.document(raw+'?tag=kept',true)
    await service.document('git+https://example.test/index?path=a.json',true)
    assert.equal(wire[0].seen,raw)
    assert.equal(new URL(wire[1].seen).origin,'https://raw.githubusercontent.com')
    assert.ok(wire[1].seen.endsWith('/plugin-index/'+'a'.repeat(40)+'/dsh-index-dev.json'))
    assert.ok(wire[2].seen.endsWith('/plugin-index/'+'b'.repeat(40)+'/dsh-index-dev.json'))
    assert.equal(refs.length,2)
    assert.notEqual(refs[0].seen,refs[1].seen)
    for (const request of refs) {
      const endpoint=new URL(request.seen)
      assert.equal(endpoint.origin+endpoint.pathname,'https://api.github.com/repos/over04/plugin-index/git/ref/heads/main')
      assert.ok(endpoint.searchParams.get('__dsh_index_refresh'))
      assert.equal(request.init.cache,'no-store')
      assert.equal(request.init.credentials,'omit')
      assert.equal(request.init.redirect,'error')
      assert.equal(request.init.headers['cache-control'],'no-cache')
    }
    assert.equal(wire[3].seen,raw+'?tag=kept')
    for (const request of wire.slice(1,4)) {
      assert.equal(request.init.signal,signal)
      assert.equal(request.init.cache,'no-store')
      assert.equal(request.init.redirect,'error')
      assert.equal(request.init.headers.get('cache-control'),'no-cache')
      assert.equal(request.init.headers.get('pragma'),'no-cache')
    }
    assert.equal(wire[4].init.headers['cache-control'],undefined)
  } finally {
    dispose()
    globalThis.fetch = systemFetch
  }
  assert.equal(service.document,original)
})

test('Discover replaces the whole index immediately, even when earlier reads finish out of order', async () => {
  const url='https://example.test/index.json', other='https://example.test/other.json'
  const requests=[]
  const service={
    cache:new Map([[other,'untouched']]), pending:new Map(), errors:new Map(), search(){},
    fetchIndex(){
      return new Promise((resolve,reject)=>requests.push({resolve,reject}))
    },
    // Match DSH's native fetchShared, including the unconditional pending cleanup.
    async document(key,refresh){
      if (!refresh && this.cache.has(key)) return this.cache.get(key)
      if (!this.pending.has(key)) {
        this.pending.set(key,this.fetchIndex(key).then(value=>{
          this.cache.set(key,value)
          this.errors.delete(key)
          return value
        },error=>{
          this.errors.set(key,error.message)
          throw error
        }).finally(()=>this.pending.delete(key)))
      }
      return this.pending.get(key)
    },
  }
  let invalidations=0
  const dispose=enableDiscoverRevalidation(service,()=>invalidations++)
  try {
    const initial=service.document(url,false)
    const secondWindow=service.document(url,false)
    const first=service.document(url,true)
    assert.equal(requests.length,2,'refresh starts without waiting for the ordinary request')
    requests[1].resolve(['one','removed'])
    await first
    assert.deepEqual(await initial,['one','removed'])
    assert.deepEqual(await secondWindow,['one','removed'])
    requests[0].resolve(['outdated'])
    await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(await service.document(url,false),['one','removed'])

    const slow=service.document(url,true)
    assert.equal(service.cache.has(url),false)
    const latest=service.document(url,true)
    assert.equal(requests.length,4)
    requests[2].reject(Error('late failure'))
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(service.errors.has(url),false)
    const joined=service.document(url,false)
    assert.equal(requests.length,4,'older cleanup cannot remove the newest pending request')
    requests[3].resolve(['two'])
    assert.deepEqual(await latest,['two'])
    assert.deepEqual(await slow,['two'])
    assert.deepEqual(await joined,['two'])
    assert.deepEqual(service.cache.get(url),['two'])

    const failed=service.document(url,true)
    requests[4].reject(Error('bad index'))
    await assert.rejects(failed,/bad index/)
    assert.equal(service.cache.has(url),false,'failure must not restore a reusable old document')
    assert.equal(invalidations,4)
    assert.equal(service.cache.get(other),'untouched')
    const next=service.document(url,false)
    requests[5].resolve(['recovered'])
    assert.deepEqual(await next,['recovered'])
  } finally { dispose() }
})

test('a native read started before plugin activation cannot overwrite the first refresh', async () => {
  const url='https://example.test/index.json'
  const cache=new Map(), pending=new Map()
  let finish
  const previous=new Promise(resolve=>{finish=resolve})
    .then(()=>cache.set(url,'old')).finally(()=>pending.delete(url))
  pending.set(url,previous)
  const service={
    cache,pending,search(){},fetchIndex(){},
    async document(key) {
      assert.equal(cache.has(key),false)
      cache.set(key,'new')
      return 'new'
    },
  }
  const dispose=enableDiscoverRevalidation(service)
  try {
    const fresh=service.document(url,true)
    finish()
    assert.equal(await fresh,'new')
    await previous
    assert.equal(cache.get(url),'new')
  } finally { dispose() }
})

test('reports the exact non-mutating HTTP 400 reasons for a broken or mismatched request', async () => {
  const {manager,calls} = nativeManager([managed('one')])
  const runs = makeRuns(manager)
  try {
    const missing = await hostCall(runs,{action:'preview'},'')
    assert.equal(missing.status,400)
    assert.equal(decodeBadRequest(missing.view),'tab')
    const broken = await runs.fetch(new Request(endpoint,{method:'POST',body:'not JSON',
      headers:{'content-type':'application/json'}}))
    assert.equal(broken.status,400)
    assert.equal(decodeBadRequest(await broken.json()),'body')
    await hostCall(runs,{action:'preview'})
    const current = await hostPhase(runs,'ready')
    assert.equal(decodeView(current).protocol,bulkProtocol)
    const {protocol:discarded,...previous} = current
    assert.equal(decodeView(previous).protocol,undefined)
    const mismatched = await hostCall(runs,{action:'start',ticket:current.ticket})
    assert.equal(mismatched.status,400)
    assert.equal(decodeBadRequest(mismatched.view),'action')
    const wrong = await hostCall(runs,{action:'start',ticket:current.ticket,selected:[1]})
    assert.equal(wrong.status,400)
    assert.equal(decodeBadRequest(wrong.view),'selection')
    assert.equal(decodeBadRequest({error:'selection'}),undefined)
    assert.deepEqual(calls,[])
  } finally {runs.dispose()}
})

test('a mismatched GitHub branch response falls back to its original public Raw path without sending credentials', async () => {
  const raw = 'https://raw.githubusercontent.com/over04/plugin-index/main/dsh-index-dev.json'
  const systemFetch = globalThis.fetch
  const requested = []
  globalThis.fetch = async (seen,init) => {
    requested.push({seen:String(seen),init})
    return String(seen).startsWith('https://api.github.com')
      ? Response.json({ref:'refs/heads/other',object:{type:'commit',sha:'c'.repeat(40)}})
      : new Response('index')
  }
  const service = {pending:new Map(),search(){},
    fetchIndex(url){return fetch(url,{signal:new AbortController().signal,redirect:'error',headers:{accept:'application/json'}})},
    document(url){return this.fetchIndex(url)},
  }
  const dispose = enableDiscoverRevalidation(service)
  try {
    await service.document(raw,true)
    assert.equal(requested[0].init.credentials,'omit')
    assert.equal(new URL(requested[1].seen).pathname,new URL(raw).pathname)
    assert.ok(new URL(requested[1].seen).searchParams.get('__dsh_index_refresh'))
  } finally {
    dispose()
    globalThis.fetch = systemFetch
  }
})

test('preview cache shares reads across tabs, forces only on demand, and skips unused indexes', async () => {
  let reads=0, lookups=0, unlock
  const gate=new Promise(resolve=>{unlock=resolve})
  const icon='data:image/png;base64,AA=='
  const {manager}=nativeManager([managed('one','1.0.0',{meta:{icon}}),managed('dsh-general-enhancements')])
  const versions=manager.versions
  const runs=makeRuns({...manager,versions:async name=>{reads++;await gate;return versions(name)}})
  runs.setMarket({indexes:async()=>{lookups++;return []}})
  try {
    await Promise.all([pane,otherPane].map(tab=>hostCall(runs,{action:'preview'},tab)))
    unlock()
    const [first,second]=await Promise.all([pane,otherPane].map(tab=>hostPhase(runs,'ready',tab)))
    assert.notEqual(first.ticket,second.ticket)
    assert.equal(first.items[0].key,second.items[0].key)
    assert.equal(decodeView(first).items[0].icon,icon)
    assert.equal(decodeView({...first,items:[{...first.items[0],icon:'https://example.invalid/plugin.png'}]}).items[0].icon,undefined)
    assert.equal(reads,1)
    await hostCall(runs,{action:'preview'})
    await hostPhase(runs,'ready')
    assert.equal(reads,1)
    assert.equal((await hostCall(runs,{action:'preview',mode:'force',url:'unexpected'})).status,400)
    await hostCall(runs,{action:'preview',mode:'force'})
    await hostPhase(runs,'ready')
    assert.equal(reads,2)
    runs.change(false)
    await hostCall(runs,{action:'preview'})
    await hostPhase(runs,'ready')
    assert.equal(reads,3)
    assert.equal(lookups,0)
  } finally { unlock();runs.dispose() }
})

test('a failing source retains its old result for display only, independent candidates survive, retry is selective',async()=>{
  const cache=new PlanCache()
  const {manager}=nativeManager(['a','b'].map(name=>managed(name,'1.0.0',{update:'git'})).concat(managed('npm')))
  const calls=[]
  let fail=false
  const market=bindMarket({
    listIndexes:()=>[{url:'https://a.test'},{url:'https://b.test'}],
    search:async (url,query)=>{
      const name=new URL(url).hostname[0]
      calls.push([name,query.refresh])
      if (fail&&name==='b')throw Error('source unavailable')
      return page([git(name,'1.0.0',[gitVersion('1.2.0',pinned(name))])])
    },
  })
  const first=await makePlan(manager,market,cache,'cached')
  assert.deepEqual(first.rows.map(r=>r.candidate.name),['a','b','npm'])
  await makePlan(manager,market,cache,'cached')
  assert.equal(calls.length,2)
  fail=true
  const partial=await makePlan(manager,market,cache,'force')
  assert.deepEqual(partial.rows.map(r=>r.candidate?.name??r.reason),['a','unread','npm'])
  assert.equal(partial.rows[1].previous,'1.2.0')
  assert.equal(partial.sources[1].failed,true)
  fail=false
  const recovered=await makePlan(manager,market,cache,'failed')
  assert.deepEqual(recovered.rows.map(r=>r.candidate.name),['a','b','npm'])
  assert.deepEqual(calls,[['a',undefined],['b',undefined],['a',true],['b',true],['b',true]])
})

test('RC.4 uses only the current market transport and keeps native body checks across asynchronous work',async()=>{
  const prior=globalThis.fetch, seen=[]
  const mock=async (url,init)=>{seen.push([url,init]);return Response.json({ok:true})}
  globalThis.fetch=mock
  const url='https://a.test/index'
  const original=async()=> 'native'
  let published=0
  const service={pending:new Map(),search(){},fetchIndex(){},fetchIndexBody:original,
    readBody:async r=>(await r.json()).ok,
    async document(address){await Promise.resolve();return this.fetchIndexBody(address,new AbortController().signal,msg=>Error(msg))}}
  const release=enableDiscoverRevalidation(service,()=>published++)
  try{
    const [forced,normal]=await Promise.all([service.document(url,true),service.document(url,false)])
    assert.equal(forced,true)
    assert.equal(normal,'native')
    assert.equal(published,1)
    assert.equal(seen.length,1)
    assert.equal(seen[0][1].headers['cache-control'],'no-cache')
    assert.equal(seen[0][1].cache,'no-store')
    assert.equal(globalThis.fetch,mock)
  }finally{release();globalThis.fetch=prior}
  assert.equal(service.fetchIndexBody,original)
})

function clientEnv(t,fetcher){
  const storage=new Map(), timers=new Map()
  const globals={fetch:fetcher,location:{origin:'http://localhost'},document:{baseURI:'http://localhost/',hidden:false},
    sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    window:{setTimeout:(fn,ms)=>{const id=Symbol();timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id)}}
  for (const [key,value] of Object.entries(globals)){
    const before=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else delete globalThis[key]})
  }
  const tick=async()=>{await new Promise(resolve=>setImmediate(resolve))}
  const fire=async ms=>{
    const next=[...timers].find(([,timer])=>timer.ms===ms)
    assert.ok(next,'expected timer '+ms)
    timers.delete(next[0])
    next[1].fn()
    await tick()
  }
  return {fire,tick,timers}
}

test('lost preview, status and confirmation recover by status queries only, even while minimized',async t=>{
  const calls=[]
  const ready={phase:'ready',protocol:bulkProtocol,ticket:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    items:[{name:'pkg',from:'1',to:'2',kind:'registry',key:'a'}],jobs:[]}
  const {fire,tick,timers}=clientEnv(t,async (_,init)=>{
    const body=JSON.parse(init.body)
    assert.equal(init.method,'POST')
    assert.deepEqual(init.headers,{'content-type':'application/json'})
    assert.match(body.tab,/^[0-9a-f]{32}$/)
    calls.push(body.action)
    if(calls.length===1||calls.length===5)return new Promise((_,reject)=>{
      init.signal.addEventListener('abort',()=>reject(init.signal.reason))
    })
    if(calls.length===2)return Response.json({...ready,phase:'refreshing',items:[]})
    if(calls.length===3)throw Error('connection interrupted')
    if(calls.length===6)return Response.json({...ready,phase:'done',jobs:[{item:ready.items[0],status:'applied'}]})
    return Response.json(ready)
  })
  const client=new BulkClient()
  client.monitor(true)
  client.preview()
  assert.equal([...timers.values()].some(t=>t.ms===7000),false)
  await fire(30000)
  await fire(1000)
  await fire(650)
  await fire(1000)
  assert.equal(client.get().view.phase,'ready')
  client.start()
  client.monitor(false)
  await tick()
  await fire(30000)
  await fire(1000)
  assert.equal(client.get().view.phase,'done')
  assert.deepEqual(calls,['preview','status','status','status','start','status'])
  client.dispose()
  assert.equal(timers.size,0)
})

test('a new ticket preserves exclusions by identity even on reorder, never opting into a new or changed target',async t=>{
  let revision=0
  const {tick}=clientEnv(t,async()=>{
    const keys=[['a','b','c'],['c','b','d','a2'],['b','c','a2','d']][revision++]
    return Response.json({phase:'ready',protocol:bulkProtocol,ticket:String(revision).repeat(8)+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      items:keys.map(key=>({key,name:key[0],from:'1',to:key==='a2'?'3':'2',kind:'registry'})),jobs:[]})
  })
  const client=new BulkClient()
  client.preview()
  await tick()
  client.select(1,false)
  client.preview('force')
  await tick()
  assert.deepEqual(client.get().selected,[0])
  client.dispose()
  const restored=new BulkClient()
  restored.monitor(true,true)
  await tick()
  assert.deepEqual(restored.get().selected,[1])
  restored.dispose()
})
