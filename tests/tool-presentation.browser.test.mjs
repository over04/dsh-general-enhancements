import assert from 'node:assert/strict'
import {test} from 'node:test'
import {spawn} from 'node:child_process'
import {createServer} from 'node:http'
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {devices,webkit} from 'playwright-core'

const binary = process.env.DSH_CLI ? process.execPath : process.env.DSH_BIN ?? 'dsh'
const cliArgs = process.env.DSH_CLI ? [process.env.DSH_CLI] : []
const spec=process.env.DSH_PLUGIN_SPEC ?? 'file:'+resolve(new URL('..',import.meta.url).pathname)
const sel={
  preview:'[data-dsh-general-tool-preview]',
  duration:'[data-dsh-general-tool-duration]',
  grouping:'[data-dsh-general-tool-group]',
}
const calls=[
  ...['a','b','c'].map(x=>({id:'toolu_ui_'+x,name:'read',args:{file_path:'input-'+x+'.txt'}})),
  {id:'toolu_ui_bash',name:'bash',args:{description:'Presentation command',command:"sleep 5; printf '%s\\n' preview-oldest preview-b preview-c preview-d"}},
  {id:'toolu_ui_error',name:'bash',args:{description:'Deliberately failing fixture',command:"printf '%s\\n' fixture-error-first fixture-error-second >&2; exit 7"}},
]
const exited=child=>new Promise((resolve,reject)=>{
  child.once('error',reject)
  child.once('exit',resolve)
})

