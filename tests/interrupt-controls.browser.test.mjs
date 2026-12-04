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

for (const mode of ['desktop', 'mobile']) test(mode + ': interrupt survives poll failures and remounts of running batches', async () => {
  const browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? {executablePath:resolve(process.env.BROWSER_EXECUTABLE)} : {})
  try {
    const page = await browser.newPage(mode === 'mobile' ? devices['iPhone 13'] : {})
    const posts = []
    let getStatus = 200
    let rows = [{call:'first', batch:'a', pending:false}, {call:'second', batch:'a', pending:false}]
    await page.route(base + '/**', async route => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/tool-interrupt')) {
        if (route.request().method() === 'POST') {
          posts.push(route.request().postDataJSON())
          rows = rows.map(row => ({...row, pending:true}))
          return route.fulfill({status:202, json:{state:'stopping'}})
        }
        return route.fulfill({status:getStatus, json:url.searchParams.get('session') === 'active' ? rows : []})
      }
      return route.fulfill({contentType:'text/html', body:'<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<main data-conversation-content data-conversation-session="active" data-content-phase="active">' +
        '<div data-chat-call-id="first">' + ptc + '</div><div data-chat-call-id="second">' + normal + '</div>' +
        '<div data-composer-dock>Composer dock</div></main>' +
        '<main data-conversation-content data-conversation-session="other" data-content-phase="settling">' +
        '<div data-chat-call-id="first">' + normal + '</div></main>'})
    })
    await page.goto(base)
    await page.evaluate(() => {
      window.__ModuleLoader__ = {load({factory}) {factory().apply({
        effect(mount,label) { if (label === 'dsh-general-tool-interrupt-controls') window.unmountTest = mount() },
        inject() {},
      })}}
    })
    await page.addScriptTag({path:bundle})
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
  } finally {
    await browser.close()
  }
})
