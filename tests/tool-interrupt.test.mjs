import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mountToolInterrupt} from '../lib/tool-interrupt.js'

test('Interrupt targets exactly one call in one agent, retaining all caller signals',async()=>{
  let dispatch, route
  const dispose=mountToolInterrupt({
    inject(){},
    on(_e,fn){dispatch=fn;return()=>{}},
    connection:{fetch:{register(r){route=r;return()=>{}}}}
  })
  const root = new AbortController()
  const child = new AbortController()
  const entries = [
    {agent:{session:{id:'root'}},callId:'same-id',name:'bash',signal:root.signal},
    {agent:{session:{id:'child'}},callId:'same-id',name:'bash',signal:child.signal},
    {agent:{session:{id:'child'}},callId:'sibling',name:'read',signal:child.signal},
  ]
  let naturallyFinish
  const release=new Promise(resolve=>{naturallyFinish=resolve})
  const dryRun=entry=>dispatch(entry,()=>new Promise(resolve=>{
    entry.signal.addEventListener('abort',()=>resolve({isError:true,error:{message:'aborted'},content:[]}),{once:true})
    void release.then(()=>resolve({isError:false,value:'intact',content:[]}))
  }))
  try{
    const pending=entries.map(dryRun)
    const result=await route.fetch(new Request('http://localhost'+route.path,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({session:'child',call:'same-id'}),
    }))
    assert.equal(result.status,202)
    const stopped=await pending[1]
    assert.deepEqual(stopped.content,[{type:'text',text:'Tool call interrupted by the user.'}])
    assert.equal(stopped.isError,true)
    assert.equal(root.signal.aborted,false)
    assert.equal(child.signal.aborted,false)
    assert.equal(entries[1].signal,child.signal)
    assert.ok(entries.every(entry=>!entry.signal.aborted))
    naturallyFinish()
    assert.equal((await pending[0]).value,'intact')
    assert.equal((await pending[2]).value,'intact')
  }finally{naturallyFinish();await dispose()}
})

test('SSH command group stops while an unrelated process remains live', {skip:process.platform!=='linux'}, async()=>{
  const {makeSshInterrupt}=await import('../lib/ssh-interrupt.js')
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
