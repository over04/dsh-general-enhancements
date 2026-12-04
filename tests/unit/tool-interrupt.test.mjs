import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mountToolInterrupt} from '../../lib/tool-interrupt.js'

test('One interrupt stops an agent batch, skips late calls and preserves its next step',async()=>{
  const hooks = {}
  let route
  const dispose=mountToolInterrupt({
    inject(){},
    on(event,fn){hooks[event]=fn;return()=>{}},
    connection:{fetch:{register(r){route=r;return()=>{}}}}
  })
  const caller = new AbortController()
  const child = {session:{id:'child'}}
  const parent = {session:{id:'parent'}}
  const step = {}
  const make = (agent,callId,toolStep=step,rootCallId=callId) =>
    ({agent,callId,toolStep,rootCallId,name:rootCallId===callId?'run_code':'bash',signal:caller.signal})
  let release
  const naturally = new Promise(resolve=>{release=resolve})
  const run = exec=>hooks['tools/execute'](exec,()=>new Promise(resolve=>{
    exec.signal.addEventListener('abort',()=>resolve({isError:true}),{once:true})
    void naturally.then(()=>resolve({isError:false,value:'intact'}))
  }))
  const get = async session => (await route.fetch(new Request('http://localhost'+route.path+'?session='+session))).json()
  const stop = (session,batch) => route.fetch(new Request('http://localhost'+route.path,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session,batch}),
  }))
  try {
    const parentRun = run(make(parent,'same-id'))
    const childRun = run(make(child,'same-id'))
    const childPeer = run(make(child,'peer'))
    const leafRun = run(make(child,'nested',step,'same-id'))
    const rows = await get('child')
    assert.deepEqual(rows.map(row=>row.call),['same-id','peer'])
    assert.equal(rows[0].batch,rows[1].batch)
    assert.notEqual(rows[0].batch,(await get('parent'))[0].batch)
    assert.equal((await stop('parent',rows[0].batch)).status,409)
    assert.equal((await stop('child',rows[0].batch)).status,202)
    for(const result of await Promise.all([childRun,childPeer,leafRun])) {
      assert.deepEqual(result.content,[{type:'text',text:'Tool call interrupted by the user.'}])
    }
    const late = make(child,'late')
    assert.deepEqual(await hooks['tools/pre-execute'](late,()=>assert.fail('late policy ran')),{kind:'cancel'})
    assert.deepEqual((await hooks['tools/post-execute'](late,{},()=>assert.fail('late result not mapped'))).feedback,
      [{type:'text',text:'Tool call interrupted by the user.'}])
    assert.equal((await hooks['tools/execute'](late,()=>assert.fail('late tool ran'))).isError,true)
    assert.equal(caller.signal.aborted,false)
    const newStep = make(child,'new-step',{})
    assert.equal((await hooks['tools/execute'](newStep,async()=>({value:42}))).value,42)
    release()
    assert.equal((await parentRun).value,'intact')
  } finally {release();await dispose()}
})

test('Interrupt keeps reporting the outer call while only nested work is live', async () => {
  let execute, route, finish
  const dispose = mountToolInterrupt({
    inject(){},
    on(event,fn){if (event === 'tools/execute') execute = fn; return () => {}},
    connection:{fetch:{register(value){route = value; return () => {}}}},
  })
  const agent = {session:{id:'nested-session'}}
  const toolStep = {}
  const signal = new AbortController().signal
  const outer = {agent, toolStep, signal, name:'run_code', callId:'code'}
  const nested = {agent, toolStep, signal, name:'bash', callId:'command', rootCallId:'code'}
  const get = async () => (await route.fetch(new Request('http://localhost'+route.path+'?session=nested-session'))).json()
  try {
    const program = execute(outer, () => new Promise(resolve => { finish = resolve }))
    const child = execute(nested, () => new Promise(resolve => nested.signal.addEventListener('abort', resolve, {once:true})))
    const [running] = await get()
    assert.equal(running.call, 'code')
    assert.equal((await get()).length, 1, 'outer and child share one row')
    finish({isError:false})
    await program
    assert.deepEqual(await get(), [running], 'the row survives after the outer execution exits')
    const response = await route.fetch(new Request('http://localhost'+route.path,{
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({session:'nested-session', batch:running.batch}),
    }))
    assert.equal(response.status, 202)
    assert.equal((await child).error.info.code, 'TOOL_INTERRUPTED_BY_USER')
    assert.deepEqual(await get(), [])
  } finally { await dispose() }
})

test('SSH command group stops while an unrelated process remains live', {skip:process.platform!=='linux'}, async()=>{
  const {makeSshInterrupt}=await import('../../lib/ssh-interrupt.js')
  const {spawn}=await import('node:child_process')
  const {mkdtemp,readFile,rm}=await import('node:fs/promises')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const path=await mkdtemp(join(tmpdir(),'dsh-owned-group-'))
  const independent=spawn('sleep',['20'])
  function exec(_alias,command) {
    return new Promise((resolve,reject)=>{
      const process=spawn('/bin/sh',['-c',command],{cwd:path,env:{...globalThis.process.env,SHELL:'/bin/sh'}})
      let stdout='',stderr=''
      process.stdout.on('data',c=>{stdout+=c})
      process.stderr.on('data',c=>{stderr+=c})
      process.once('error',reject)
      process.once('close',exitCode=>resolve({success:exitCode===0,exitCode,stdout,stderr,timedOut:false,durationMs:0}))
    })
  }
  try {
    const plan=await makeSshInterrupt({exec}).prepare({alias:'local-ssh-fixture',command:'printf "%s" "$$" > worker; sleep 20'},new AbortController().signal)
    assert.ok(plan)
    const running=plan.run()
    let pid
    for(let i=0;i<40&&!pid;i++){
      pid=await readFile(join(path,'worker'),'utf8').catch(()=>undefined)
      if(!pid) await new Promise(r=>setTimeout(r,30))
    }
    assert.match(pid,/^\d+$/)
    assert.equal(await plan.stop(),true)
    assert.equal((await running).success,false)
    assert.equal(independent.exitCode,null)
    const processState=await readFile('/proc/'+pid+'/stat','utf8').catch(()=>null)
    assert.ok(!processState||/\) [ZX] /.test(processState))
    plan.dispose()
  } finally {
    independent.kill()
    await rm(path,{recursive:true,force:true})
  }
})
