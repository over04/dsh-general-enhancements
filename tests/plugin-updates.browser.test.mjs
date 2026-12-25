/** Compare and exercise the stock Installed/Discover surfaces against DSH Web, without model requests. */
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {spawn} from 'node:child_process'
import {createServer} from 'node:http'
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {devices, webkit} from 'playwright-core'
import {makeLocalRegistry, updateNames} from './fixtures/plugin-update-registry.mjs'

const binary = process.env.DSH_CLI ? process.execPath : process.env.DSH_BIN ?? 'dsh'
const cli = process.env.DSH_CLI ? [process.env.DSH_CLI] : []
const spec = process.env.DSH_PLUGIN_SPEC ?? 'file:' + fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')
function run(args, env, cwd) {
  const child = spawn(binary, [...cli, ...args], {cwd, env, stdio:['ignore','pipe','pipe']})
  let log = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { log = (log + data).slice(-65_536) })
  const exited = new Promise((done, fail) => { child.once('error', fail); child.once('exit', done) })
  const diagnostics = () => log.replace(/token=[A-Za-z0-9_-]+/g, 'token=[redacted]')
  return {child, exited, diagnostics, url: () => log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[A-Za-z0-9_-]+/)?.[0]}
}
async function urlOf(server) {
  for (let i = 0; i < 100; i++) {
    if (server.child.exitCode !== null) throw Error('DSH Web exited: ' + server.diagnostics())
    const url = server.url()
    if (url) return url
    await new Promise(resolve => setTimeout(resolve,100))
  }
  throw Error('DSH Web did not announce an address: ' + server.diagnostics())
}
async function openPlugins(page, url) {
  await page.goto(url,{waitUntil:'domcontentloaded'})
  const panel = page.getByRole('button',{name:'Plugins',exact:true}).or(page.getByText('Plugins',{exact:true})).filter({visible:true}).first()
  const onboarding = page.getByRole('button',{name:'Continue',exact:true})
  const menu = page.locator('[data-sidebar-opener]:visible').or(
    page.getByRole('button',{name:/^(open|expand) (?:left )?sidebar$/i}).filter({visible:true})).first()
  await onboarding.or(panel).or(menu).filter({visible:true}).first().waitFor({timeout:8500})
  const navigate = async timeout => {
    if (await onboarding.isVisible()) await onboarding.click()
    if (!await panel.isVisible() && await menu.isVisible()) await menu.click({timeout})
    await panel.click({timeout})
  }
  try { await navigate(3200) }
  catch (error) {
    if (!await onboarding.isVisible()) throw error
    await navigate(6500)
  }
  await page.getByRole('tab',{name:/^(Installed|My plugins)$/}).waitFor()
  await page.locator('[data-plugin-toolbar] button[aria-haspopup="menu"]:enabled').waitFor({state:'attached',timeout:8000})
}
async function afterRequest(get, before) {
  for (let i = 0; i < 66 && get() === before; i++) await new Promise(resolve => setTimeout(resolve,100))
  assert.ok(get() > before, 'the original Discover Refresh must request its current source again')
}

