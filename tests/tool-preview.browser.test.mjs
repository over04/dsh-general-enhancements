import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { devices, webkit } from 'playwright-core'

test('collapsed previews use only recorded output, follow native disclosure and stay in their session', async () => {
  const browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? {executablePath:resolve(process.env.BROWSER_EXECUTABLE)} : {})
  try {
    const page = await browser.newPage(devices['iPhone 13'])
    await page.setContent(`
      <main data-conversation-content data-conversation-session="left">
        <article data-chat-call-id="shared"><div><div data-sample="bash" data-variant="bash" data-state="ok" aria-expanded="false">Bash</div></div></article>
        <article data-chat-call-id="nested"><div data-variant="read" data-state="error"><div><header data-disclosure-header><button aria-expanded="false">Read</button></header></div></div></article>
        <article data-chat-call-id="no-output"><div data-variant="read" data-state="ok"><div><header data-disclosure-header><button aria-expanded="false">Read</button></header></div></div></article>
      </main>
      <main data-conversation-content data-conversation-session="right">
        <article data-chat-call-id="shared"><div><div data-sample="bash" data-variant="bash" data-state="ok" aria-expanded="false">Bash</div></div></article>
      </main>`)
    await page.evaluate(() => {
      const source = events => {
        const snapshot = { entries: events.map(event => ({ event })) }
        let update
        return { getSnapshot: () => snapshot, subscribe(listener) { update = listener; return () => { update = undefined } },
          append(event) {
            const entries = [{ event }]
            snapshot.entries.push(...entries)
            snapshot.change = { kind: 'append', entries }
            update()
          } }
      }
      const result = (callId, text) => ({ type: 'tool/result', data: {
        message: { source: { callId }, content: [{ type: 'text', text }] },
      } })
      const left = source([
        result('shared', 'one\r\ntwo\n\x1b[31mthree\x1b[0m\n<img src=x onerror=alert(1)>\n'),
        { type: 'tool/ptc-dispatch', data: { subCallId: 'nested', arguments: { input: 'private input' }, isError: true,
          content: [{ type: 'text', text: 'Traceback (most recent call last):\n  at test\nTypeError: useful\nextra' }] } },
        { type: 'tool/result', data: { message: { source: { callId: 'no-output' }, content: [{ type: 'image' }] } } },
      ])
      const right = source([result('shared', '(no output)')])
      window.__ModuleLoader__ = { load: ({ factory }) => {
        window.disposePreview = factory().mount({ binding(id) { return { eventSource: id === 'left' ? left : right } } })
      } }
      window.appendPreviewFixture = () => right.append(result('shared', 'session right'))
    })
    await page.addScriptTag({ path: fileURLToPath(new URL('../lib/client.toolpreview.js', import.meta.url)) })
    const selector = '[data-dsh-general-tool-preview]'
    const left = page.locator('[data-conversation-session="left"]')
    const right = page.locator('[data-conversation-session="right"]')
    const bash = left.locator('[data-chat-call-id="shared"]')
    await bash.locator(selector).waitFor()
    assert.deepEqual(await bash.locator(selector + ' > span').allTextContents(), ['two', 'three', '<img src=x onerror=alert(1)>'])
    assert.equal(await bash.locator(selector + ' img').count(), 0)
    assert.deepEqual(await left.locator('[data-chat-call-id="nested"] ' + selector + ' > span').allTextContents(), ['TypeError: useful'])
    assert.equal(await left.locator('[data-chat-call-id="no-output"] ' + selector).count(), 0)
    assert.equal(await right.locator(selector).count(), 0)

    await bash.locator('[data-sample="bash"]').evaluate(node => node.setAttribute('aria-expanded', 'true'))
    await bash.locator(selector).waitFor({ state: 'detached' })
    await bash.locator('[data-sample="bash"]').evaluate(node => node.setAttribute('aria-expanded', 'false'))
    await bash.locator(selector).waitFor()
    await page.evaluate(() => window.appendPreviewFixture())
    await right.locator(selector).waitFor()
    assert.equal(await right.locator(selector).textContent(), 'session right')
    assert.equal(await bash.locator(selector).count(), 1)

    await page.evaluate(() => window.disposePreview())
    assert.equal(await page.locator(selector).count(), 0)
  } finally {
    await browser.close()
  }
})
