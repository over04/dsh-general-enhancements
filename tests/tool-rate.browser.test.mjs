/** Streamed tool arguments and stop/continue interactions in desktop and mobile DSH WebKit. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { devices, webkit } from 'playwright-core'
import { createGzip, constants as zlib } from 'node:zlib'

const binary = process.env.DSH_CLI ? process.execPath : process.env.DSH_BIN ?? 'dsh'
const cliArgs = process.env.DSH_CLI ? [process.env.DSH_CLI] : []
const tokenOnly = process.env.DSH_TOKEN_ONLY === '1'
const metricsOnly = process.env.DSH_TEST_METRICS === '1'
const spec = process.env.DSH_PLUGIN_SPEC ?? 'file:' + resolve(new URL('..', import.meta.url).pathname)

async function checkContinue(page, editor, mobile, requests) {
  const card = page.locator('[data-composer-card]:visible').first()
  const resume = card.getByRole('button', {name:/^(继续|Continue)$/})
  const send = card.getByRole('button', {name:/^(发送消息|Send message)$/})
  const stop = card.getByRole('button', {name:/^(停止生成|Stop generating)$/})
  await resume.waitFor()
  if (!mobile) {
    await page.reload({waitUntil:'domcontentloaded'})
    await resume.waitFor()
  }
  const label = await resume.getAttribute('aria-label')
  assert.equal(label, mobile ? 'Continue' : '继续')
  if (process.env.DSH_TEST_CLAUDE_STYLE) await page.locator('body[data-dsh-claude-style]').waitFor()
  const iconState = b => b.evaluate(button => {
    const svg = button.querySelector('svg')
    const path = svg.querySelector('path')
    const after = getComputedStyle(button,'::after')
    return {svg: svg.getBoundingClientRect().width > 0 && getComputedStyle(svg).visibility !== 'hidden',
      play: path.getAttribute('d')?.startsWith('M4 2.8'),
      masked: after.display !== 'none' && after.content !== 'none' && after.maskImage !== 'none'}
  })
  const play = {svg:true, play:true, masked:false}
  assert.deepEqual(await iconState(resume), play, 'the visible icon is Play, not a themed Return mask')
  const box = await resume.boundingBox()
  assert.equal(await send.count(), 0, 'only one primary action is exposed')
  await editor.fill('Use my draft instead')
  await send.waitFor()
  assert.ok(await send.isEnabled())
  assert.equal(await resume.count(), 0)
  assert.deepEqual(await send.boundingBox(), box, 'Continue occupies the Send button seat')
  const restored = await iconState(send)
  assert.equal(restored.play, false, 'typing restores Send')
  if (process.env.DSH_TEST_CLAUDE_STYLE) assert.ok(restored.masked, 'Claude Return is restored for Send')
  await editor.fill('')
  await resume.waitFor()
  await card.locator('input[type=file]').setInputFiles({name:'note.txt', mimeType:'text/plain', buffer:Buffer.from('attachment')})
  await send.waitFor()
  assert.equal(await resume.count(), 0, 'an attachment alone keeps Send')
  await card.getByRole('button', {name:/^(移除文件|Remove file) note.txt$/}).click()
  await resume.waitFor()
  assert.equal(requests.length, 1, 'a stopped conversation waits for a user action')
  const active = page.locator('[data-conversation-content][data-content-phase=active]')
  const users = active.locator('[data-chat-flow-kind=user]')
  const checkTranscript = async count => {
    assert.equal(await users.count(), count, 'no synthetic user bubble')
    assert.equal(await active.locator('[data-chat-flow-kind=turn-trigger]:visible').count(), 0, 'no visible execution request')
  }
  await checkTranscript(1)
  const sent = page.waitForResponse(r => r.url().endsWith('/dsh-general-enhancements/resume'))
  if (mobile) await resume.tap()
  else await resume.evaluate(button => { button.click(); button.click() })
  const response = await sent
  assert.equal(response.status(), 204)
  const payload = response.request().postDataJSON()
  assert.deepEqual(Object.keys(payload).sort(), ['endSeq', 'sessionId', 'turn'])
  if (!mobile) {
    await page.getByText('Waiting for another stop.', {exact:true}).last().waitFor({state:'attached'})
    await checkTranscript(1)
    await stop.click()
    await resume.waitFor()
    assert.deepEqual(await iconState(resume), play)
    assert.equal(requests.length, 2, 'a double click submitted only one continuation')
    const stale = await page.request.post(response.url(), {data:payload})
    assert.equal(stale.status(), 409, 'a previous stop cannot be resumed twice')
    await editor.fill(label)
    await send.click()
  }
  await page.getByText('Fixture complete for stop.', {exact:true}).last().waitFor({state:'attached'})
  await stop.waitFor({state:'hidden'})
  await send.waitFor()
  assert.ok(await send.isDisabled(), 'a completed turn returns to idle Send')
  assert.equal(await resume.count(), 0)
  assert.equal(requests.length, mobile ? 2 : 3)
  assert.ok(requests[1].includes('Run a streamed write test in stop.'), 'same conversation')
  assert.ok(!requests[1].some(text => ['继续','Continue',''].includes(text)), 'resume adds no model-facing text')
  if (!mobile) {
    assert.equal(requests[2].filter(text => text === label).length, 1, 'only the manually typed Continue was sent')
    assert.equal(await users.getByText(label, {exact:true}).count(), 1, 'a real Continue stays visible')
  }
  await checkTranscript(mobile ? 1 : 2)
  await page.reload({waitUntil:'domcontentloaded'})
  await active.getByText('Fixture complete for stop.', {exact:true}).last().waitFor({state:'attached'})
  await checkTranscript(mobile ? 1 : 2)
  console.log(`${mobile ? 'mobile' : 'desktop'}: ${label} replay and primary button switching passed`)
}

async function checkQueuedSend(page, editor, stop, mobile, requests) {
  const card = page.locator('[data-composer-card]:visible').first()
  const queued = card.getByRole('button', {name:/^(发送排队消息|Send queued messages|继续发送队列|Resume queue)$/})
  const send = card.getByRole('button', {name:/^(发送消息|Send message)$/})
  const dock = page.locator('[data-queue-dock]:visible').first()
  const messages = mobile ? ['Pending steer'] : ['Queue first', 'Queue second']
  for (const message of messages) {
    await editor.fill(message)
    await editor.press('Enter')
    await stop.waitFor()
  }
  if (mobile) {
    await dock.getByRole('button', {name:'Steer queued message'}).click()
    await dock.locator('[data-dsh-general-steering-row]').waitFor()
  } else {
    await dock.locator('[aria-expanded]').waitFor()
  }
  await stop.click()
  await queued.waitFor()
  if (process.env.DSH_TEST_CLAUDE_STYLE) await page.locator('body[data-dsh-claude-style]').waitFor()
  assert.ok(await queued.isEnabled())
  assert.equal(await send.count(), 0, 'disabled Send is replaced, not duplicated')
  const skin = button => button.evaluate(async el => {
    await Promise.allSettled(el.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished))
    const {backgroundColor, color, opacity, borderRadius} = getComputedStyle(el)
    return {backgroundColor, color, opacity, borderRadius}
  })
  const queuedSkin = await skin(queued)
  const box = await queued.boundingBox()
  await editor.fill('Draft takes priority')
  await send.waitFor()
  assert.ok(await send.isEnabled())
  assert.equal(await queued.count(), 0)
  assert.deepEqual(await send.boundingBox(), box, 'queued action uses the Send button seat')
  assert.deepEqual(queuedSkin, await skin(send), 'queued action has the skin of enabled Send')
  await editor.fill('')
  await queued.waitFor()
  assert.equal(requests.length, 1, 'stopping did not send automatically')
  const native = /^(继续发送队列|Resume queue)$/.test(await queued.getAttribute('aria-label'))
  const queuePosts = []
  page.on('response', r => { if (r.url().endsWith('/send-queue')) queuePosts.push(r.status()) })
  if (mobile) await queued.tap()
  else await queued.click()
  await page.getByText('Fixture complete for stop.', {exact:true}).nth(messages.length - 1).waitFor({state:'attached'})
  assert.deepEqual(queuePosts, native ? [] : [204], 'native and plugin queue actions never dispatch together')
  await send.waitFor()
  assert.ok(await send.isDisabled())
  assert.equal(await dock.count(), 0)
  assert.equal(requests.length, messages.length + 1)
  assert.deepEqual(requests.at(-1).filter(text => messages.includes(text) || text === '继续' || text === 'Continue'), messages)
  console.log(`${mobile ? 'mobile' : 'desktop'}: queued send, draft priority and message order passed`)
}

test('installed receive-total indicator and stopped composer actions in real DSH', { timeout: 240_000 }, async () => {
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

  // A loopback Messages-compatible fixture streams arguments for an ordinary write tool.
  const expectedWire = new Map()
  const stopRequests = []
  let stopAgain = false
  let mobileGap
  let releasePlain
  let plainSent = false
  let plainTextSent = false
  const old = '替换前 '.repeat(256 * 8)
  const mock = createServer(async (request, response) => {
    let raw = ''
    for await (const chunk of request) raw += chunk
    const body = JSON.parse(raw || '{}')
    if (request.method !== 'POST' || !request.url?.endsWith('/messages')) {
      response.writeHead(404).end()
      return
    }
    if (!body.tools?.length && Array.isArray(body.messages)) {
      const title = body.messages.some(message => JSON.stringify(message.content).includes('short title')) ||
        (JSON.stringify(body.system) ?? '').includes('title')
      if (title) { response.writeHead(429).end('{}'); return }
    }
    const mode = ['mobile', 'short', 'stop', 'plain'].find(mode => body.messages.some(message =>
      JSON.stringify(message.content).includes('write test in ' + mode))) ?? 'desktop'
    const toolName = mode === 'mobile' ? 'edit' : 'write'
    const tool = body.tools?.find(entry => entry.name === toolName)
    const settled = body.messages?.some(message => Array.isArray(message.content) &&
      message.content.some(block => block.type === 'tool_result'))
    if (mode === 'stop') stopRequests.push(body.messages.flatMap(message =>
      message.role !== 'user' ? [] : !Array.isArray(message.content) ? [message.content] :
        message.content.length ? message.content.map(block => block.text) : ['']))
    const resumed = mode === 'stop' && stopRequests.length > 1
    const call = !tokenOnly && mode !== 'plain' && mode !== 'short' && tool && !settled && !resumed
    const id = 'toolu_receive_rate_' + mode
    if (tokenOnly) console.log('Fixture model:',body.model)
    const compressed = mode === 'mobile' && call
    const gzip = compressed ? createGzip() : null
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache',
      ...(gzip ? {'Content-Encoding': 'gzip'} : {}) })
    if (call) expectedWire.set(mode, 0)
    function count(bytes) { if (call) expectedWire.set(mode, expectedWire.get(mode) + bytes) }
    if (gzip) {
      gzip.on('data', chunk => count(chunk.byteLength))
      gzip.pipe(response)
    }
    function finishResponse() { if (gzip) gzip.end(); else response.end() }
    function send(frame) {
      if (gzip) { gzip.write(frame); gzip.flush(zlib.Z_SYNC_FLUSH) }
      else { count(Buffer.byteLength(frame)); response.write(frame) }
    }
    const emit = (type, value) => send('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...value }) + '\n\n')
    if (mode === 'plain' && !plainSent) {
      plainSent = true
      send(': bytes before any model delta\n\n')
      await new Promise(resolve => {
        const timeout = setTimeout(resolve, 6000)
        releasePlain = () => { clearTimeout(timeout); resolve() }
      })
      plainTextSent = true
    }
    if (mode === 'short') {
      send(': short reply started\n\n')
      await new Promise(resolve => setTimeout(resolve, 420))
    }
    emit('message_start', { message: { id: 'msg_fixture', type: 'message', role: 'assistant',
      model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } } })
    if (call) {
      emit('content_block_start', { index: 0, content_block: { type: 'tool_use', id, name: toolName, input: {} } })
      if (mode !== 'short') await new Promise(resolve => setTimeout(resolve, 500))
      const content = '中文输入 '.repeat(256)
      const filePath = mode + '-rate.txt'
      const count = mode === 'short' ? 1 : mode === 'stop' ? 30 : 15
      const fragments = ['{"file_path":' + JSON.stringify(filePath) + ',"content":"', ...Array(count).fill(content), '"}']
      if (mode === 'mobile') {
        fragments[0] = '{"file_path":' + JSON.stringify(filePath) + ',"old_string":"' + old + '","new_string":"'
        fragments.splice(-1, 0, ...Array(6).fill('慢'.repeat(64)))
      }
      for (const [i, partial_json] of fragments.entries()) {
        if (mode === 'mobile' && i === 16) {
          mobileGap = { from: Date.now() }
          await new Promise(resolve => setTimeout(resolve, 1500))
          mobileGap.to = Date.now()
          send(': heartbeat received inside the tool frame window\n\n')
        }
        if (response.destroyed) return
        emit('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json } })
        await new Promise(resolve => setTimeout(resolve, 260))
      }
    } else {
      if (mode === 'mobile') {
        emit('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '' } })
        for (const thinking of ['思','考思'.repeat(529),'考']) {
          emit('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking } })
        }
        emit('content_block_stop', { index: 0 })
        emit('content_block_start', { index: 1, content_block: { type: 'text', text: '' } })
        for (const text of ['Fix','ture',' complete for mobile.']) {
          emit('content_block_delta', { index: 1, delta: { type: 'text_delta', text } })
        }
        emit('content_block_stop', { index: 1 })
        emit('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1100 } })
        emit('message_stop', {})
        finishResponse()
        return
      }
      emit('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
      if (resumed && stopAgain && stopRequests.length === 2) {
        // Keep the resumed stream open until the desktop user presses Stop again.
        emit('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Waiting for another stop.' } })
        return
      }
      emit('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Fixture complete for ' + mode + '.' } })
    }
    emit('content_block_stop', { index: 0 })
    emit('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn', stop_sequence: null },
      usage: { output_tokens: 12 } })
    emit('message_stop', {})
    finishResponse()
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
    await writeFile(join(workspace, 'mobile-rate.txt'), old)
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
    const plugins = [spec]
    if (process.env.DSH_TEST_CLAUDE_STYLE) plugins.push('file:' + resolve(process.env.DSH_TEST_CLAUDE_STYLE))
    for (const plugin of plugins) {
      const install = spawn(binary, [...cliArgs, 'plugin', '--profile', 'web', 'add', plugin, '--store-dir', (process.env.DSH_TEST_STORE ?? join(fixture, 'store'))], { env, cwd: fixture, stdio: 'inherit' })
      assert.equal((await exited(install)).code, 0, 'Install ' + plugin)
    }
    server = spawn(binary, [...cliArgs, 'web', '--patch', patch, '--port', '0', '--no-open'], { env, cwd: workspace })
    serverExit = exited(server)
    const url = await boot(server, serverExit)
    browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? { executablePath: resolve(process.env.BROWSER_EXECUTABLE) } : {})
    const cases = (tokenOnly ? ['mobile'] : metricsOnly ? ['short', 'short-mobile']
      : ['short', 'short-mobile', 'plain', 'stop', 'stop-desktop', 'queue', 'queue-desktop', 'desktop', 'mobile'])
      .filter(mode => !process.env.DSH_TEST_RATE_CASE || process.env.DSH_TEST_RATE_CASE.split(',').includes(mode))
    assert.ok(cases.length, 'Select a known traffic test case')
    for (const scenario of cases) {
      const queueCase = scenario === 'queue' || scenario === 'queue-desktop'
      const mode = scenario === 'short-mobile' ? 'short' : queueCase || scenario === 'stop-desktop' ? 'stop' : scenario
      const mobile = ['mobile', 'stop', 'queue', 'short-mobile'].includes(scenario)
      stopRequests.length = 0
      stopAgain = scenario === 'stop-desktop'
      const page = await browser.newPage(mobile
        ? { ...devices['iPhone 13'], locale:'en-US', reducedMotion:'reduce' }
        : { viewport: { width: 1280, height: 820 }, locale:mode === 'stop' ? 'zh-CN' : 'en-US' })
      page.on('console', line => { if (line.type() === 'error') console.log(mode, line.text()) })
      page.on('pageerror', err => console.log(mode, 'page error:', err.message))
      page.setDefaultTimeout(12_000)
      await page.addInitScript(() => {
        window.rateTrace = []
        const observe = () => {
          window.firstWireId ??= document.querySelector('[data-dsh-general-request-bytes]')?.getAttribute('data-dsh-general-request-id')
          const element = window.firstWireId === undefined ? null : document.querySelector('[data-dsh-general-request-bytes][data-dsh-general-request-id="' + window.firstWireId + '"]')
          const value = element?.textContent ?? null
          if (window.rateTrace.at(-1)?.value !== value) window.rateTrace.push({
            time: Date.now(), value, target: element?.title ?? null, state: element?.getAttribute('data-dsh-general-request-bytes'),
            owner: element?.closest('[data-chat-call-id]')?.getAttribute('data-chat-call-id') ??
              element?.closest('[data-chat-node-key]')?.getAttribute('data-chat-node-key')
          })
        }
        new MutationObserver(observe).observe(document, { subtree: true, childList: true, characterData: true })
      })
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      const onboarding = page.getByRole('button', { name: /^(Continue|继续)$/ })
      const editor = page.locator('[data-composer-input][contenteditable="true"]:visible').first()
      await onboarding.or(editor).first().waitFor()
      if (await onboarding.isVisible()) {
        await (mobile ? onboarding.tap() : onboarding.click())
      }
      await editor.fill('Run a streamed write test in ' + mode + '.')
      const samples=[]
      if(tokenOnly) page.on('response', reply=>{
        if(reply.url().includes('/model-wire')) void reply.json().then(r=>{
          if(r.tokens?.profile) samples.push(r.tokens)
        }).catch(()=>{})
      })
      const firstSample = ['plain', 'stop'].includes(mode) ? page.waitForResponse(async reply =>
        reply.ok() && reply.url().includes('/model-wire') && (await reply.json()).samples?.length > 0) : null
      await editor.press('Enter')
      if(tokenOnly){
        const thinking=page.locator('[data-dsh-general-output-tokens="reasoning"]')
        const answer=page.locator('[data-dsh-general-output-tokens="text"]')
        await thinking.waitFor({state:'attached'})
        await answer.waitFor({state:'attached'})
        console.log('Token readouts:',await thinking.textContent(),await answer.textContent(),await answer.getAttribute('title'),samples.slice(-3))
        await thinking.filter({hasText:/^≈530$/}).waitFor()
        await answer.filter({hasText:/^≈5$/}).waitFor()
        assert.equal(await answer.getAttribute('title'),'Output tokens (model tokenizer)')
        await page.close()
        continue
      }
      if (mode === 'plain') {
        await firstSample
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        assert.equal(plainSent, true)
        assert.equal(plainTextSent, false, 'The model sent bytes without an assistant or tool frame')
        assert.equal(await page.locator('[data-dsh-general-request-bytes]').count(), 0,
          'Bytes without a native owner never create a floating row')
        assert.equal(await page.locator('[data-chat-call-id]').count(), 0)
        releasePlain?.()
        await page.locator('[data-conversation-content]').getByText('Fixture complete for plain.', {exact:true}).last().waitFor({state:'attached'})
        await page.locator('[data-chat-flow-kind="assistant-step"] [data-dsh-general-request-meta] > [data-dsh-general-request-bytes="settled"]').waitFor()
        assert.equal(await page.locator('[data-chat-call-id]').count(), 0)
        await page.close()
        continue
      }
      if (mode === 'short') {
        await page.locator('[data-conversation-content]').getByText('Fixture complete for ' + mode + '.', { exact: true }).last().waitFor({ state: 'attached' })
        const shortTotal = page.locator('[data-chat-flow-kind="assistant-step"] [data-dsh-general-request-bytes="settled"]')
        await shortTotal.waitFor({state:'attached'})
        assert.equal(await shortTotal.count(), 1, 'A short text-only response still has its own readout')
        assert.ok(await shortTotal.evaluate(node => node.parentElement.parentElement.firstElementChild === node.parentElement && getComputedStyle(node.parentElement).justifyContent === 'flex-end'),
          'The request reading appears above prose, not below it')
        const seat = shortTotal.locator('..')
        await seat.locator('[data-dsh-general-output-tokens="text"]').waitFor()
        const sent = seat.locator('[data-dsh-general-upload-bytes="settled"]')
        await sent.waitFor()
        assert.match(await sent.getAttribute('title'), /^[1-9]\d* B$/)
        const layout = await shortTotal.evaluate(bytes => {
          const seat = bytes.parentElement
          const labels = ['[data-dsh-general-output-tokens="text"]', '[data-dsh-general-upload-bytes]', '[data-dsh-general-request-bytes]']
          const rects = labels.map(selector => {
            const range = document.createRange()
            range.selectNodeContents(seat.querySelector(selector))
            return range.getBoundingClientRect()
          })
          return {
            gaps: rects.slice(1).map((rect, i) => rect.left - rects[i].right),
            right: seat.getBoundingClientRect().right - rects[2].right,
            topDelta: Math.abs(rects[2].top - rects[0].top),
          }
        })
        assert.ok(layout.gaps.every(gap => Math.abs(gap - 6) <= 1) && Math.abs(layout.right) <= 2 && layout.topDelta <= 1,
          scenario + ': token, upload and download sit 6px apart and align to the right: ' + JSON.stringify(layout))
        if (process.env.DSH_METRICS_SCREENSHOTS) {
          await page.waitForFunction(() => {
            const seat = document.querySelector('[data-dsh-general-request-meta]')
            return [['[data-dsh-general-upload-bytes]', '↑ '], ['[data-dsh-general-request-bytes]', '↓ ']].every(([selector, arrow]) => {
              const node = seat?.querySelector(selector)
              if (!node?.title) return false
              const bytes = Number.parseInt(node.title, 10)
              const formatted = bytes < 1000 ? bytes + ' B' : (Math.floor(bytes / 100) / 10).toFixed(1) + ' KB'
              return node.textContent === arrow + formatted
            })
          })
          const path = resolve(process.env.DSH_METRICS_SCREENSHOTS, 'response-metrics-' + scenario + '.png')
          await page.locator('[data-conversation-content]:visible').last().screenshot({path, animations:'disabled'})
        }
        assert.equal(await page.locator('[data-chat-call-id]').count(), 0)
        await page.close()
        continue
      }
      if (mode === 'stop') {
        const stop = page.locator('[data-composer-card]').getByRole('button', { name: /^(停止生成|Stop generating)$/ }).first()
        await stop.waitFor()
        await firstSample
        if (queueCase) {
          await checkQueuedSend(page, editor, stop, mobile, stopRequests)
          await page.close()
          continue
        }
        if (!mobile) {
          await stop.click()
          await checkContinue(page, editor, mobile, stopRequests)
          await page.close()
          continue
        }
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
        assert.equal(await page.locator('[data-dsh-general-request-early], [data-turn-tail] [data-dsh-general-request-bytes]').count(), 0,
          'Stopping leaves no orphaned counter in the shared turn footer')
        await assertSeatAtFloor()
        assert.equal(await editor.isVisible(), true)
        await checkContinue(page, editor, mobile, stopRequests)
        const seat = page.locator('[data-conversation-content][data-content-phase="active"] [data-conversation-scroll] > [data-composer-seat]:visible')
        const matchesFloorRule = () => seat.evaluate(node => {
          const sheet = document.querySelector('style[data-dsh-general-composer-style]').sheet
          const media = [...sheet.cssRules].find(rule => rule.conditionText === '(pointer: coarse)')
          const floor = [...media.cssRules].find(rule => rule.style.getPropertyValue('inset-block-start'))
          return matchMedia(media.conditionText).matches && node.matches(floor.selectorText)
        })
        await seat.waitFor()
        assert.equal(await matchesFloorRule(), true, 'touch Chat keeps the sticky floor')
        await page.getByRole('tab', { name: /^(Trajectory|轨迹)$/i }).tap()
        await page.locator('[data-trajectory-scroll]:visible').waitFor()
        assert.equal(await matchesFloorRule(), false, 'Trajectory keeps the native seat')
        await page.close()
        continue
      }
      const label = page.locator('[data-dsh-general-request-bytes]').first()
      await label.waitFor()
      if (mode === 'mobile') assert.equal(await label.evaluate(node => getComputedStyle(node).animationName), 'none')
      assert.match(await label.innerText(), /^↓ (?:\d+ B|\d+(?:\.\d+) KB)$/)
      await page.locator('[data-conversation-content]').getByText('Fixture complete for ' + mode + '.', { exact: true }).last().waitFor({state:'attached'})
      // The reply appears before the turn settles and collapses its process rows.
      await page.locator('[data-composer-card]').getByRole('button', {name:/stop/i}).waitFor({state:'hidden'})
      const firstId = await page.evaluate(() => window.firstWireId)
      assert.ok(firstId, 'the live request was observed before settlement')
      const saved = page.locator('[data-dsh-general-request-bytes="settled"][data-dsh-general-request-id="' + firstId + '"]')
      const card = page.locator('[data-chat-call-id="toolu_receive_rate_' + mode + '"]')
      const turn = await card.first().evaluate(node => node.closest('[data-chat-turn]')?.getAttribute('data-chat-turn'))
      assert.ok(turn, 'the original tool belongs to a completed turn')
      const turnProcess = page.locator('button[data-turn-process="' + turn + '"]:visible').first()
      async function revealToolProcess() {
        // The reading can briefly look settled while DSH is still building the
        // completed turn's process section, so wait for that turn's control.
        await turnProcess.waitFor()
        if (await turnProcess.getAttribute('aria-expanded') === 'false') await turnProcess.click()
        const group = card.locator('xpath=ancestor::*[@data-step-process][1]')
        const disclosure = group.locator('button[data-process-activity][aria-expanded="false"]:visible').first()
        if (await disclosure.isVisible()) await disclosure.click()
      }
      await revealToolProcess()
      const trace = (await page.evaluate(() => window.rateTrace)).filter(entry => entry.value !== null)
      assert.equal(trace[0].value, '↓ 0 B')
      assert.ok(trace.length > 14, 'Numeric animation traverses intermediate frames even with reduced motion')
      const firstPositive = trace.find(entry => entry.value !== '↓ 0 B')
      const firstTarget = Number(trace[0].target?.split(' ')[0])
      const firstDisplay = Number(firstPositive.value.split(' ')[1]) * (firstPositive.value.endsWith(' KB') ? 1000 : 1)
      assert.ok(firstDisplay > 0 && firstDisplay < firstTarget / 4, 'The first increase approaches the target without jumping')
      const displayedBytes = value => Number(value.match(/([\d.]+) /)[1]) * (value.endsWith(' KB') ? 1000 : 1)
      const values = trace.map(entry => displayedBytes(entry.value))
      const drop = values.findIndex((rate, i) => i > 0 && rate < values[i - 1])
      assert.equal(drop, -1, mode + ': the readout never falls during slowdown, pause, or settlement: ' +
        JSON.stringify(trace.slice(Math.max(0, drop - 2), drop + 3)))
      if (mode === 'mobile') {
        assert.ok(mobileGap.to - mobileGap.from >= 1450)
        assert.ok(trace.every(entry => entry.time <= mobileGap.from + 1000 || entry.time >= mobileGap.to),
          'Once the last received bytes have animated in, no new values appear during the pause')
      }
      const content = await readFile(join(workspace, mode + '-rate.txt'), 'utf8')
      assert.equal(content.length, '中文输入 '.length * 256 * 15 + (mode === 'mobile' ? 6 * 64 : 0))
      const expected = expectedWire.get(mode)
      assert.ok(mode === 'mobile' ? expected < Buffer.byteLength(content) : expected > Buffer.byteLength(content),
        'The full HTTP response is counted before decompression')
      assert.ok(values.every(total => total <= expected), 'The animation never exceeds actual bytes')
      await saved.waitFor({ state: 'visible' }).catch(async error => {
        console.log(mode, 'missing settled reading', firstId, await page.evaluate(() => ({
          trace:window.rateTrace.slice(-6),
          readings:[...document.querySelectorAll('[data-dsh-general-request-bytes]')].map(node => ({
            id:node.dataset.dshGeneralRequestId, state:node.dataset.dshGeneralRequestBytes, text:node.textContent,
          })),
          rows:[...document.querySelectorAll('[data-chat-call-id]')].map(node => ({
            id:node.dataset.chatCallId, concealed:node.closest('[hidden], [inert], [data-turn-process-hidden="true"], [data-turn-process-inline="true"]')?.outerHTML.split('>')[0],
            rendered:node.getClientRects().length,
          })),
        })))
        throw error
      })
      assert.equal(await saved.count(), 1, 'The total stays with its original tool after completion')
      assert.equal(await saved.evaluate(node => getComputedStyle(node).animationName), 'none')
      const expectedText = '↓ ' + (expected < 1000 ? expected +' B' : (Math.floor(expected / 100) / 10).toFixed(1) + ' KB')
      await page.waitForFunction(({text,id}) => document.querySelector('[data-dsh-general-request-bytes][data-dsh-general-request-id="' + id + '"]')?.textContent === text, {text: expectedText, id: firstId}).catch(async error => {
        console.log(mode, expectedText, await saved.allTextContents())
        throw error
      })
      assert.equal(await saved.textContent(), expectedText)
      assert.equal(await saved.getAttribute('title'), expected + ' B', 'The exact total matches the complete HTTP body, before decompression')
      if (mode === 'mobile') {
        const thinking = page.locator('[data-dsh-general-output-tokens="reasoning"]')
        const answer = page.locator('[data-dsh-general-output-tokens="text"]')
        await thinking.waitFor({state: 'attached'})
        await answer.waitFor({state: 'attached'})
        await thinking.filter({hasText:/^≈530$/}).waitFor()
        await answer.filter({hasText:/^≈5$/}).waitFor()
        assert.equal(await answer.getAttribute('title'), 'Output tokens (model tokenizer)')
        const thinkingHeader = thinking.locator('..')
        const responseHeader = answer.locator('..')
        const request = (await thinkingHeader.isVisible() ? thinkingHeader : responseHeader)
          .locator('[data-dsh-general-request-bytes]')
        await request.waitFor({state:'attached'})
        assert.ok(await request.evaluate(node => {
          const header = node.parentElement.getBoundingClientRect()
          const number = node.getBoundingClientRect()
          return Math.abs(header.right - number.right) <= 2 && getComputedStyle(node).textAlign === 'end'
        }), 'The visible response counter is aligned to the right edge at phone width')
      }
      const tail = (await page.evaluate(() => window.rateTrace)).filter(entry => entry.value !== null)
      if (mode === 'desktop') assert.ok(tail.some(({value}) => value.endsWith(' B')) && tail.some(({value}) => value.endsWith(' KB')),
        'The display moves from bytes to kilobytes without a per-second unit')
      const totals = tail.map(entry => displayedBytes(entry.value))
      assert.ok(totals.every((total, i) => i === 0 || total >= totals[i - 1]), 'Settlement stays monotonic')
      const ownerOf = label => label.evaluate(node => {
        const assistant = node.closest('[data-chat-flow-kind="assistant-step"]')
        const tool = node.closest('[data-chat-call-id]')
        return tool?.getAttribute('data-chat-call-id') ?? assistant?.getAttribute('data-chat-node-key')
      })
      const originalOwner = await ownerOf(saved)
      assert.ok(originalOwner, 'The original reading has a native owner')
      const activeChat = page.locator('[data-conversation-content][data-conversation-session]:visible').first()
      const session = await activeChat.getAttribute('data-conversation-session')
      async function revealSidebarFor(target) {
        if (await target.isVisible()) return
        await page.locator('[data-sidebar-opener]:not([inert] *):visible').or(
          page.locator('[data-sidebar-toggle]:not([inert] *):visible'),
        ).first().click()
      }
      const newSession = page.getByRole('button', { name: 'New session', exact: true }).last()
      await revealSidebarFor(newSession)
      await newSession.click()
      await page.waitForFunction(id => document.querySelector('[data-conversation-content][data-conversation-session]')?.getAttribute('data-conversation-session') !== id, session)
      await saved.waitFor({state:'detached'})
      assert.equal(await page.locator('[data-dsh-general-request-bytes]:visible').count(), 0, 'Old counters do not follow into another session')
      const sessionRow = page.locator('[data-row-key="session:' + session + '"]')
      await revealSidebarFor(sessionRow)
      await sessionRow.click()
      await page.waitForFunction(id => document.querySelector('[data-conversation-content][data-conversation-session]')?.getAttribute('data-conversation-session') === id, session)
      await revealToolProcess()
      await saved.waitFor({state:'visible'})
      assert.equal(await ownerOf(saved), originalOwner, 'The reading returns to the same native owner')
      assert.equal(await page.locator('[data-dsh-general-request-early], [data-turn-tail] [data-dsh-general-request-bytes]').count(), 0,
        'Returning to a session does not stack previous readings at its footer')
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.locator('[data-conversation-content]').getByText('Fixture complete for ' + mode + '.', { exact: true }).last().waitFor({ state: 'attached' })
      await revealToolProcess()
      assert.equal(await page.locator('[data-dsh-general-request-bytes]').count(), 0, 'Reload clears the total')
      console.log(mode + ' WebKit regression passed')
      await page.close()
    }
  } finally {
    await browser?.close()
    if (server && server.exitCode == null) {
      server.kill('SIGTERM')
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
