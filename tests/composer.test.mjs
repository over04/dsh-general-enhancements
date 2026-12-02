/** Test the installed composer enhancement against DSH Web in desktop and mobile WebKit. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { devices, webkit } from 'playwright-core'

const binary = process.env.DSH_BIN ?? 'dsh'
const spec = process.env.DSH_PLUGIN_SPEC ?? 'file:' + resolve(new URL('..', import.meta.url).pathname)
test('installed composer enhancement on DSH Web', { timeout: 120_000 }, async () => {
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
    const page = await browser.newPage(mode === 'mobile'
      ? { ...devices['iPhone 13'], defaultTimeout: 12_000 }
      : { viewport: { width: 1280, height: 820 }, defaultTimeout: 12_000 })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const onboarding = page.getByRole('button', { name: 'Continue', exact: true })
    const editable = page.locator('[data-composer-input][contenteditable="true"]:visible').first()
    const onboardingOrComposer = onboarding.or(editable).first()
    await onboardingOrComposer.waitFor()
    if (await onboarding.isVisible()) await onboarding.click()
    await editable.waitFor()
    const card = page.locator('[data-composer-card]:visible').first()
    const toggle = card.locator('[data-dsh-general-composer]')
    await toggle.waitFor()
    const textHeight = () => card.locator('[data-input-scroll]').evaluate(node => node.clientHeight)
    const nativeSize = await textHeight()
    await editable.fill('first')
    const original = await editable.elementHandle()
    await (mode === 'mobile' ? toggle.tap() : toggle.click())
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
    assert.ok(await textHeight() > nativeSize + 60, mode + ' gives a useful multi-line editing area')
    assert.equal(await original.evaluate(node => node === document.querySelector('[data-composer-input][contenteditable="true"]')), true)
    await editable.focus()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.insertText('second')
    await page.waitForFunction(() => document.querySelector('[data-composer-input][contenteditable="true"]')?.innerText.includes('first\nsecond'))
    await editable.evaluate(node => node.dispatchEvent(new InputEvent('beforeinput', {
      bubbles: true, cancelable: true, inputType: 'insertParagraph'
    })))
    await page.keyboard.insertText('third')
    await page.waitForFunction(() => document.querySelector('[data-composer-input][contenteditable="true"]')?.innerText.includes('first\nsecond\nthird'))
    await editable.evaluate(node => {
      node.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
      node.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', bubbles: true, cancelable: true, isComposing: true
      }))
      node.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    })
    assert.match(await editable.innerText(), /^first\nsecond\nthird\s*$/, 'IME confirmation does not add a paragraph')
    await (mode === 'mobile' ? toggle.tap() : toggle.click())
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
    assert.match(await editable.innerText(), /first\nsecond\nthird/)
    assert.ok(await textHeight() < nativeSize + 110, 'Collapse restores native sizing')
    await page.close()
  }
} finally {
  await browser?.close()
  if (server?.exitCode == null) {
    server?.kill('SIGTERM')
    await serverExit?.catch(() => {})
  }
  await rm(fixture, { recursive: true, force: true })
}
})
