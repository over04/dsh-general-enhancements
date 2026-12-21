import assert from 'node:assert/strict'
import {test} from 'node:test'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {devices, webkit} from 'playwright-core'

const bundle = fileURLToPath(new URL('../lib/client.js', import.meta.url))
const marker = '[data-dsh-general-interrupt]'
const base = 'http://interrupt.test'
const ptc = '<div data-program-call data-state="running"><div data-disclosure-header><span data-disclosure-row>Run code</span></div>' +
  '<div data-subcalls><div data-tool="bash" data-state="running"><div data-disclosure-header>Child</div></div></div></div>'
const normal = '<div data-tool="bash" data-state="running"><div data-disclosure-header><span data-disclosure-row>Bash</span></div></div>'
const chat = (id, html, phase = 'active') => '<main data-conversation-content data-conversation-session="' + id +
  '" data-content-phase="' + phase + '">' + html + '</main>'
const call = (id, html) => '<div data-chat-call-id="' + id + '">' + html + '</div>'
const dock = '<div data-composer-dock>Composer dock</div>'
const pageHtml = '<meta name="viewport" content="width=device-width,initial-scale=1">'
const seat = '[data-dsh-general-interrupt-seat]'

async function fixture(t, mode, html, api) {
  const browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? {executablePath:resolve(process.env.BROWSER_EXECUTABLE)} : {})
  t.after(() => browser.close())
  const page = await browser.newPage({...(mode === 'mobile' ? devices['iPhone 13'] : {}), locale:'en-US'})
  page.setDefaultTimeout(5000)
  await page.route(base + '/**', route => {
    const url = new URL(route.request().url())
    return url.pathname.endsWith('/tool-interrupt') ? api(route, url.searchParams.get('session'))
      : route.fulfill({contentType:'text/html', body:pageHtml + html})
  })
  await page.goto(base)
  await page.evaluate(() => {
    window.__ModuleLoader__ = {load({factory}) {factory().apply({
      effect(mount,label) { if (label === 'dsh-general-tool-interrupt-controls') window.unmountTest = mount() },
      inject() {},
    })}}
  })
  await page.addScriptTag({path:bundle})
  return page
}

function reply(route, rows, status = 200) { return route.fulfill({status, json:rows}) }
function one(call = 'first', batch = 'a', pending = false) {return [{call, batch, pending}]}

