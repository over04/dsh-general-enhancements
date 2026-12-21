import test from 'node:test'
import assert from 'node:assert/strict'
import { mountToolDeadline, resolveToolTimeout } from '../../lib/tool-deadline.js'

const schema = (name, property) => ({name,parameters:{type:'object',properties:{timeoutMs:{type:'number'},[property]:{type:'string'}}}})
const bash = schema('bash','command')
const runCode = schema('run_code','code')
const exec = (name,args,definition) => ({name,arguments:args,definition})
function fixture() {
  let limit=90_000, active=true
  const providers = {
    shell:{resolve({timeoutMs}) {return {timeoutMs:Math.min(timeoutMs ?? limit,300_000)}}},
    ptcRuntime:{timeout:{defaultMs:120_000,maxMs:600_000}},
    loader:{entries:() => [{options:{name:'@deepseek-ai/dsh-tool-call-timeout-policy'},disabled:!active,fiber:{uid:1}}]},
  }
  const ctx={get:key=>providers[key],tools:{get:name=>name==='bash'?bash:undefined}}
  return {ctx, defaultShellTimeout:ms=>{limit=ms}, disablePolicy:()=>{active=false}}
}

test('native and PTC inner calls use the active shell provider for defaults and overrides', () => {
  const {ctx,defaultShellTimeout}=fixture()
  assert.equal(resolveToolTimeout(ctx,{name:'bash',arguments:{command:'true'}}),90_000)
  defaultShellTimeout(21_000)
  assert.equal(resolveToolTimeout(ctx,exec('bash',{command:'true'},bash)),21_000)
  const inner={rootCallId:'outer',callId:'nested',schema:bash,name:'bash',arguments:{command:'true',timeoutMs:9_000_000_000}}
  assert.equal(resolveToolTimeout({...ctx,tools:{get:()=>undefined}},inner),300_000)
  assert.equal(resolveToolTimeout(ctx,{...inner,arguments:{...inner.arguments,timeoutMs:8000}}),8000)
})

test('PTC outer uses the stock runtime budget independently of any nested call', () => {
  const {ctx}=fixture()
  assert.equal(resolveToolTimeout(ctx,exec('run_code',{code:'return 1'},undefined)),120_000)
  assert.equal(resolveToolTimeout(ctx,exec('run_code',{code:'return 1',timeoutMs:900_000},runCode)),600_000)
  assert.equal(resolveToolTimeout(ctx,exec('run_code',{code:'return 1',timeoutMs:0},runCode)),undefined)
})

test('only an active official policy enforces definition budgets; unknown args are not treated as deadlines', () => {
  const {ctx,disablePolicy}=fixture()
  assert.equal(resolveToolTimeout(ctx,exec('some-tool',{timeoutMs:9}, {...schema('some-tool','text'),timeoutMs:5300})),5300)
  assert.equal(resolveToolTimeout(ctx,exec('bash',{command:'true',timeoutMs:10_000},{...bash,timeoutMs:5000})),5000)
  disablePolicy()
  assert.equal(resolveToolTimeout(ctx,exec('some-tool',{timeoutMs:9}, {...schema('some-tool','text'),timeoutMs:5300})),undefined)
  assert.equal(resolveToolTimeout(ctx,exec('bash',{command:'true',run_in_background:true,timeoutMs:1000},bash)),undefined)
  assert.equal(resolveToolTimeout(ctx,exec('ask_user_question',{questions:[]},{})),undefined)
})

test('live deadlines are scoped by session and exact call id and cleared on settle', async () => {
  const {ctx}=fixture()
  const endpoints=new Map()
  let around
  ctx.on=(_name,fn)=>{around=fn;return ()=>{around=undefined}}
  ctx.connection={fetch:{register(spec){endpoints.set(spec.path,spec);return ()=>endpoints.delete(spec.path)}}}
  const cleanup=mountToolDeadline(ctx)
  const read=id=>[...endpoints.values()][0].fetch(new Request('http://localhost/api?session='+id)).json()
  const dispatch=(callId,name,args,definition,next)=>around({callId,agent:{session:{id:'session-a'}},...exec(name,args,definition)},next)
  try {
    await dispatch('parent','run_code',{code:'return 1'},runCode,async()=>{
      await dispatch('inner','bash',{command:'true',timeoutMs:7000},bash,async()=>{
        assert.deepEqual((await read('session-a')).map(({callId,timeoutMs})=>[callId,timeoutMs]),[['parent',120_000],['inner',7000]])
        assert.deepEqual(await read('session-b'),[])
      })
      assert.deepEqual((await read('session-a')).map(x=>x.callId),['parent'])
    })
    assert.deepEqual(await read('session-a'),[])
  } finally {cleanup()}
})

test('job_output reads its own live budget for normal and PTC, never starts or kills the job', () => {
  const {ctx} = fixture()
  const schema = {name:'job_output',parameters:{type:'object',properties:{
    job_id:{type:'string'},wait:{type:'boolean'},
    timeout_ms:{type:'number',description:'Max wait in milliseconds with wait: true. Defaults to and is capped by configuration.'},
  }}}
  const entry = {options:{name:'@deepseek-ai/dsh-tool-jobs'},disabled:false}
  const active = {uid:1,entry,effectiveConfig:{waitTimeoutMs:31_000,maxWaitTimeoutMs:250_000}}
  const fibers = [active]
  let status = 'running'
  const agent = {id:'session-a'}
  const host = {...ctx,registry:{values:()=>[{fibers}]},
    get:key=>key === 'jobs'?{get:(job,caller)=>{
      assert.equal(job,'demo-job')
      assert.equal(caller,'session-a')
      return {status}
    }}:ctx.get(key),
  }
  const run = options => resolveToolTimeout(host,{name:'job_output',schema,agent,
    arguments:{job_id:'demo-job',wait:true,...options}})
  assert.equal(run({timeout_ms:150_000}),150_000)
  fibers.push({uid:2,entry:{options:{name:'third-party-jobs'},disabled:false},
    effectiveConfig:{waitTimeoutMs:500,maxWaitTimeoutMs:1000}})
  assert.equal(run({timeout_ms:150_000}),150_000)
  fibers.pop()
  assert.equal(run({}),31_000)
  assert.equal(run({timeout_ms:900_000}),250_000)
  assert.equal(run({wait:false,timeout_ms:150_000}),undefined)
  assert.equal(run({timeout_ms:-1}),undefined)
  const native = {...exec('job_output',{job_id:'demo-job',wait:true,timeout_ms:150_000},schema),agent}
  assert.equal(resolveToolTimeout(host,native),150_000)
  schema.parameters.properties.timeout_ms.description = '等待上限（毫秒）'
  assert.equal(resolveToolTimeout(host,native),150_000)
  const custom = {...native,definition:{...schema,parameters:{properties:{job_id:{type:'string'},wait:{type:'boolean'}}}}}
  assert.equal(resolveToolTimeout(host,custom),undefined)
  status = 'completed'
  assert.equal(run({timeout_ms:150_000}),undefined)
  status = 'running'
  fibers.push({...active,effectiveConfig:{waitTimeoutMs:500,maxWaitTimeoutMs:5000}})
  assert.equal(run({timeout_ms:150_000}),undefined)
  fibers.pop()
  entry.disabled=true
  assert.equal(run({timeout_ms:150_000}),undefined)
})
