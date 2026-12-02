/** Test the installed page refresh control against DSH Web in desktop and mobile WebKit. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { devices, webkit } from 'playwright-core'

const binary = process.env.DSH_BIN ?? 'dsh'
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
        timer = setTimeout(() => reject(Error('DSH Web did not announce its URL')), 30_000)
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
  const install = spawn(binary, ['plugin', '--profile', 'web', 'add', spec, '--store-dir', join(fixture, 'store')], { env, cwd: fixture, stdio: 'inherit' })
  assert.equal((await exited(install)).code, 0, 'Git install')
  server = spawn(binary, ['web', '--patch', patch, '--port', '0', '--no-open'], { env, cwd: workspace })
  serverExit = exited(server)
  const url = await boot(server, serverExit)
  browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? { executablePath: resolve(process.env.BROWSER_EXECUTABLE) } : {})
  for (const mode of ['desktop', 'mobile']) {
    const mobile = mode === 'mobile'
    const page = await browser.newPage(mobile ? { ...devices['iPhone 13'], defaultTimeout: 12_000 }
      : { viewport: { width: 1280, height: 820 }, defaultTimeout: 12_000 })
    const click = control => mobile ? control.tap() : control.click()
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const onboarding = page.getByRole('button', { name: 'Continue', exact: true })
    const editor = page.locator('[data-composer-input][contenteditable="true"]:visible').first()
    await onboarding.or(editor).first().waitFor()
    if (await onboarding.isVisible()) await click(onboarding)
    await editor.waitFor()
    const reload = page.getByRole('button', { name: 'Refresh page', exact: true })
    const switcher = page.locator(':is([data-sidebar-toggle], [data-sidebar-opener]):visible')
    async function locate() {
      await reload.waitFor()
      assert.equal(await page.locator('[data-dsh-general-page-refresh]').count(), 1, 'Exactly one refresh control')
      const pos = await reload.evaluate(node => {
        const toBox = el => el?.getBoundingClientRect()
        const b = toBox(node)
        const usable = node => !node.closest('[hidden], [inert], [aria-hidden="true"]') && node.getClientRects().length
        const controls = Array.from(document.querySelectorAll('[data-sidebar-opener], [data-sidebar-toggle]')).filter(usable)
        const s = toBox(controls.find(control => node.parentElement === control.parentElement) ?? controls[0])
        return { x: b.x, w: b.width, y: b.y, gap: s ? Math.max(s.left - b.right, b.left - s.right, 0) : null,
          dy: s ? Math.abs(s.top + s.height / 2 - b.top - b.height / 2) : null }
      })
      assert.ok(pos.y >= 0 && pos.y < 70 && pos.x >= 0 && pos.x + pos.w < 300)
      assert.ok(pos.gap !== null && pos.gap <= 20 && pos.dy <= 8, 'Refresh is next to the visible sidebar toggle: ' + JSON.stringify(pos))
    }
    async function refreshAndStay() {
      const before = page.url()
      const request = page.waitForRequest(request => request.isNavigationRequest() && request.frame() === page.mainFrame())
      const committed = page.waitForEvent('framenavigated', frame => frame === page.mainFrame())
      await click(reload)
      assert.equal((await request).url().split('#')[0], before.split('#')[0], 'Only current page navigates')
      await committed
      await page.waitForLoadState('domcontentloaded')
      await locate()
    }
    await locate()
    await refreshAndStay() // fresh home before opening a conversation
    const nativeSwitch = switcher.first()
    await click(nativeSwitch)
    await page.waitForTimeout(400) // DSH animates its drawer and desktop rail.
    await locate()
    await refreshAndStay()
    if (mobile) {
      const drawerToggle = page.locator('[data-sidebar-toggle]:visible')
      if (await drawerToggle.isVisible()) await click(drawerToggle)
    }
    await editor.fill('Refresh fixture starts a conversation')
    await editor.press('Enter')
    await page.locator('[data-conversation-scroll]').getByText('Refresh fixture starts a conversation', { exact: true }).waitFor()
    await locate()
    await editor.fill('saved draft survives the native reload')
    await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('dsh.conversation.') &&
      localStorage.getItem(key)?.includes('saved draft survives the native reload')))
    await refreshAndStay()
    await page.locator('[data-conversation-scroll]').getByText('Refresh fixture starts a conversation', { exact: true }).waitFor()
    assert.equal(await editor.innerText(), 'saved draft survives the native reload')
    await page.close()
  }
  console.log('PASS: global refresh on home, open/closed sidebar and conversation in desktop/mobile WebKit')
} finally {
  await browser?.close()
  if (server?.exitCode == null) {
    server?.kill('SIGTERM')
    await serverExit?.catch(() => {})
  }
  await rm(fixture, { recursive: true, force: true })
}
})