test('Tool summaries, previews and elapsed time coexist in DSH Web',{timeout:150_000}, async()=>{
  const fixture=await mkdtemp(join(tmpdir(),'dsh-tool-presentation-'))
  const home=join(fixture,'dsh'), docs=join(fixture,'Documents')
  const work=join(docs,'deepseek-harness','default-workspace')
  const patch=join(fixture,'web.patch.yml')
  const env={...process.env,HOME:fixture,DSH_HOME:home,PNPM_HOME:join(fixture,'pnpm'),
    XDG_CACHE_HOME:join(fixture,'cache'),DEEPSEEK_API_KEY:'sk-local-browser-fixture'}
  const model=createServer(async(req,res)=>{
    if (!req.url?.endsWith('/messages')) {res.writeHead(404).end();return}
    let raw=''
    for await(const chunk of req) raw+=chunk
    const body=JSON.parse(raw)
    const first=body.tools?.some(x=>x.name==='read')&&!body.messages?.some(m=>
      Array.isArray(m.content)&&m.content.some(x=>x.type==='tool_result'))
    const frame=(type,fields)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...fields})+'\n\n')
    res.writeHead(200,{'content-type':'text/event-stream'})
    frame('message_start',{message:{id:'fixture',type:'message',role:'assistant',model:body.model,content:[],usage:{input_tokens:20,output_tokens:0}}})
    if(first) {
      calls.forEach(({id,name,args},index)=>{
        frame('content_block_start',{index,content_block:{id,name,type:'tool_use',input:{}}})
        frame('content_block_delta',{index,delta:{type:'input_json_delta',partial_json:JSON.stringify(args)}})
        frame('content_block_stop',{index})
      })
    } else {
      frame('content_block_start',{index:0,content_block:{type:'text',text:''}})
      frame('content_block_delta',{index:0,delta:{type:'text_delta',text:'Presentation fixture finished.'}})
      frame('content_block_stop',{index:0})
    }
    frame('message_delta',{delta:{stop_reason:first?'tool_use':'end_turn'},usage:{output_tokens:25}})
    frame('message_stop',{})
    res.end()
  })
  let server,browser
  try {
    await new Promise(r=>model.listen(0,'127.0.0.1',r))
    env.DEEPSEEK_BASE_URL='http://127.0.0.1:'+model.address().port
    for(const dir of [work,home,env.PNPM_HOME,env.XDG_CACHE_HOME]) await mkdir(dir,{recursive:true})
    for(const x of ['a','b','c']) await writeFile(join(work,'input-'+x+'.txt'),'document '+x+'\n')
    await writeFile(patch,`- id: workspace-controller
  config:
    documentsDirectory: ${JSON.stringify(docs)}
- id: session-telemetry-otel
  disabled: true
- id: session-log-deepseek
  config:
    enabled: false
- id: session-title-llm
  disabled: true
`)
    const install=spawn(binary, [...cliArgs, 'plugin','--profile','web','add',spec,'--store-dir',(process.env.DSH_TEST_STORE ?? join(fixture, 'store'))],{cwd:fixture,env,stdio:'inherit'})
    assert.equal(await exited(install),0)
    server=spawn(binary, [...cliArgs, 'web','--patch',patch,'--port','0','--no-open'],{cwd:work,env})
    const url=await new Promise((resolveUrl,reject)=>{
      let text=''
      const timeout=setTimeout(()=>reject(new Error('DSH Web exited or failed to start')),30_000)
      for(const stream of [server.stdout,server.stderr]) stream.on('data',chunk=>{
        text=(text+chunk).slice(-32_768)
        const match=text.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[A-Za-z0-9_-]+/)
        if(match) {clearTimeout(timeout);resolveUrl(match[0])}
      })
      server.once('exit',code=>{clearTimeout(timeout);reject(new Error('DSH exited: '+code+' '+text))})
    })
    browser=await webkit.launch(process.env.BROWSER_EXECUTABLE?{executablePath:resolve(process.env.BROWSER_EXECUTABLE)}:{})
    for(const layout of (process.env.DSH_PRESENTATION_DESKTOP ? ['desktop'] : ['mobile','desktop'])) {
      const page=await browser.newPage({...(layout==='mobile'?devices['iPhone 13']:{viewport:{width:1280,height:800}}), locale:'en-US'})
      page.on('pageerror',error=>console.log(layout,'page:',error.message))
      page.on('response',response=>{if(response.url().includes('client.tool'))console.log(layout,'chunk:',response.status(),response.url())})
      page.setDefaultTimeout(14_000)
      await page.goto(url,{waitUntil:'domcontentloaded'})
      const start=page.getByRole('button',{name:'Continue',exact:true})
      const editor=page.locator('[data-composer-input][contenteditable="true"]:visible').first()
      await start.or(editor).first().waitFor()
      if(await start.isVisible()) await start.click()
      await editor.fill('Read the three bundled fixtures, then run the presentation commands.')
      await editor.press('Enter')
      const row=id=>page.locator('[data-chat-call-id="toolu_ui_'+id+'"]')
      try {
        const bash=row('bash')
        const duration=bash.locator(sel.duration)
        const preview=bash.locator(sel.preview)
        await bash.locator('[data-state=running]').first().waitFor()
        await duration.waitFor({state:'visible'})
        const live=await duration.textContent()
        await page.waitForFunction(({s,live})=>document.querySelector('[data-chat-call-id="toolu_ui_bash"] '+s)?.textContent!==live,{s:sel.duration,live})
        // Placement can move to the composer when the transcript clips the card.
        const interrupt = page.locator('[data-dsh-general-interrupt]:visible')
        await interrupt.waitFor()
        assert.equal(await interrupt.count(),1)
        const tokens = bash.locator('[data-dsh-general-output-tokens="tool"]')
        await tokens.filter({hasText:/^≈[1-9]/}).waitFor({state:'visible'})
        await page.getByText('Presentation fixture finished.',{exact:true}).waitFor({state:'visible'})
        await page.waitForFunction(()=>!!document.querySelector('button[data-turn-process]'))
        const processDisclosure=page.locator('button[data-turn-process]').last()
        if(await processDisclosure.count()) {
          await processDisclosure.waitFor({state:'visible'})
          if(await processDisclosure.getAttribute('aria-expanded')==='false') await processDisclosure.click()
        }
        const stepDisclosure=page.locator('[data-step-process] button[data-process-activity]:visible').first()
        if(await stepDisclosure.count() && await stepDisclosure.getAttribute('aria-expanded')==='false') await stepDisclosure.click()
        await bash.locator('[data-dsh-general-tool-duration="settled"]').waitFor()
        const settled=await duration.textContent()
        assert.ok(settled?.trim())
        await new Promise(resolve=>setTimeout(resolve,350))
        assert.equal(await duration.textContent(),settled,'settled elapsed is frozen')
        await preview.waitFor({state:'visible'})
        assert.match(await preview.textContent(),/preview-d/)
        assert.doesNotMatch(await preview.textContent(),/preview-oldest/)
        const disclosure=bash.locator('[data-expandable][aria-expanded="false"]').first()
        await disclosure.click()
        await preview.waitFor({state:'hidden'})
        const group=page.locator(sel.grouping).first()
        await group.waitFor({state:'visible'})
        assert.equal(await row('a').isVisible(),false)
        await group.click()
        await row('a').waitFor({state:'visible'})
        await row('b').waitFor({state:'visible'})
        assert.equal(await row('error').isVisible(),true)
        console.log(layout,'tool presentation passed')
      } catch(error) {
        console.log(layout,'UI:',(await page.locator('body').innerText()).slice(-4500))
        throw error
      } finally {await page.close()}
    }
  } finally {
    await browser?.close()
    if(server?.exitCode==null){server?.kill('SIGTERM');await new Promise(r=>setTimeout(r,500));if(server?.exitCode==null)server?.kill('SIGKILL');server?.stdout.destroy();server?.stderr.destroy()}
    model.closeAllConnections()
    await new Promise(r=>model.close(r))
    await rm(fixture,{recursive:true,force:true})
  }
})
