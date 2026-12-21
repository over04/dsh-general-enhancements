/** Exercise the actual DSH Plugins page and Host refresh RPC without sending any chat. */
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
async function openUpdates(page, url) {
  await page.goto(url, {waitUntil:'domcontentloaded'})
  const pluginPanel = page.getByRole('button', {name:'Plugins', exact:true}).or(page.getByText('Plugins',{exact:true})).first()
  const onboarding = page.getByRole('button',{name:'Continue',exact:true})
  const menu = page.getByRole('button',{name:/sidebar|workspaces/i}).filter({visible:true}).first()
  await onboarding.or(pluginPanel).or(menu).filter({visible:true}).first().waitFor({timeout:7000})
  if (await onboarding.isVisible()) await onboarding.click()
  if (!await pluginPanel.isVisible() && await menu.isVisible()) await menu.click()
  // On startup the native preview notice can mount just after the sidebar.
  try { await pluginPanel.click({timeout:2800}) }
  catch (error) {
    if (!await onboarding.isVisible()) throw error
    await onboarding.click()
    if (!await pluginPanel.isVisible() && await menu.isVisible()) await menu.click()
    await pluginPanel.click()
  }
  const updates = page.getByRole('tab',{name:'Updates', exact:true}).or(page.getByText('Updates',{exact:true})).first()
  await updates.click()
  return page.locator('[data-dsh-general-plugin-updates]')
}

test('installed DSH Web updates tab uses the Host index refresh on desktop and mobile', {timeout:110_000}, async () => {
  const reused = process.env.DSH_UPDATES_TEST_FIXTURE
  const fixture = reused ? resolve(reused) : await mkdtemp(join(tmpdir(),'dsh-updates-webkit-'))
  const home = join(fixture,'dsh')
  const patch = join(fixture,'updates.patch.yml')
  const workspace = join(fixture,'workspace')
  const documents = join(fixture,'documents')
  const native = process.env.DSH_UPDATES_NATIVE === '1'
  // The running Host locates pnpm's store from PNPM_HOME, not the add CLI flags.
  const store = native ? join(fixture,'pnpm','store') : process.env.DSH_TEST_STORE ?? join(fixture,'store')
  const env = { PATH:process.env.PATH, LANG:'C.UTF-8', HOME:fixture, DSH_HOME:home, PNPM_HOME:join(fixture,'pnpm'),
    XDG_CACHE_HOME:join(fixture,'cache'), TMPDIR:fixture, npm_config_ignore_scripts:'true',
    DEEPSEEK_API_KEY:'sk-offline-fixture-only', DEEPSEEK_BASE_URL:'http://127.0.0.1:1' }
  const modes = process.env.DSH_UPDATES_MODE ? [process.env.DSH_UPDATES_MODE] : ['desktop','mobile']
  const screenshotDir = process.env.DSH_UPDATES_SCREENSHOTS
  let served = 0, server, browser, registry
  const index = createServer((req,res) => {
    if (req.url !== '/plugins.json') {
      if (registry) registry.serve(req,res)
      else res.writeHead(404).end()
      return
    }
    served++
    res.writeHead(200, {'content-type':'application/json','cache-control':'no-store'}).end(
      JSON.stringify({format:1,title:{en:'Fixture custom index '+served},plugins:[]}))
  })
  await new Promise((done,fail) => {index.once('error',fail); index.listen(0,'127.0.0.1',done)})
  try {
    await mkdir(workspace,{recursive:true})
    await mkdir(documents,{recursive:true})
    if (screenshotDir) await mkdir(screenshotDir,{recursive:true})
    if (!process.env.DSH_UPDATES_SKIP_INSTALL) {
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
    browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? {executablePath:resolve(process.env.BROWSER_EXECUTABLE)} : {})
    for (const mode of modes) {
      const options = mode === 'mobile' ? devices['iPhone 13'] : {viewport:{width:1280,height:820}}
      const page = await browser.newPage({...options,locale:'en-US',defaultTimeout:6500})
        page.setDefaultTimeout(6500)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      try {
        const initial = await openUpdates(page,url)
        await initial.waitFor()
        for (let attempt = 0; attempt < 2; attempt++) {
          const before = served
          await initial.getByRole('button',{name:'Force refresh',exact:true}).click()
          await initial.getByRole('button',{name:'Force refresh',exact:true}).waitFor()
          assert.ok(served > before,'each button click must fetch the installed custom index again')
          assert.equal(await initial.getByText('Read failed',{exact:true}).count(),0,
            'the official index response is valid; ' + server.diagnostics())
        }
        if (native) {
          const update = initial.getByRole('button',{name:'Update all (2)',exact:true})
          await update.waitFor({timeout:9000})
          assert.equal(await update.isEnabled(),true)
          await update.click()
          const confirm = page.getByRole('button',{name:'Confirm updates',exact:true})
          await confirm.waitFor()
          if (screenshotDir) await page.screenshot({path:join(screenshotDir,mode+'-confirm.png'),animations:'disabled'})
          assert.equal([...registry.downloads].some(v => v.endsWith('@1.1.0')),false,'confirmation must precede any update')
          await page.getByRole('button',{name:'Cancel',exact:true}).click()
          assert.equal([...registry.downloads].some(v => v.endsWith('@1.1.0')),false,'cancel writes nothing')
          if (mode === modes.at(-1)) {
            await update.click()
            await confirm.click()
            await initial.locator('[data-update-name="dge-fixture-good"][data-update-status="applied"]').waitFor({timeout:14_000})
            await initial.locator('[data-update-name="dge-fixture-rollback"][data-update-status="restored"]').waitFor({timeout:14_000})
            for (const name of updateNames) assert.ok(registry.downloads.has(name+'@1.1.0'), 'host installed exact advertised target')
            const profile = join(home,'profiles/web/node_modules')
            const installed = async name => JSON.parse(await readFile(join(profile,name,'package.json'),'utf8')).version
            assert.equal(await installed(updateNames[0]),'1.1.0')
            assert.equal(await installed(updateNames[1]),'1.0.0')
            if (screenshotDir) await page.screenshot({path:join(screenshotDir,mode+'-result.png'),animations:'disabled'})
          }
        } else assert.equal(await initial.getByRole('button',{name:'Update all (0)',exact:true}).isDisabled(),true)
        assert.equal(await initial.evaluate(node => node.scrollWidth <= node.clientWidth + 2),true,'no horizontal overflow')
        if (screenshotDir) await page.screenshot({path:join(screenshotDir,mode+'-updates.png'),animations:'disabled'})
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
