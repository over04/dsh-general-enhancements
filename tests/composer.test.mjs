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
    if (mode === 'mobile') await page.addInitScript(() => {
      const real = window.visualViewport
      const simulated = new EventTarget()
      let override
      for (const key of ['width', 'height', 'offsetLeft', 'offsetTop', 'pageLeft', 'pageTop', 'scale'])
        Object.defineProperty(simulated, key, { get: () => override?.[key] ?? real[key] })
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: simulated })
      window.setTestVisualViewport = rect => {
        override = rect
        simulated.dispatchEvent(new Event('scroll'))
        simulated.dispatchEvent(new Event('resize'))
      }
    })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const onboarding = page.getByRole('button', { name: 'Continue', exact: true })
    const editable = page.locator('[data-composer-input][contenteditable="true"]:visible').first()
    const onboardingOrComposer = onboarding.or(editable).first()
    await onboardingOrComposer.waitFor()
    if (await onboarding.isVisible()) await onboarding.click()
    await editable.waitFor()
    const card = page.locator('[data-composer-card]:visible').first()
    const toggle = card.locator('[data-dsh-general-composer]')
    const save = card.getByRole('button', { name: 'Save', exact: true })
    await toggle.waitFor()
    const textHeight = () => card.locator('[data-input-scroll]').evaluate(node => node.clientHeight)
    const nativeSize = await textHeight()
    const originalSend = await card.getByRole('button', { name: 'Send message', exact: true }).elementHandle()
    await editable.fill('first')
    const original = await editable.elementHandle()
    await (mode === 'mobile' ? toggle.tap() : toggle.click())
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
    assert.ok(await textHeight() > nativeSize + 60, mode + ' gives a useful multi-line editing area')
    assert.equal(await original.evaluate(node => node === document.querySelector('[data-composer-input][contenteditable="true"]')), true)
    assert.equal(await card.getAttribute('role'), 'dialog')
    assert.equal(await card.evaluate(node => node.matches(':popover-open')), true)
    assert.equal(await editable.getAttribute('enterkeyhint'), 'enter')
    assert.equal(await card.getByRole('button').count(), 1, 'Only Save is visible inside the popup')
    assert.equal(await save.isVisible(), true)
    assert.equal(await originalSend.isVisible(), false, 'The native Send is outside the popup workflow')
    assert.equal(await toggle.isVisible(), false)
    assert.equal(await editable.evaluate(node => document.activeElement === node), true)
    const assertFooter = async () => {
      const panel = await card.boundingBox(), control = await save.boundingBox()
      const body = await card.locator('[data-input-scroll]').boundingBox()
      assert.ok(Math.abs(panel.y + panel.height - control.y - control.height - 13) <= 2, 'Save stays at the panel bottom')
      assert.ok(body.y + body.height <= control.y, 'The scrolling editor stays above Save')
    }
    await assertFooter()
    if (mode === 'mobile') {
      await page.evaluate(() => window.setTestVisualViewport({ width: 390, height: 280, offsetLeft: 0, offsetTop: 57 }))
      const panel = await card.boundingBox()
      assert.ok(panel.y >= 57 && panel.y + panel.height <= 337, 'Popup stays in unobscured visual viewport')
      assert.ok(panel.x >= 0 && panel.x + panel.width <= 390, 'Popup fits narrow phone')
      assert.ok(await textHeight() >= 110, 'The keyboard leaves usable draft height')
      await assertFooter()
      await page.evaluate(() => window.setTestVisualViewport({ width: 390, height: 700, offsetLeft: 0, offsetTop: 0 }))
      await assertFooter()
      const restored = await card.boundingBox()
      assert.ok(restored.height > panel.height && restored.height < 520, 'The popup returns to a compact centered size after hiding the keyboard')
      await page.evaluate(() => window.setTestVisualViewport({ width: 390, height: 280, offsetLeft: 0, offsetTop: 57 }))
      await assertFooter()
    }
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
    if (mode === 'mobile') await page.evaluate(() => {
      window.addEventListener('click', event => {
        if (event.target.closest('[data-dsh-general-composer-save]')) event.stopImmediatePropagation()
      }, { capture: true, once: true })
    })
    await (mode === 'mobile' ? save.tap() : save.click())
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
    assert.equal(await originalSend.isVisible(), true, 'Original Send is available once the popup closes')
    assert.match(await editable.innerText(), /first\nsecond\nthird/)
    assert.equal(await card.getAttribute('role'), null)
    assert.equal(await card.evaluate(node => node.matches(':popover-open')), false)
    assert.equal(await editable.getAttribute('enterkeyhint'), null)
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