async function layout(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

for (const mode of ['desktop', 'mobile']) test(mode + ': Bash keeps timing and interrupt beside the title and token count', async t => {
  const title = '<span style="min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">' +
    '推送 dev 分支并核验远程提交哈希'.repeat(5) + '</span>'
  const card = '<div data-sample="bash" data-state="running" style="display:flex;flex-direction:column">' +
    '<div style="display:flex;flex-direction:column;width:100%"><div data-disclosure-header>' +
    '<div data-disclosure-row style="display:flex;height:24px">' + title + '</div></div>' +
    '<div id="terminal" hidden>output</div></div></div>'
  const page = await fixture(t, mode, chat('active', call('first', card)), route => reply(route, one()))
  await page.route(base + '/api/dsh-general-enhancements/tool-deadline*', route =>
    reply(route, [{callId:'first', startedAt:Date.now() - 1000, timeoutMs:45000}]))
  await page.route(base + '/api/dsh-general-enhancements/model-wire*', route => reply(route, {
    samples:[], tokens:{attempt:'1', reasoning:0, text:0, tools:[{call:'first', count:149}], finished:true},
  }))
  await page.evaluate(() => {
    document.documentElement.lang = 'zh-CN'
    const entries = ['step/start','tool/call'].map(type => ({event:{type, time:Date.now() - 1000,
      data:{turn:1, step:1, callId:'first'}}}))
    const eventSource = {getSnapshot:() => ({entries}), subscribe:() => () => {}}
    const sessions = {binding:() => ({eventSource})}
    window.__ModuleLoader__ = {load({chunk, factory}) {
      if (chunk) return factory().mount(sessions)
      factory().apply({effect() {}, inject(uses, apply) {
        if (uses[0] === 'sessions') apply({sessions, effect(mount, name) {
          if (name === 'dsh-general-model-metrics') mount()
        }})
      }})
    }}
  })
  await page.addScriptTag({path:bundle})
  await page.addScriptTag({path:fileURLToPath(new URL('../lib/client.toolduration.js', import.meta.url))})
  const button = page.locator(marker)
  const timing = page.locator('[data-dsh-general-tool-duration]')
  const tokens = page.locator('[data-dsh-general-metric-rail]')
  async function checkRow(selector) {
    const row = page.locator(selector)
    await timing.filter({hasText:'45秒'}).waitFor()
    await tokens.filter({hasText:'≈149'}).waitFor()
    await button.waitFor()
    await layout(page)
    const [header, rail, elapsed, stop] = await Promise.all([row,tokens,timing,button].map(node => node.boundingBox()))
    assert.equal(await row.locator(':scope > ' + marker).count(), 1, 'interrupt belongs to the horizontal header')
    assert.equal(await row.locator(':scope > [data-dsh-general-tool-duration]').count(), 1)
    for (const box of [rail, elapsed, stop]) {
      assert.ok(Math.abs(box.y + box.height / 2 - header.y - header.height / 2) < 2)
    }
    assert.ok(rail.x + rail.width <= elapsed.x + 1 && elapsed.x + elapsed.width <= stop.x + 1)
    assert.ok(Math.abs(stop.x + stop.width - header.x - header.width) < 2)
  }
  await checkRow('[data-disclosure-header]')
  await page.locator('#terminal').evaluate(node => { node.hidden = false })
  await checkRow('[data-disclosure-header]')
  // DSH 0.2 uses the sample itself as its horizontal heading.
  await page.locator('[data-chat-call-id]').evaluate((node, title) => {
    node.innerHTML = '<div data-sample="bash" data-state="running">' + title + '</div>'
  }, title)
  await checkRow('[data-sample]')
})

for (const mode of ['desktop', 'mobile']) test(mode + ': the same outer call owns the button until it leaves the batch', async t => {
  const posts = []
  let getStatus = 200
  let rows = [...one(), ...one('second')]
  const page = await fixture(t, mode, chat('active', call('first', normal) + call('second', ptc) + dock) +
    chat('other', call('first', normal), 'settling'), (route, session) => {
    if (route.request().method() === 'GET') return reply(route, session === 'active' ? rows : [], getStatus)
    posts.push(route.request().postDataJSON())
    rows = rows.map(row => ({...row, pending:true}))
    return reply(route, {state:'stopping'}, 202)
  })
  const root = page.locator('[data-conversation-session="active"]')
  const button = root.locator(marker)
  const header = root.locator('[data-chat-call-id="first"] [data-disclosure-header]')
  const second = root.locator('[data-chat-call-id="second"] [data-program-call] > [data-disclosure-header]')
  await header.locator(marker).waitFor()
  const identity = await button.elementHandle()
  assert.equal(await page.locator(marker).count(), 1)
  getStatus = 503
  await page.waitForResponse(r => r.url().includes('tool-interrupt') && r.status() === 503)
  assert.ok(await button.isVisible())
  await header.evaluate(node => node.replaceWith(node.cloneNode(false)))
  await header.locator(marker).waitFor()
  assert.equal(await identity.evaluate((node, marker) => node === document.querySelector(marker), marker), true)
  await header.evaluate(node => { node.hidden = true })
  await layout(page)
  assert.equal(await header.locator(marker).count(), 1, 'a hidden heading keeps ownership')
  assert.equal(await header.locator(marker).isVisible(), false, 'mounting a button does not override native hidden state')
  await header.evaluate(node => {
    window.interruptTestHeading = node.cloneNode(false)
    window.interruptTestHeading.hidden = false
    node.remove()
  })
  await layout(page)
  assert.equal(await page.locator(marker).count(), 0, 'a missing heading never borrows another mount point')
  await root.locator('[data-chat-call-id="first"] [data-tool]').evaluate(node => node.append(window.interruptTestHeading))
  await header.locator(marker).waitFor()
  assert.equal(await identity.evaluate((node, marker) => node === document.querySelector(marker), marker), true)
  getStatus = 200
  rows = one('second')
  const successor = second.locator(marker)
  await successor.waitFor()
  assert.equal(await page.locator(marker).count(), 1)
  assert.equal(await root.locator('[data-subcalls] ' + marker).count(), 0)
  await (mode === 'mobile' ? successor.tap() : successor.click())
  assert.deepEqual(posts, [{session:'active', batch:'a'}])
  await page.waitForFunction(marker => document.querySelector(marker)?.disabled, marker)
  getStatus = 200
  rows = []
  await button.waitFor({state:'detached'})
  assert.equal(await root.locator('[data-dsh-general-interrupt-seat]').count(), 0)
  await page.evaluate(() => window.unmountTest())
})


for (const mode of ['desktop', 'mobile']) test(mode + ': a narrow, covered or offscreen run_code keeps its own heading', async t => {
  const posts = []
  let stopped = false
  const page = await fixture(t, mode, chat('active',
    '<div id="scroller" style="height:90px;overflow:auto">' + call('first', ptc) + '<div style="height:600px"></div></div>' + dock),
  route => {
    if (route.request().method() === 'GET') return reply(route, stopped ? [] : one())
    posts.push(route.request().postDataJSON())
    stopped = true
    return reply(route, {state:'stopping'}, 202)
  })
  const header = page.locator('[data-program-call] > [data-disclosure-header]')
  const button = header.locator(marker)
  async function assertHeadingOnly() {
    await layout(page)
    assert.equal(await button.count(), 1)
    assert.equal(await page.locator(marker).count(), 1)
    assert.equal(await page.locator(seat).count(), 0)
  }
  await button.waitFor()
  await button.evaluate(node => node.remove())
  await button.waitFor()
  await page.locator('[data-subcalls]').evaluate(node => { node.hidden = true })
  await assertHeadingOnly()
  await header.evaluate(node => {
    node.style.cssText = 'width:160px;overflow:hidden'
    const title = node.querySelector('[data-disclosure-row]')
    title.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
    title.textContent = 'A very long title that must not push the interrupt button outside the card'
    const metrics = document.createElement('span')
    metrics.setAttribute('data-dsh-general-tool-duration', '')
    metrics.style.whiteSpace = 'nowrap'
    metrics.textContent = 'Long secondary metric that also needs to fit'
    node.append(metrics)
  })
  await assertHeadingOnly()
  const headingBox = await header.boundingBox()
  const buttonBox = await button.boundingBox()
  assert.ok(Math.abs(buttonBox.x + buttonBox.width - headingBox.x - headingBox.width) < 2)
  const hit = () => button.evaluate(el => {
    const {x,y,width,height} = el.getBoundingClientRect()
    return document.elementFromPoint(x + width / 2, y + height / 2)
      ?.closest('[data-dsh-general-interrupt], #cover')?.id
  })
  assert.equal(await hit(), '', 'the button remains clickable in a narrow heading')
  await button.evaluate(el => {
    const {x,y,width,height} = el.getBoundingClientRect()
    const cover = document.createElement('div')
    cover.id = 'cover'
    cover.style.cssText = 'position:fixed;z-index:10;left:' + x + 'px;top:' + y + 'px;width:' + width + 'px;height:' + height + 'px'
    document.body.append(cover)
  })
  await assertHeadingOnly()
  assert.equal(await hit(), 'cover', 'the button stays mounted even when another element intercepts clicks')
  await page.locator('#cover').evaluate(node => node.remove())
  await page.locator('#scroller').evaluate(node => { node.scrollTop = 250 })
  await assertHeadingOnly()
  assert.equal(await hit(), undefined)
  await page.locator('#scroller').evaluate(node => { node.scrollTop = 0 })
  await (mode === 'mobile' ? button.tap() : button.click())
  assert.deepEqual(posts, [{session:'active', batch:'a'}])
  await button.waitFor({state:'detached'})
})

test('interrupt survives a long outage, an invalid response and a background/return transition', async t => {
  let state = 'running'
  const page = await fixture(t, 'mobile', chat('active', call('first', normal) + dock),
    route => state === 'network' ? route.abort('failed') : state === 'malformed' ? reply(route, {unexpected:true})
      : state === 'gateway' ? reply(route, {}, 503) : reply(route, state === 'running' ? one() : []))
  await page.clock.install()
  const button = page.locator(marker)
  await button.waitFor()
  const gatewayFailure = page.waitForResponse(r => r.url().includes('tool-interrupt') && r.status() === 503)
  state = 'gateway'
  await page.clock.fastForward(6500)
  await gatewayFailure
  await page.clock.runFor(150)
  assert.ok(await button.isVisible(), 'multiple seconds since the last confirmed batch must not expire the button')
  state = 'malformed'
  await page.clock.runFor(700)
  assert.ok(await button.isVisible())
  state = 'network'
  await page.clock.runFor(700)
  assert.ok(await button.isVisible())
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable:true, value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(25_000)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable:true, value:false})
    document.querySelector('main').dataset.contentPhase = 'settling'
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.runFor(650)
  assert.ok(await button.isVisible())
  state = 'finished'
  await button.waitFor({state:'detached'})
  await page.evaluate(() => window.unmountTest())
  assert.equal(await page.locator(seat).count(), 0)
})

