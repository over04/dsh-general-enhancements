/** Test tool cancellation against an installed DSH Web with mobile or desktop WebKit. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { devices, webkit } from 'playwright-core'
import { createGzip, constants as zlib } from 'node:zlib'

const binary = process.env.DSH_CLI ? process.execPath : process.env.DSH_BIN ?? 'dsh'
const cliArgs = process.env.DSH_CLI ? [process.env.DSH_CLI] : []
const spec = process.env.DSH_PLUGIN_SPEC ?? 'file:' + resolve(new URL('..', import.meta.url).pathname)
test('tool interruption and pending input in DSH Web', { timeout: 150_000 }, async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'dsh-general-webkit-'))
  const home = join(fixture, 'dsh')
  const documents = join(fixture, 'Documents')
  const workspace = join(documents, 'deepseek-harness', 'default-workspace')
  const patch = join(fixture, 'web.patch.yml')
  const env = { ...process.env, HOME: fixture, DSH_HOME: home, PNPM_HOME: join(fixture, 'pnpm'),
    XDG_CACHE_HOME: join(fixture, 'cache'), DEEPSEEK_API_KEY: 'sk-local-browser-fixture' }

  function exited(child) {
    return new Promise((resolveExit, reject) => {
      child.once('error', reject)
      child.once('exit', (code, signal) => resolveExit({ code, signal }))
    })
  }
  async function boot(child, exit) {
    let buffer = ''
    let timer
    try {
      return await Promise.race([
        exit.then(({ code }) => { throw Error('DSH Web exited before startup: ' + code) }),
        new Promise((resolveAddress, reject) => {
          timer = setTimeout(() => reject(Error('DSH Web did not announce its URL: ' + buffer.replace(/token=[A-Za-z0-9_-]+/g, 'token=[redacted]'))), 30_000)
          for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
            buffer = (buffer + chunk).slice(-32_768)
            const url = buffer.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[A-Za-z0-9_-]+/)?.[0]
            if (url) resolveAddress(url)
          })
        }),
      ])
    } finally { clearTimeout(timer) }
  }
  let browser, server, serverExit, modelResult, sshServer
  const useSsh = !!process.env.DSH_SSH_PACKAGE
  const ptc = process.env.DSH_TEST_PTC
  const steer = process.env.DSH_TEST_STEER === '1'
  const batch = process.env.DSH_TEST_BATCH === '1'
  const deadlines = process.env.DSH_TEST_DEADLINES
  const jobWait = process.env.DSH_TEST_JOB_WAIT
  const durationSelector = '[data-dsh-general-tool-duration=live]'
  let followupResult, skippedResult
  const received = []
  const tool = ptc ? 'run_code' : useSsh ? 'ssh_exec' : 'bash'
  const wholeStop = useSsh && process.env.DSH_TEST_WHOLE_STOP === '1'
  const sockets = new Set()
  const children = new Set()
  const mock = createServer(async (req,res)=>{
    let raw=''
    for await(const c of req) raw+=c
    if(!req.url?.endsWith('/messages')) {res.writeHead(404).end();return}
    const body=JSON.parse(raw)
    const results=(body.messages??[]).flatMap(row=>Array.isArray(row.content)?row.content.filter(b=>b.type==='tool_result'):[])
    const id='toolu_interrupt_demo'
    const call=body.tools?.some(t=>t.name===tool) && !results.length && (!steer || received.length === 0)
    if (steer) received.push(JSON.stringify(body.messages))
    if(results.length) modelResult=results.find(r=>r.tool_use_id===id)
    const followup = batch && results.length > 0 && !results.some(r=>r.tool_use_id==='toolu_next_batch')
    skippedResult=results.find(r=>r.tool_use_id==='toolu_waiting_batch')
    followupResult=results.find(r=>r.tool_use_id==='toolu_next_batch')
    const emit=(type, fields)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...fields})+'\n\n')
    res.writeHead(200,{'content-type':'text/event-stream'})
    emit('message_start',{message:{id:'msg_fixture',type:'message',role:'assistant',model:body.model,content:[],
      usage:{input_tokens:10,output_tokens:0}}})
    if(call){
      emit('content_block_start',{index:0,content_block:{type:'tool_use',id,name:tool,input:{}}})
      emit('content_block_delta',{index:0,delta:{type:'input_json_delta',
        partial_json:JSON.stringify(ptc ? {
          code: jobWait
            ? "const result = await tools.bash({command:'sleep 25', description:'Background deadline fixture', run_in_background:true}); " +
              "await tools.job_output({job_id:result.jobId, wait:true" +
              (jobWait === 'explicit' ? ', timeout_ms:150000' : '') + "});"
            : (ptc === 'group' ? "await tools.bash({command:'printf first', description:'First fixture'}); " : '') +
            "try { " + (useSsh
              ? 'await tools.ssh_exec(' + JSON.stringify({
                alias:'loopback-test', command:'printf "%s" "$$" > worker.pid; sleep 25; printf wrong > late.txt'
              }) + '); '
              : "await tools.bash({command:'sleep 25; printf wrong', description:'Long fixture'" +
                (deadlines === 'explicit' ? ', timeoutMs: 41_000' : '') + "}); ") +
            "} catch (error) { inspect(error.message); } inspect('Program continued after tool interruption.');",
          description:'PTC interrupt fixture',
          ...(deadlines === 'explicit' ? {timeoutMs: 93_000} : {}),
        } : useSsh ? {
          alias:'loopback-test', command:'printf "%s" "$$" > worker.pid; sleep 25; printf wrong > late.txt'
        } : {command:steer ? 'sleep 70' : 'sleep 25; printf wrong', description:'Long harmless fixture command', ...(deadlines === 'explicit' ? {timeoutMs:41_000} : {})})}})
      if (batch) {
        emit('content_block_stop',{index:0})
        emit('content_block_start',{index:1,content_block:{type:'tool_use',id:'toolu_waiting_batch',name:'bash',input:{}}})
        emit('content_block_delta',{index:1,delta:{type:'input_json_delta',
          partial_json:JSON.stringify({command:'printf should-not-run > waiting.txt',description:'Waiting same batch'})}})
      }
    } else if (followup) {
      emit('content_block_start',{index:0,content_block:{type:'tool_use',id:'toolu_next_batch',name:'bash',input:{}}})
      emit('content_block_delta',{index:0,delta:{type:'input_json_delta',
        partial_json:JSON.stringify({command:'printf NEXT_BATCH_RAN',description:'Next batch in same turn'})}})
    } else {
      emit('content_block_start',{index:0,content_block:{type:'text',text:''}})
      emit('content_block_delta',{index:0,delta:{type:'text_delta',text:'Model continued in the same turn.'}})
    }
    emit('content_block_stop',{index:call&&batch?1:0})
    emit('message_delta',{delta:{stop_reason:call||followup?'tool_use':'end_turn'},usage:{output_tokens:10}})
    emit('message_stop',{})
    res.end()
  })
  try {
    await new Promise(r=>mock.listen(0,'127.0.0.1',r))
    env.DEEPSEEK_BASE_URL='http://127.0.0.1:'+mock.address().port
    for(const dir of [home,workspace,env.PNPM_HOME,env.XDG_CACHE_HOME]) await mkdir(dir,{recursive:true})
    if (useSsh) {
      const {Server} = createRequire(resolve(process.env.DSH_SSH_MODULE_ROOT, 'fixture.cjs'))('ssh2')
      const hostKey = generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs1',format:'pem'})
      sshServer = new Server({hostKeys:[hostKey]}, client => {
        sockets.add(client)
        client.once('close',()=>sockets.delete(client))
        client.on('authentication', ctx => ctx.method==='password' && ctx.username==='fixture' && ctx.password==='fixture' ? ctx.accept() : ctx.reject())
        client.on('session', accept => {
          const session = accept()
          session.on('signal', () => {}) // The server deliberately ignores SSH signal requests.
          session.on('exec',(accept, _reject, data)=>{
            const stream=accept()
            const child=spawn('/bin/sh',['-c',data.command],{cwd:workspace,env:{...env,SHELL:'/bin/sh'}})
            children.add(child)
            child.stdout.pipe(stream,{end:false})
            child.stderr.pipe(stream.stderr,{end:false})
            child.on('close',code=>{children.delete(child);stream.exit(code ?? 255);stream.end()})
          })
        })
      })
      await new Promise(resolve=>sshServer.listen(0,'127.0.0.1',resolve))
      await writeFile(join(home,'dsh-ssh.json'),JSON.stringify({version:1,hosts:[{
        alias:'loopback-test',host:'127.0.0.1',port:sshServer.address().port,user:'fixture',
        auth:{kind:'password',password:'fixture'},proxyJump:[],tags:[],createdAt:1,updatedAt:1
      }]}),{mode:0o600})
    }
    await writeFile(patch,`- id: workspace-controller
  config:
    documentsDirectory: ${JSON.stringify(documents)}
- id: session-telemetry-otel
  disabled: true
- id: session-log-deepseek
  config:
    enabled: false
- id: session-title-llm
  disabled: true
${ptc ? '- id: agent-preset-registry\n  config:\n    default: ptc\n' : ''}`)
    const install=spawn(binary, [...cliArgs, 'plugin','--profile','web','add',spec,'--store-dir',(process.env.DSH_TEST_STORE ?? join(fixture, 'store'))],{env,cwd:fixture,stdio:'inherit'})
    assert.equal((await exited(install)).code,0)
    if (useSsh) {
      // Exercise the pure-JS SSH transport; do not run optional native builds.
      const settings=join(home,'profiles','web','pnpm-workspace.yaml')
      const prior=await readFile(settings,'utf8').catch(()=>'')
      await writeFile(settings,prior+'\nallowBuilds:\n  ssh2: false\n  cpu-features: false\n')
      const add=spawn(binary, [...cliArgs, 'plugin','--profile','web','add','file:'+process.env.DSH_SSH_PACKAGE,'--store-dir',(process.env.DSH_TEST_STORE ?? join(fixture, 'store'))],{env,cwd:fixture,stdio:'inherit'})
      assert.equal((await exited(add)).code,0,'Install published @linxin666/dsh-ssh')
    }
    server=spawn(binary, [...cliArgs, 'web','--patch',patch,'--port','0','--no-open'],{env,cwd:workspace})
    serverExit=exited(server)
    const url=await boot(server,serverExit)
    browser=await webkit.launch(process.env.BROWSER_EXECUTABLE ? {executablePath:resolve(process.env.BROWSER_EXECUTABLE)} : {})
    const page=await browser.newPage({...(process.env.DSH_TEST_DESKTOP ? {viewport:{width:1280,height:800}} : devices['iPhone 13']), locale:'en-US'})
    page.setDefaultTimeout(12000)
    if (steer) {
      page.on('pageerror', error => console.log('Page error:', error.message))
      page.on('console', entry => { if (entry.type() === 'error') console.log('Web error:', entry.text()) })
    }
    await page.goto(url,{waitUntil:'domcontentloaded'})
    const start=page.getByRole('button',{name:'Continue',exact:true})
    const editor=page.locator('[data-composer-input][contenteditable="true"]:visible').first()
    await start.or(editor).first().waitFor()
    if(await start.isVisible()) await start.click()
    await editor.fill('Run the long fixture command.')
    await editor.press('Enter')
    const root=page.locator('[data-chat-call-id="toolu_interrupt_demo"]')
    const buttonSelector='[data-dsh-general-interrupt]'
    const interrupt=root.locator(buttonSelector)
    try {
      if (steer) {
        await interrupt.waitFor()
        const submit = async (value, mode) => {
          await editor.fill(value)
          const send = page.locator('[data-composer-card]').getByRole('button',{name:/^(Queue message|Steer message)$/})
          const preferred = await send.getAttribute('aria-label')
          if (preferred === (mode === 'steer' ? 'Steer message' : 'Queue message')) await send.click()
          else await editor.press('Control+Enter')
          await editor.filter({hasText:value}).waitFor({state:'hidden'})
        }
        const dock = page.locator('[data-queue-dock]')
        const panel = page.locator('[data-dsh-general-merged-queue] [data-queue-dock]')
        const queuedText = 'Ordinary next turn fixture'
        const typo = 'steer typooo fixture'
        const removed = 'steer removable fixture'
        const corrected = 'steer corrected fixture'
        await submit(queuedText, 'queue')
        await submit(typo, 'steer')
        await panel.getByRole('button',{name:'2 queued messages'}).waitFor()
        if (process.env.DSH_TEST_STEER_RELOAD) {
          await page.reload({waitUntil:'domcontentloaded'})
          await panel.getByRole('button',{name:'2 queued messages'}).waitFor()
        }
        await panel.getByRole('button',{name:'2 queued messages'}).click()
        assert.equal(await dock.count(),1)
        const steerRow = panel.locator('[data-dsh-general-steering-row]').filter({hasText:typo})
        await steerRow.getByRole('button',{name:'Edit queued message'}).waitFor()
        assert.equal(await steerRow.getByRole('button',{name:/^Steer( queued)? message$/}).count(),0)
        assert.equal(await page.locator('[data-pending-steering]:visible').count(),0)
        await steerRow.getByRole('button',{name:'Edit queued message'}).click()
        const edit = panel.getByRole('textbox',{name:'Edit queued message'})
        await edit.fill(corrected)
        await panel.getByRole('button',{name:'Save queued message'}).click()
        await panel.getByText(corrected,{exact:true}).waitFor()
        await submit(removed,'steer')
        const removedRow = panel.locator('[data-dsh-general-steering-row]').filter({hasText:removed})
        await removedRow.getByRole('button',{name:'Remove queued message'}).click()
        await removedRow.waitFor({state:'hidden'})
        assert.equal(received.length, 1, 'no model request while the tool is running')
        await interrupt.click()
        await page.getByRole('textbox').first().waitFor()
        for(let attempt=0;attempt<150&&!received.some(r=>r.includes(queuedText));attempt++) {
          await new Promise(resolve=>setTimeout(resolve,50))
        }
        const steerRequest=received.find(r=>r.includes(corrected))
        assert.ok(steerRequest, 'the edited steer reaches the model at the next step')
        assert.ok(!steerRequest.includes(queuedText), 'ordinary queued message waits for the next turn')
        assert.ok(received.some(r=>r.includes(queuedText)), 'ordinary queue entry reaches the model in its turn')
        assert.ok(received.every(r=>!r.includes(typo)&&!r.includes(removed)), 'original and withdrawn text never reach the model')
        return
      }
      if (ptc) {
        await root.locator("[data-program-call], [data-tool=run_code]").first().waitFor()
        const compact = (await root.locator('[data-program-call]').count()) > 0
        const parent = root.locator('[data-program-call] [data-disclosure-header], [data-tool="run_code"] [data-disclosure-header]').first()
        const targeted = parent.getByRole('button',{name:'Interrupt',exact:true})
        await (compact ? root.locator('[data-current-subcall]') : root.locator('[data-subcalls]')).first().waitFor()
        await targeted.waitFor()
        if (deadlines) {
          const outerLimit = deadlines === 'explicit' ? / \/ 1m 33s$/ : / \/ 2m$/
          const innerLimit = deadlines === 'explicit' ? / \/ 41s$/ : / \/ 1m$/
          await parent.locator(durationSelector).filter({hasText:outerLimit}).waitFor()
          const activeChild = compact ? root.locator('[data-current-subcall]') : root.locator('[data-subcalls]')
          await activeChild.locator(durationSelector).filter({hasText:innerLimit}).first().waitFor()
        }
        if (jobWait) {
          const activeChild = compact ? root.locator('[data-current-subcall]') : root.locator('[data-subcalls]')
          const limit = jobWait === 'explicit' ? / \/ 2m 30s$/ : / \/ 30s$/
          await activeChild.locator(durationSelector).filter({hasText:limit}).first().waitFor()
          assert.doesNotMatch(await parent.locator(durationSelector).textContent(),limit,'inner limit must not leak to parent')
        }
        assert.equal(await root.locator(buttonSelector).count(),1)
        if (compact) {
          await parent.locator('[aria-expanded="false"]').first().click()
          await root.locator('[data-subcalls]').first().waitFor()
        }
        assert.equal(await root.locator('[data-subcalls]').locator(buttonSelector).count(),0)
        assert.equal(await root.locator(buttonSelector).count(),1)
        const rowEdge = await root.evaluate(el => el.getBoundingClientRect().right)
        const box = await targeted.boundingBox()
        assert.ok(Math.abs(box.x + box.width - rowEdge) < 2,'right edges align')
        let remotePid
        if (useSsh) {
          for (let i=0;i<40&&!remotePid;i++) {
            remotePid=await readFile(join(workspace,'worker.pid'),'utf8').catch(()=>undefined)
            if(!remotePid) await new Promise(resolve=>setTimeout(resolve,100))
          }
          assert.match(remotePid,/^\d+$/,'the SSH command actually started')
        }
        await targeted.click()
        await page.getByText('Model continued in the same turn.',{exact:true}).last().waitFor({state:'attached',timeout:7000})
        const result = JSON.stringify(modelResult?.content)
        assert.ok(result.includes('Tool call interrupted by the user.'))
        assert.equal(modelResult?.is_error,true)
        assert.ok(!result.includes('Program continued after tool interruption.'))
        if (remotePid) {
          const stat=await readFile('/proc/'+remotePid+'/stat','utf8').catch(()=>null)
          assert.ok(!stat || /\) [ZX] /.test(stat),'the SSH command actually exited')
          await assert.rejects(readFile(join(workspace,'late.txt')),{code:'ENOENT'})
        }
        return
      }
      await interrupt.waitFor()
      if (deadlines) await root.locator(durationSelector).filter({hasText:deadlines === 'explicit' ? / \/ 41s$/ : / \/ 1m$/}).waitFor()
      let pid
      if(useSsh){
        for(let i=0;i<30&&!pid;i++){
          pid=await readFile(join(workspace,'worker.pid'),'utf8').catch(()=>undefined)
          if(!pid) await new Promise(r=>setTimeout(r,100))
        }
        assert.match(pid,/^\d+$/,'The remote shell started')
      }
      if(wholeStop){
        const nativeStop=page.locator('[data-composer-card]').getByRole('button',{name:/stop/i}).first()
        await nativeStop.tap()
        await nativeStop.waitFor({state:'hidden',timeout:7000})
        assert.equal(modelResult,undefined,'Whole-turn stop does not spend another model request')
      }else{
        if (process.env.DSH_TEST_DESKTOP) await interrupt.click()
        else await interrupt.tap()
        await page.getByText('Model continued in the same turn.',{exact:true}).last().waitFor({state:'attached',timeout:7000})
        assert.equal(modelResult?.is_error,true)
        assert.ok(JSON.stringify(modelResult?.content).includes('Tool call interrupted by the user.'))
        assert.ok(!JSON.stringify(modelResult?.content).includes('wrong'))
      }
      if (batch) {
        assert.equal(skippedResult?.is_error,true)
        assert.deepEqual(skippedResult?.content,[{type:'text',text:'Tool call interrupted by the user.'}])
        assert.ok(JSON.stringify(followupResult?.content).includes('NEXT_BATCH_RAN'))
        await assert.rejects(readFile(join(workspace,'waiting.txt')),{code:'ENOENT'})
      }
      if(useSsh) {
        const stat=await readFile('/proc/'+pid+'/stat','utf8').catch(()=>null)
        assert.ok(!stat || /\) [ZX] /.test(stat), 'The Linux SSH shell actually exited')
        await assert.rejects(readFile(join(workspace,'late.txt')),{code:'ENOENT'})
      }
    } catch(error) {
      if (steer) console.log('Dock counts:', await page.locator('[data-queue-dock]').count(),
        await page.locator('[data-dsh-general-merged-queue]').count(), page.url().split('?')[0])
      console.log('UI:',(await page.locator('body').innerText()).slice(-2000),'provider result',modelResult)
      throw error
    }
  } finally {
    await browser?.close()
    if(server?.exitCode==null) {
      server?.kill('SIGTERM')
      await Promise.race([serverExit?.catch(()=>{}),new Promise(r=>setTimeout(r,1500))])
      if(server?.exitCode==null) server?.kill('SIGKILL')
      server?.stdout.destroy()
      server?.stderr.destroy()
    }
    for(const child of children) child.kill()
    for(const client of sockets) client.end()
    if(sshServer) await new Promise(resolve=>sshServer.close(resolve))
    mock.closeAllConnections()
    await new Promise(r=>mock.close(r))
    await rm(fixture,{recursive:true,force:true})
  }
})
