/** Test the installed page refresh control against DSH Web in desktop and mobile WebKit. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { devices, webkit } from 'playwright-core'

const binary = process.env.DSH_CLI ? process.execPath : process.env.DSH_BIN ?? 'dsh'
const cliArgs = process.env.DSH_CLI ? [process.env.DSH_CLI] : []
const spec = process.env.DSH_PLUGIN_SPEC ?? 'file:' + resolve(new URL('..', import.meta.url).pathname)
test('installed page refresh control on DSH Web', { timeout: 120_000 }, async () => {
const fixture = await mkdtemp(join(tmpdir(), 'dsh-general-refresh-'))
const home = join(fixture, 'dsh')
const documents = join(fixture, 'Documents')
const workspace = join(documents, 'deepseek-harness', 'default-workspace')
const patch = join(fixture, 'web.patch.yml')
const env = { ...process.env, HOME: fixture, DSH_HOME: home, PNPM_HOME: join(fixture, 'pnpm'),
  XDG_CACHE_HOME: join(fixture, 'cache'), DEEPSEEK_API_KEY: 'sk-local-browser-fixture', DEEPSEEK_BASE_URL: 'http://127.0.0.1:1' }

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

let browser, server, serverExit
try {
  for (const dir of [home, workspace, env.PNPM_HOME, env.XDG_CACHE_HOME]) await mkdir(dir, { recursive: true })
  await writeFile(join(workspace, 'example.txt'), 'Mobile DSH test file\n')
  await mkdir(join(workspace, 'folder'))
  await writeFile(patch, `- id: workspace-controller
  config:
    documentsDirectory: ${JSON.stringify(documents)}
- id: session-telemetry-otel
  disabled: true
- id: session-log-deepseek
  config:
    enabled: false
`)
  const install = spawn(binary, [...cliArgs, 'plugin', '--profile', 'web', 'add', spec, '--store-dir', (process.env.DSH_TEST_STORE ?? join(fixture, 'store'))], { env, cwd: fixture, stdio: 'inherit' })
  assert.equal((await exited(install)).code, 0, 'Git install')
  server = spawn(binary, [...cliArgs, 'web', '--patch', patch, '--port', '0', '--no-open'], { env, cwd: workspace })
  serverExit = exited(server)
  const url = await boot(server, serverExit)
  browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? { executablePath: resolve(process.env.BROWSER_EXECUTABLE) } : {})
  for (const mode of ['desktop', 'mobile']) {
    const mobile = mode === 'mobile'
    const page = await browser.newPage(mobile ? { ...devices['iPhone 13'], locale: 'en-US' }
      : { viewport: { width: 1280, height: 820 }, locale: 'en-US' })
    page.setDefaultTimeout(12_000)
    const click = control => mobile ? control.tap() : control.click()
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const onboarding = page.getByRole('button', { name: 'Continue', exact: true })
    const editor = page.locator('[data-composer-input][contenteditable="true"]:visible').first()
    await onboarding.or(editor).first().waitFor()
    if (await onboarding.isVisible()) await click(onboarding)
    await editor.waitFor()
    const reload = page.getByRole('button', { name: 'Refresh page', exact: true })
    const marker = page.locator('[data-dsh-general-page-refresh]')
    const toggle = page.locator('[data-sidebar-toggle]:not([inert] *):visible')
    const opener = page.locator('[data-sidebar-opener]:not([inert] *):visible')
    async function setSidebar(open) {
      await opener.or(toggle).first().waitFor()
      const expanded = await toggle.count() > 0 && await toggle.first().evaluate(node => !node.closest('[data-sidebar-collapsed]'))
      if (expanded !== open) await click((open ? opener.or(toggle) : toggle).first())
      if (open) await locate()
      else {
        await marker.waitFor({ state: 'detached' })
        assert.equal(await reload.count(), 0, 'No refresh icon in the main header or collapsed rail')
      }
    }
    async function locate() {
      await reload.waitFor()
      assert.equal(await page.locator('[data-dsh-general-page-refresh]').count(), 1, 'Exactly one refresh control')
      const adjacent = await reload.evaluate(node => node.nextElementSibling?.matches('[data-sidebar-toggle]') &&
        !node.closest('[data-sidebar-collapsed], [data-shell-leading], [data-conversation-header-leading]'))
      assert.ok(adjacent, 'Refresh stays directly beside the collapse button inside the expanded sidebar')
    }
    async function refreshAndStay() {
      const before = page.url()
      const request = page.waitForRequest(request => request.isNavigationRequest() && request.frame() === page.mainFrame())
      const committed = page.waitForEvent('framenavigated', frame => frame === page.mainFrame())
      await click(reload)
      assert.equal((await request).url().split('#')[0], before.split('#')[0], 'Only current page navigates')
      await committed
      await page.waitForLoadState('domcontentloaded')
      await editor.waitFor()
    }
    await setSidebar(false)
    await setSidebar(true)
    await refreshAndStay() // fresh home before opening a conversation
    await setSidebar(false)
    await editor.fill('Refresh fixture starts a conversation')
    await editor.press('Enter')
    await page.locator('[data-conversation-scroll]').getByText('Refresh fixture starts a conversation', { exact: true }).waitFor()
    await setSidebar(false)
    await editor.fill('saved draft survives the native reload')
    await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('dsh.conversation.') &&
      localStorage.getItem(key)?.includes('saved draft survives the native reload')))
    await setSidebar(true)
    await refreshAndStay()
    await setSidebar(false)
    await page.locator('[data-conversation-scroll]').getByText('Refresh fixture starts a conversation', { exact: true }).waitFor()
    assert.equal(await editor.innerText(), 'saved draft survives the native reload')
    await page.close()
  }
  console.log('PASS: refresh only in expanded sidebar on home and in conversation, desktop/mobile WebKit')
} finally {
  await browser?.close()
  if (server?.exitCode == null) {
    server?.kill('SIGTERM')
    await serverExit?.catch(() => {})
  }
  await rm(fixture, { recursive: true, force: true })
}
})
