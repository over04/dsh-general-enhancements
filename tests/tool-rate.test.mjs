/** Test the installed tool-argument rate against DSH Web in desktop and mobile WebKit. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { devices, webkit } from 'playwright-core'

const binary = process.env.DSH_BIN ?? 'dsh'
const spec = process.env.DSH_PLUGIN_SPEC ?? 'file:' + resolve(new URL('..', import.meta.url).pathname)
test('installed receive-rate indicator during model tool arguments in real DSH', { timeout: 150_000 }, async () => {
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

  // A loopback Messages-compatible fixture streams arguments for an ordinary write tool.
  const firstFragments = new Map()
  let mobileGap
  const mock = createServer(async (request, response) => {
    let raw = ''
    for await (const chunk of request) raw += chunk
    const body = JSON.parse(raw || '{}')
    if (request.method !== 'POST' || !request.url?.endsWith('/messages')) {
      response.writeHead(404).end()
      return
    }
    const write = body.tools?.find(entry => entry.name === 'write')
    const settled = body.messages?.some(message => Array.isArray(message.content) &&
      message.content.some(block => block.type === 'tool_result'))
    const call = write && !settled
    const mode = ['mobile', 'short', 'stop'].find(mode => body.messages.some(message =>
      JSON.stringify(message.content).includes('write test in ' + mode))) ?? 'desktop'
    const id = 'toolu_receive_rate_' + mode
    const emit = (type, value) => response.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...value }) + '\n\n')
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
    emit('message_start', { message: { id: 'msg_fixture', type: 'message', role: 'assistant',
      model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } } })
    if (call) {
      emit('content_block_start', { index: 0, content_block: { type: 'tool_use', id, name: 'write', input: {} } })
      await new Promise(resolve => setTimeout(resolve, 500))
      const content = '中文输入 '.repeat(256)
      const filePath = mode + '-rate.txt'
      const count = mode === 'short' ? 1 : mode === 'stop' ? 30 : 15
      const fragments = ['{"file_path":' + JSON.stringify(filePath) + ',"content":"',
        ...Array(count).fill(content), '"}']
      if (mode === 'mobile') fragments.splice(-1, 0, ...Array(6).fill('慢'.repeat(64)))
      firstFragments.set(filePath, Date.now())
      for (const [i, partial_json] of fragments.entries()) {
        if (mode === 'mobile' && i === 16) {
          mobileGap = { from: Date.now() }
          await new Promise(resolve => setTimeout(resolve, 1500))
          mobileGap.to = Date.now()
        }
        if (response.destroyed) return
        emit('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json } })
        await new Promise(resolve => setTimeout(resolve, 260))
      }
    } else {
      emit('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
      emit('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Fixture complete for ' + mode + '.' } })
    }
    emit('content_block_stop', { index: 0 })
    emit('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn', stop_sequence: null },
      usage: { output_tokens: 12 } })
    emit('message_stop', {})
    response.end()
  })
  await new Promise((resolveListen, reject) => {
    mock.once('error', reject)
    mock.listen(0, '127.0.0.1', resolveListen)
  })
  env.DEEPSEEK_BASE_URL = 'http://127.0.0.1:' + mock.address().port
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
    for (const mode of ['desktop', 'mobile', 'short', 'stop']) {
      const mobile = mode === 'mobile' || mode === 'stop'
      const page = await browser.newPage(mobile
        ? { ...devices['iPhone 13'] }
        : { viewport: { width: 1280, height: 820 } })
      page.on('console', line => { if (line.type() === 'error') console.log(mode, line.text()) })
      page.on('pageerror', err => console.log(mode, 'page error:', err.message))
      page.setDefaultTimeout(12_000)
      await page.addInitScript(() => {
        window.rateTrace = []
        const observe = () => {
          const element = document.querySelector('[data-dsh-general-tool-rate]')
          const value = element?.textContent ?? null
          if (window.rateTrace.at(-1)?.value !== value) window.rateTrace.push({ time: Date.now(), value })
        }
        new MutationObserver(observe).observe(document, { subtree: true, childList: true, characterData: true })
      })
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      const onboarding = page.getByRole('button', { name: 'Continue', exact: true })
      const editor = page.locator('[data-composer-input][contenteditable="true"]:visible').first()
      await onboarding.or(editor).first().waitFor()
      if (await onboarding.isVisible()) {
        await (mobile ? onboarding.tap() : onboarding.click())
      }
      await editor.fill('Run a streamed write test in ' + mode + '.')
      await editor.press('Enter')
      if (mode === 'short') {
        await page.locator('[data-conversation-content]').getByText('Fixture complete for ' + mode + '.', { exact: true }).last().waitFor({ state: 'attached' })
        assert.equal((await readFile(join(workspace, 'short-rate.txt'), 'utf8')).length, '中文输入 '.length * 256)
        assert.ok((await page.evaluate(() => window.rateTrace)).every(entry => entry.value === null),
          'A call whose parameters finish within one second never shows the badge')
        await page.close()
        continue
      }
      if (mode === 'stop') {
        const stop = page.locator('[data-composer-card]').getByRole('button', { name: /stop/i }).first()
        await stop.waitFor()
        await page.locator('[data-dsh-general-tool-rate="live"]').waitFor()
        const assertSeatAtFloor = () => page.waitForFunction(() => {
          const scroller = document.querySelector('[data-conversation-content][data-content-phase="active"] [data-conversation-scroll]')
          const seat = scroller?.querySelector('[data-composer-seat]')
          return seat && Math.abs(scroller.getBoundingClientRect().bottom - seat.getBoundingClientRect().bottom) <= 2 &&
            window.innerHeight - scroller.getBoundingClientRect().bottom <= 40 &&
            getComputedStyle(seat).position === 'sticky' && !seat.querySelector('[data-dsh-general-expanded]')
        })
        await assertSeatAtFloor()
        await editor.focus()
        await page.setViewportSize({ width: 390, height: 470 })
        await assertSeatAtFloor()
        await stop.tap()
        await page.setViewportSize({ width: 390, height: 664 })
        await stop.waitFor({ state: 'hidden' })
        await assertSeatAtFloor()
        assert.equal(await editor.isVisible(), true)
        await page.close()
        continue
      }
      const tool = page.locator('[data-chat-call-id="toolu_receive_rate_' + mode + '"]').first()
      const header = tool.locator('[data-disclosure-header]').first()
      const label = header.locator('[data-dsh-general-tool-rate]')
      await header.waitFor()
      const before = await header.boundingBox()
      assert.equal(await label.count(), 0, 'First second of streaming takes no space')
      await label.waitFor()
      assert.equal(await label.evaluate(node => getComputedStyle(node).animationName), 'dsh-general-rate-breathe')
      assert.match(await label.innerText(), /^↓ (?:\d+ B\/s|\d+(?:\.\d+) KB\/s)$/)
      await page.waitForFunction(() => /KB\/s/.test(document.querySelector('[data-dsh-general-tool-rate]')?.textContent ?? ''))
      await assert.rejects(readFile(join(workspace, mode + '-rate.txt')), { code: 'ENOENT' },
        'The speed is shown before the tool writes anything')
      const headerBox = await header.boundingBox(), badge = await label.boundingBox()
      assert.equal(headerBox.height, before.height, 'Rate does not increase tool row height')
      const visualRow = await header.locator('[data-disclosure-row]').boundingBox()
      assert.ok(badge.x >= visualRow.x + visualRow.width &&
        badge.x + badge.width < headerBox.x + headerBox.width - 10,
        'Rate follows the natural-width label instead of being pinned to the right edge')
      await page.locator('[data-dsh-general-tool-rate="settled"]').waitFor({ state: 'attached' })
      await page.locator('[data-conversation-content]').getByText('Fixture complete for ' + mode + '.', { exact: true }).last().waitFor({state: 'attached'})
      const trace = (await page.evaluate(() => window.rateTrace)).filter(entry => entry.value !== null)
      assert.ok(trace[0].time - firstFragments.get(mode + '-rate.txt') >= 980, 'Initial one second is hidden')
      assert.equal(trace[0].value, '↓ 0 B/s')
      assert.ok(trace.length > 5, 'The displayed rate traverses intermediate values')
      const bytesPerSecond = value => Number(value.match(/([\d.]+) /)[1]) * (value.includes('KB/s') ? 1000 : 1)
      const values = trace.map(entry => bytesPerSecond(entry.value))
      assert.ok(values.every((rate, i) => i === 0 || rate >= values[i - 1]),
        'The readout never falls during slowdown, pause, or settlement: ' + values.join(','))
      if (mode === 'mobile') {
        assert.ok(mobileGap.to - mobileGap.from >= 1450)
        assert.ok(trace.every(entry => entry.time <= mobileGap.from + 1000 || entry.time >= mobileGap.to),
          'Once the last measured sample has animated in, no new values appear during the pause')
      }
      const sustained = trace.filter(entry => entry.time - trace[0].time > 800).map(entry => bytesPerSecond(entry.value))
      const expectedRate = Buffer.byteLength('中文输入 '.repeat(256)) / .26
      assert.ok(sustained.length > 0 && sustained.every(rate => rate > expectedRate * .75 && rate < expectedRate * 1.25),
        'A constant known UTF-8 payload is measured without sliding-window spikes or drops: ' + sustained.join(','))

      assert.equal((await readFile(join(workspace, mode + '-rate.txt'), 'utf8')).length, '中文输入 '.length * 256 * 15 + (mode === 'mobile' ? 6 * 64 : 0))
      const openProcess = page.locator('[data-turn-process][aria-expanded="false"]').last()
      if (await openProcess.count()) await openProcess.click()
      const saved = page.locator('[data-dsh-general-tool-rate="settled"]')
      await saved.waitFor({ state: 'attached' })
      assert.equal(await saved.count(), 1, 'The rate stays with its original tool after completion')
      assert.equal(await saved.evaluate(node => getComputedStyle(node).animationName), 'none')
      assert.equal(bytesPerSecond(await saved.textContent()), values.at(-1), 'The displayed value is preserved exactly')
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.locator('[data-conversation-content]').getByText('Fixture complete for ' + mode + '.', { exact: true }).last().waitFor({ state: 'attached' })
      if (await openProcess.count()) await openProcess.click()
      assert.equal(await page.locator('[data-dsh-general-tool-rate]').count(), 0, 'Reload clears the rate')
      console.log(mode + ' WebKit regression passed')
      await page.close()
    }
  } finally {
    await browser?.close()
    if (server?.exitCode == null) {
      server?.kill('SIGTERM')
      await Promise.race([serverExit?.catch(() => {}), new Promise(resolve => setTimeout(resolve, 1500))])
      if (server.exitCode == null) server.kill('SIGKILL')
      server.stdout.destroy()
      server.stderr.destroy()
    }
    mock.closeAllConnections()
    await new Promise(resolveClose => mock.close(resolveClose))
    await rm(fixture, { recursive: true, force: true })
  }
})