test('Installed update queue and original Discover Refresh on DSH Web', {timeout:110_000}, async () => {
  const reused = process.env.DSH_UPDATES_TEST_FIXTURE
  const fixture = reused ? resolve(reused) : await mkdtemp(join(tmpdir(),'dsh-updates-webkit-'))
  const home = join(fixture,'dsh')
  const patch = join(fixture,'updates.patch.yml')
  const workspace = join(fixture,'workspace')
  const documents = join(fixture,'documents')
  const stock = process.env.DSH_UPDATES_STOCK_ONLY === '1'
  const native = !stock && process.env.DSH_UPDATES_NATIVE === '1'
  const discoverOnly = process.env.DSH_UPDATES_DISCOVER_ONLY === '1'
  // The running Host locates pnpm's store from PNPM_HOME, not the add CLI flags.
  const store = native ? join(fixture,'pnpm','store') : process.env.DSH_TEST_STORE ?? join(fixture,'store')
  const env = { PATH:process.env.PATH, LANG:'C.UTF-8', HOME:fixture, DSH_HOME:home, PNPM_HOME:join(fixture,'pnpm'),
    XDG_CACHE_HOME:join(fixture,'cache'), TMPDIR:fixture, npm_config_ignore_scripts:'true',
    DEEPSEEK_API_KEY:'sk-offline-fixture-only', DEEPSEEK_BASE_URL:'http://127.0.0.1:1' }
  const modes = process.env.DSH_UPDATES_MODE ? [process.env.DSH_UPDATES_MODE] : ['desktop','mobile']
  const screenshotDir = process.env.DSH_UPDATES_SCREENSHOTS
  let served = 0, refreshed = 0, published = 1, server, browser, registry
  const index = createServer((req,res) => {
    if (req.url !== '/plugins.json') {
      if (registry) registry.serve(req,res)
      else res.writeHead(404).end()
      return
    }
    served++
    // Model an upstream cache that keeps the old document even when DSH
    // asks again. Only actual revalidation can reveal the new version.
    const revalidation = req.headers['cache-control'] === 'no-cache' && req.headers.pragma === 'no-cache'
    if (revalidation) refreshed++
    const shown = revalidation ? published : 1
    res.writeHead(200, {'content-type':'application/json','cache-control':'max-age=300'}).end(
      JSON.stringify({format:1,title:{en:'Fixture index '+shown},plugins:[
        {name:'dge-preview-focus', title:{en:'Focus Cards'}, description:{en:'Pin your next actions above the conversation.'},
          versions:[{version:'1.0.'+shown,publishTimestamp:1760000000,source:{type:'npm'}}]},
        {name:'dge-preview-theme', title:{en:'Workspace Themes'}, description:{en:'Choose a color scheme for each workspace.'},
          versions:[{version:'0.4.2',publishTimestamp:1760000000,source:{type:'npm'}}]},
      ]}))
  })
  await new Promise((done,fail) => {index.once('error',fail); index.listen(0,'127.0.0.1',done)})
  try {
    await mkdir(workspace,{recursive:true})
    await mkdir(documents,{recursive:true})
    if (screenshotDir) await mkdir(screenshotDir,{recursive:true})
    if (!stock && !process.env.DSH_UPDATES_SKIP_INSTALL) {
      const install = run(['plugin','--profile','web','add',spec,'--store-dir',
        store],env,fixture)
      assert.equal(await install.exited,0,install.diagnostics())
      if (process.env.DSH_UPDATES_SETUP_ONLY) return
    }
    const registryURL = 'http://127.0.0.1:' + index.address().port + '/'
    if (native) {
      registry = await makeLocalRegistry(fixture,registryURL)
      const install = run(['plugin','--profile','web','add',...updateNames.map(name => name+'@1.0.0'),
        '--registry',registryURL,'--store-dir',store],env,fixture)
      assert.equal(await install.exited,0,install.diagnostics())
      // Seed both synthetic bundles as enabled so the failing version
      // reaches the Host activation step. This profile exists only for tests.
      const manifest = join(home,'profiles/web/package.json')
      const profile = JSON.parse(await readFile(manifest,'utf8'))
      profile.dsh.profile.bundles = [...new Set([...profile.dsh.profile.bundles,...updateNames])]
      await writeFile(manifest,JSON.stringify(profile))
      registry.publish()
    }
    await writeFile(patch, [
      '- insert:',
      '    - id: plugin-market',
      "      name: '@deepseek-ai/dsh-plugin-market'",
      '      config:',
      '        indexes: [http://127.0.0.1:' + index.address().port + '/plugins.json]',
      '    - id: ui-plugin-market',
      "      name: '@deepseek-ai/dsh-client-ui-plugin-market'",
      ...(native ? ['- id: plugin-manager','  config:','    registry: '+JSON.stringify(registryURL),
        '    fallbackRegistries: []'] : []),
      '- id: workspace-controller',
      '  config:',
      '    documentsDirectory: ' + JSON.stringify(documents),
      '- id: session-log-deepseek',
      '  config:',
      '    enabled: false',
      '',
    ].join('\n'))
    server = run(['web','--patch',patch,'--host','127.0.0.1','--port','0','--no-open'],env,workspace)
    const url = await urlOf(server)
    const route = new URL('/api/dsh-general-enhancements/plugin-updates',url)
    const tab = 'ab'.repeat(16)
    const headers = {origin:route.origin,'sec-fetch-site':'same-origin','content-type':'application/json'}
    if (!stock) {
      const unauth = await fetch(route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'status',tab})})
      assert.ok([401,403].includes(unauth.status),'bulk endpoint must require DSH owner authentication')
    }
    browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? {executablePath:resolve(process.env.BROWSER_EXECUTABLE)} : {})
    for (const mode of modes) {
      const options = mode === 'mobile' ? devices['iPhone 13'] : {viewport:{width:1280,height:820}}
      const page = await browser.newPage({...options,locale:'en-US'})
      page.setDefaultTimeout(6500)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      try {
        const shot = async name => {
          if (screenshotDir) await page.screenshot({path:join(screenshotDir,mode+'-'+name+'.jpg'),type:'jpeg',quality:76,scale:'css',animations:'disabled'})
        }
        await openPlugins(page,url)
        const welcome=page.getByRole('button',{name:'Continue',exact:true})
        if (await welcome.waitFor({timeout:1000}).then(()=>true,()=>false)) await welcome.click()
        const installedBar = page.locator('[data-plugin-toolbar]:not([hidden])')
        const batch = installedBar.getByRole('button',{name:'Updates',exact:true})
        if (!stock) {
          await batch.waitFor()
          assert.equal(await batch.evaluate(node => node.closest('[data-dsh-general-installed-updates]') !== null),true)
          const owner = await page.request.post(route.href,{headers,data:{action:'status',tab}})
          assert.equal(owner.status(),200,await owner.text())
          // Desktop's bridge forwards the owner's JSON without browser origin headers.
          const forwarded = await page.request.post(route.href,{data:{action:'status',tab}})
          assert.equal(forwarded.status(),200,await forwarded.text())
          const crossSite = await page.request.post(route.href,{data:{action:'preview',tab},
            headers:{...headers,origin:'https://example.invalid','sec-fetch-site':'cross-site'}})
          assert.equal(crossSite.status(),403)
        }
        await shot('installed')
        assert.equal(await page.getByRole('tab',{name:'Updates',exact:true}).count(),0,'no extra tab')
        published = 1
        await page.getByRole('tab',{name:'Discover',exact:true}).click()
        const toolbar = page.locator('[data-discover-toolbar]')
        await toolbar.waitFor()
        assert.equal(await page.getByRole('button',{name:'Updates',exact:true}).count(),0,
          'Discover has no bulk-update action')
        const stockRefresh = toolbar.locator('button').filter({
          has:page.locator('[data-icon="dsw-icon-refresh-outline-regular"]'),
        })
        await stockRefresh.waitFor()
        if (mode !== modes[0] && !stock) {
          const current = served
          await stockRefresh.click()
          await afterRequest(() => served,current)
        }
        await toolbar.getByText('Fixture index 1',{exact:true}).waitFor()
        for (let attempt = 0; attempt < 2; attempt++) {
          const before = served, beforeFresh = refreshed
          published++
          await stockRefresh.click()
          await afterRequest(() => served,before)
          const shown = stock ? 1 : published
          await toolbar.getByText('Fixture index '+shown,{exact:true}).waitFor()
          await page.getByText('1.0.'+shown+' ·',{exact:false}).waitFor()
          assert.equal(refreshed,beforeFresh+Number(!stock),'only the enhanced refresh revalidates the upstream cache')
        }
        await shot('discover')
        if (stock || discoverOnly) continue
        await page.getByRole('tab',{name:/^(Installed|My plugins)$/}).click()
        await batch.click()
        const dialog = page.getByRole('dialog').filter({has:page.locator('[data-dsh-general-bulk-dialog]')})
        await dialog.waitFor()
        if (native) {
          const start = count => page.getByRole('button',{name:count?'Update selected ('+count+')':'Update selected',exact:true})
          const choose = name => dialog.locator('[data-update-name="'+name+'"]').getByRole('checkbox')
          const selection = () => [choose(updateNames[0]),choose(updateNames[1])]
          await start(2).waitFor({timeout:9500})
          await shot('confirm')
          assert.equal(await dialog.getByRole('tab').count(),0)
          await choose(updateNames[1]).uncheck()
          await dialog.getByRole('button',{name:'Force refresh',exact:true}).click()
          await start(1).waitFor({timeout:16000})
          assert.equal(await choose(updateNames[1]).isChecked(),false)
          await choose(updateNames[1]).check()
          assert.equal([...registry.downloads].some(v => v.endsWith('@1.1.0')),false,'opening never starts a plugin update')
          const clear = page.getByRole('checkbox',{name:'Select all',exact:true})
          const all = clear
          await clear.click()
          await start(0).waitFor()
          assert.equal(await start(0).isDisabled(),true)
          for (const box of selection()) assert.equal(await box.isChecked(),false)
          await all.click()
          await start(2).waitFor()
          for (const box of selection()) assert.equal(await box.isChecked(),true)
          await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first().click()
          assert.equal([...registry.downloads].some(v => v.endsWith('@1.1.0')),false,'cancel writes nothing')
          if (mode === modes.at(-1)) {
            const cancel = page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first()
            // Simulate a same-origin reverse proxy prefix, and its SPA
            // fallback HTML instead of JSON; no production user is involved.
            await page.evaluate(() => {
              const base = document.querySelector('base') ?? document.createElement('base')
              base.dataset.stockUpdateBase = base.getAttribute('href') ?? ''
              base.setAttribute('href','/fixture-dsh/')
              if (!base.isConnected) document.head.prepend(base)
            })
            let proxyMode = 'html', prefixed = 0
            const proxy = async intercept => {
              prefixed++
              if (proxyMode === 'html') return intercept.fulfill({status:200,contentType:'text/html',body:'<p>fixture proxy fallback</p>'})
              const response = await intercept.fetch({url:route.href,maxRedirects:0})
              if (proxyMode !== 'old-host') return intercept.fulfill({response})
              const body = await response.json()
              delete body.protocol
              return intercept.fulfill({response,json:body})
            }
            const prefix = '**/fixture-dsh'+route.pathname
            await page.route(prefix,proxy)
            await batch.click()
            await dialog.getByText('Update service unavailable. Reload the page.',{exact:true}).waitFor()
            assert.equal(await page.getByRole('button',{name:/^Update selected/}).count(),0)
            assert.ok(prefixed > 0)
            assert.equal([...registry.downloads].some(v => v.endsWith('@1.1.0')),false)
            const retry = page.getByRole('button',{name:'Retry',exact:true})
            proxyMode = 'old-host'
            await retry.click()
            await dialog.getByText('Update components do not match. Reload DSH.',
              {exact:true}).waitFor()
            assert.equal(await page.getByRole('button',{name:/^Update selected/}).count(),0)
            assert.equal([...registry.downloads].some(v => v.endsWith('@1.1.0')),false,'a mismatched host never starts an update')
            proxyMode = 'live'
            await retry.click()
            await start(2).waitFor({timeout:9500})
            await cancel.click()
            await page.unroute(prefix,proxy)
            await page.evaluate(() => {
              const base = document.querySelector('base[data-stock-update-base]')
              if (base.dataset.stockUpdateBase) base.setAttribute('href',base.dataset.stockUpdateBase)
              else base.remove()
            })
            // Keep a partial, unconfirmed selection after reload. Only the
            // chosen package may appear in the running and final receipts.
            await batch.click()
            await start(2).waitFor({timeout:9500})
            await choose(updateNames[1]).uncheck()
            await start(1).waitFor()
            await page.reload({waitUntil:'domcontentloaded'})
            await start(1).waitFor({timeout:9500})
            assert.equal(await choose(updateNames[0]).isChecked(),true)
            assert.equal(await choose(updateNames[1]).isChecked(),false)
            const hold = registry.pause(updateNames[0],'1.1.0')
            try {
              await start(1).click()
              let timer
              try {
                await Promise.race([hold.reached,new Promise((_,reject) => {
                  timer = setTimeout(() => reject(Error('native target did not reach the fixture registry')),15500)
                })])
              } finally {clearTimeout(timer)}
              assert.equal(await dialog.getByRole('button',{name:'Run in background'}).count(),0)
              await page.keyboard.press('Escape')
              await dialog.waitFor({state:'hidden'})
              await installedBar.locator('[data-dsh-general-update-all]').click()
              await dialog.locator('[data-update-status="installing"]').waitFor()
              await page.reload({waitUntil:'domcontentloaded'})
              await dialog.locator('[data-update-name="dge-fixture-good"][data-update-status="installing"]').waitFor({timeout:9500})
              const progress = dialog.getByRole('progressbar')
              assert.equal(await progress.getAttribute('aria-valuenow'),'0','an active download is not complete')
              assert.equal(await progress.getAttribute('aria-valuemax'),'1')
              assert.match(await progress.getAttribute('aria-label'),/Installing.*dge-fixture-good/)
              const motion = () => progress.locator('.dge-updates-activity').evaluate(node =>
                getComputedStyle(node,'::after').animationName)
              assert.equal(await motion(),'dge-updates-sweep')
              await page.emulateMedia({reducedMotion:'reduce'})
              assert.equal(await motion(),'none')
              await page.emulateMedia({reducedMotion:'no-preference'})
              assert.equal(await dialog.locator('[data-update-name="dge-fixture-rollback"]').count(),0)
              assert.equal(await start(1).count(),0,'reopened dialog must not ask for a second start')
              await shot('refresh-during-update')
              if (screenshotDir) await page.getByRole('dialog',{name:'Plugin updates',exact:true})
                .screenshot({path:join(screenshotDir,mode+'-retained-dialog.jpg'),type:'jpeg',quality:76,scale:'css',animations:'disabled'})
            } finally {hold.release()}
            const updated = dialog.locator('[data-update-name="dge-fixture-good"][data-update-status="applied"]')
            await updated.waitFor({timeout:18_000})
            await page.reload({waitUntil:'domcontentloaded'})
            await page.getByRole('dialog',{name:'Update results',exact:true}).waitFor({timeout:9500})
            await updated.waitFor()
            assert.equal(registry.counts.get(updateNames[0]+'@1.1.0'),1,'reconnecting must not apply the same update twice')
            assert.equal(registry.counts.get(updateNames[1]+'@1.1.0'),undefined,'unchecked package was not fetched')
            const profile = join(home,'profiles/web/node_modules')
            const installed = async name => JSON.parse(await readFile(join(profile,name,'package.json'),'utf8')).version
            assert.equal(await installed(updateNames[0]),'1.1.0')
            assert.equal(await installed(updateNames[1]),'1.0.0')
            await page.getByRole('button',{name:'Done',exact:true}).click()
            await batch.click()
            await start(1).waitFor({timeout:9500})
            assert.equal(await choose(updateNames[1]).isChecked(),true)
            await start(1).click()
            await dialog.locator('[data-update-name="dge-fixture-rollback"][data-update-status="restored"]').waitFor({timeout:18_000})
            assert.equal(registry.counts.get(updateNames[1]+'@1.1.0'),1)
            assert.equal(await installed(updateNames[1]),'1.0.0')
            await shot('result')
          }
        } else {
          await dialog.getByText('No updates available',{exact:true}).waitFor()
          const before=served
          await dialog.getByRole('button',{name:'Force refresh'}).click()
          await dialog.getByText('No updates available',{exact:true}).waitFor()
          assert.equal(served,before,'no Git targets should read no indexes')
          assert.equal(await dialog.getByRole('button',{name:/^Update \(/}).count(),0)
          await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first().click()
        }
      } catch (error) {
        throw Error(mode + ': ' + error.message + '\nUI errors: ' + errors.join('\n') + '\nVisible controls: ' + JSON.stringify(
            await page.locator('button:visible').evaluateAll(buttons => buttons.map(btn =>
              [btn.textContent?.trim(),btn.getAttribute('aria-label'),btn.getAttribute('title')]))
          ) + '\n' +
          (await page.locator('body').innerText().catch(() => '')).slice(0,2200) + '\nHost: ' + server.diagnostics())
      } finally { await page.close() }
    }
  } finally {
    if (browser) await browser.close()
    if (server) {
      server.child.kill('SIGTERM')
      await server.exited
    }
    await new Promise(done => index.close(done))
    if (!reused) await rm(fixture,{recursive:true,force:true})
  }
})
