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
  const page = await browser.newPage(mode === 'mobile' ? devices['iPhone 13'] : {})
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

for (const mode of ['desktop', 'mobile']) test(mode + ': interrupt survives poll failures and remounts of running batches', async t => {
  const posts = []
  let getStatus = 200
  let rows = [...one(), ...one('second')]
  const page = await fixture(t, mode, chat('active', call('first', ptc) + call('second', normal) + dock) +
    chat('other', call('first', normal), 'settling'), (route, session) => {
    if (route.request().method() === 'GET') return reply(route, session === 'active' ? rows : [], getStatus)
    posts.push(route.request().postDataJSON())
    rows = rows.map(row => ({...row, pending:true}))
    return reply(route, {state:'stopping'}, 202)
  })
  const root = page.locator('[data-conversation-session="active"]')
  const button = root.locator(marker)
  const header = root.locator('[data-program-call] > [data-disclosure-header]')
  await header.locator(marker).waitFor()
  const identity = await button.elementHandle()
  assert.equal(await page.locator(marker).count(), 1)
  getStatus = 503
  await page.waitForResponse(r => r.url().includes('tool-interrupt') && r.status() === 503)
  assert.ok(await button.isVisible())
  await header.evaluate(node => node.replaceWith(node.cloneNode(false)))
  await header.locator(marker).waitFor()
  assert.equal(await identity.evaluate((node, marker) => node === document.querySelector(marker), marker), true)
  await root.locator('[data-chat-call-id="first"]').evaluate(node => { node.hidden = true })
  await root.locator('[data-chat-call-id="second"] ' + marker).waitFor()
  await root.locator('[data-chat-call-id="second"]').evaluate(node => { node.hidden = true })
  const fallback = root.locator('[data-composer-dock] ' + marker)
  await fallback.waitFor()
  assert.equal(await page.locator(marker).count(), 1)
  await (mode === 'mobile' ? fallback.tap() : fallback.click())
  assert.deepEqual(posts, [{session:'active', batch:'a'}])
  await page.waitForFunction(marker => document.querySelector(marker)?.disabled, marker)
  getStatus = 200
  rows = []
  await button.waitFor({state:'detached'})
  assert.equal(await root.locator('[data-dsh-general-interrupt-seat]').count(), 0)
  await page.evaluate(() => window.unmountTest())
})


for (const mode of ['desktop', 'mobile']) test(mode + ': clipped, recycled and offscreen controls stay tappable', async t => {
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
  const button = page.locator(marker)
  const dockButton = page.locator('[data-composer-dock] ' + marker)
  const floatingButton = page.locator(seat.replace(']', '="floating"]') + ' ' + marker)
  await header.locator(marker).waitFor()
  await header.locator(marker).evaluate(node => node.remove())
  await header.locator(marker).waitFor()
  await header.evaluate(node => {
    node.parentElement.style.cssText = 'width:40px;overflow:hidden'
    node.style.width = '200px'
  })
  await dockButton.waitFor()
  await header.evaluate(node => { node.removeAttribute('style'); node.parentElement.removeAttribute('style') })
  await header.locator(marker).waitFor()
  await header.evaluate(node => { node.parentElement.style.opacity = '0' })
  await dockButton.waitFor()
  await header.evaluate(node => { node.parentElement.removeAttribute('style') })
  await header.locator(marker).waitFor()
  await page.locator('#scroller').evaluate(node => { node.scrollTop = 250 })
  await dockButton.waitFor()
  await page.locator('[data-composer-dock]').evaluate(node => { node.style.display = 'none' })
  await floatingButton.waitFor()
  const box = await floatingButton.boundingBox()
  assert.ok(box && box.height >= 36 && box.width >= 36)
  assert.equal(await button.count(), 1)
  await (mode === 'mobile' ? floatingButton.tap() : floatingButton.click())
  assert.deepEqual(posts, [{session:'active', batch:'a'}])
  await button.waitFor({state:'detached'})
  assert.equal(await page.locator(seat).count(), 0)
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
    await page.locator('[data-conversation-session="fast"]').evaluate(chat => {
      chat.hidden = false
      chat.querySelector('[data-chat-call-id]').remove()
    })
    await page.locator('[data-conversation-session="fast"] [data-composer-dock] ' + marker).waitFor()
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