test('visible conversations poll independently and only their own matching batches are shown', async t => {
  const requested = []
  let completeSlow
  const waitSlow = new Promise(resolve => { completeSlow = resolve })
  const page = await fixture(t, 'desktop', chat('slow', dock) + chat('fast', call('first', normal) + dock) +
    chat('transitioning', call('first', normal), 'settling'), async (route, id) => {
    requested.push(id)
    if (id === 'slow') await waitSlow
    await reply(route, id === 'fast' ? one('first', 'fast-batch') : []).catch(() => {})
  })
  try {
    await page.locator('[data-conversation-session="fast"] ' + marker).waitFor({timeout:1500})
    assert.ok(requested.includes('slow'))
    assert.ok(!requested.includes('transitioning'))
    await page.locator('[data-conversation-session="fast"]').evaluate(chat => { chat.hidden = true })
    await page.locator(marker).waitFor({state:'detached'})
    const fast = page.locator('[data-conversation-session="fast"]')
    await fast.evaluate(chat => {
      chat.hidden = false
      window.interruptTestCall = chat.querySelector('[data-chat-call-id]')
      window.interruptTestCall.remove()
    })
    await layout(page)
    assert.equal(await page.locator(marker).count(), 0)
    await fast.evaluate(chat => chat.prepend(window.interruptTestCall))
    await fast.locator('[data-disclosure-header] > ' + marker).waitFor()
  } finally { completeSlow() }
})

test('a failed stop is retryable and a stale poll cannot resurrect a finished batch', async t => {
  let attempts = 0
  let finished = false
  let releaseOld
  let oldPending
  const oldArrived = new Promise(resolve => { oldPending = resolve })
  const waitOld = new Promise(resolve => { releaseOld = resolve })
  const page = await fixture(t, 'desktop', chat('active', call('first', normal) + dock), async route => {
    if (route.request().method() === 'POST') {
      attempts++
      if (attempts === 1) return reply(route, {state:'not-stopped'}, 503)
      finished = true
      return reply(route, {state:'finished'}, 409)
    }
    if (attempts === 1 && !finished) {
      oldPending()
      await waitOld
      return reply(route, one()).catch(() => {})
    }
    return reply(route, finished ? [] : one())
  })
  try {
    await page.clock.install()
    await page.getByRole('button',{name:'Interrupt',exact:true}).click()
    await oldArrived
    await page.getByRole('button',{name:'Retry interrupt'}).click()
    const button = page.locator(marker)
    await button.waitFor({state:'detached'})
    releaseOld()
    await page.clock.runFor(650)
    assert.equal(await button.count(), 0)
    assert.equal(attempts, 2)
  } finally { releaseOld() }
})
