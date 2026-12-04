import assert from 'node:assert/strict'
import {test} from 'node:test'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {devices, webkit} from 'playwright-core'

const bundle = fileURLToPath(new URL('../lib/client.js', import.meta.url))
const base = 'http://metrics.test'
const bytes = '[data-dsh-general-request-bytes]'
const marker = id => '[data-dsh-general-request-id="' + id + '"]'
const assistant = (step, part, id, body) => '<div id="' + id + '" data-chat-flow-kind="assistant-step" ' +
  'data-chat-node-key="14:assistant-step1:' + step + '" data-chat-group-part="' + part + '">' + body + '</div>'
const call = id => '<div data-chat-call-id="' + id + '"><div data-disclosure-header>' + id + '</div></div>'
const think = '<div data-variant="think"><div data-disclosure-header style="display:flex;justify-content:space-between"><span data-disclosure-row>Thinking</span></div></div>'
const step = (type, step, data = {}) => ({event:{type, data:{turn:1, step, ...data}}})
const frames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))

for (const layout of ['mobile','desktop']) test(layout + ': wire labels never leave their session and step', async () => {
  const browser = await webkit.launch(process.env.BROWSER_EXECUTABLE ? {executablePath:resolve(process.env.BROWSER_EXECUTABLE)} : {})
  try {
    const page = await browser.newPage(layout === 'mobile' ? devices['iPhone 13'] : {viewport:{width:1280,height:800}})
    const samples = new Map(Array.from({length:4}, (_, i) => ['alpha/' + (i+1), [{id:i+1, bytes:1000+i, ended:false}]]))
    samples.set('alpha/1', [{id:1, bytes:1300, sent:2720, ended:false, uploadEnded:true}])
    const output = {attempt:'live', reasoning:925, text:73, tools:[], finished:false, profile:'deepseek-v4'}
    samples.set('beta/1', [{id:21, bytes:900, ended:true}])
    await page.route(base + '/**', async route => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/model-wire')) {
        const key = url.searchParams.get('session') + '/' + url.searchParams.get('step')
        return route.fulfill({json:{samples:samples.get(key) ?? [], tokens:key === 'alpha/1' ? output : undefined}})
      }
      return route.fulfill({contentType:'text/html', body:'<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<main data-conversation-content data-conversation-session="alpha" data-content-phase="active"><div id="flow">' +
        assistant(1,'reasoning','thinking',think) + assistant(1,'response','answer','<p>First answer</p>') +
        assistant(9,'response','unrelated','<p>Other step</p>') +
        '</div><div data-turn-tail>' + assistant(4,'response','footer-lookalike','<p>Footer</p>') + call('first') +
        '</div><div data-chat-turn-spacer></div></main>' +
        '<main data-conversation-content data-conversation-session="beta" data-content-phase="settling">' +
        assistant(1,'response','beta-answer','<p>Another session with the same step key</p>') + '</main>'})
    })
    await page.goto(base)
    await page.evaluate(() => {
      let hidden = false
      Object.defineProperty(document, 'hidden', {get: () => hidden})
      window.setMetricsHidden = value => { hidden = value; document.dispatchEvent(new Event('visibilitychange')) }
      const sources = new Map(['alpha','beta'].map(id => {
        const listeners = new Set()
        let snapshot = {entries:[]}
        return [id, {
          getSnapshot:() => snapshot,
          subscribe(listener) {listeners.add(listener); return () => listeners.delete(listener)},
          append(entries) {
            snapshot = {entries:[...snapshot.entries,...entries],change:{kind:'append',entries}}
            listeners.forEach(listener => listener())
          },
        }]
      }))
      window.metricsAppend = (id, entries) => sources.get(id).append(entries)
      window.__ModuleLoader__ = {load({factory}) {
        factory(Object.assign(() => null, {async: async () => ({})})).apply({
          effect() {},
          inject(uses, apply) {
            if (uses[0] === 'sessions') apply({
              sessions:{binding:id => ({eventSource:sources.get(id)})},
              effect(mount, label) {if (label === 'dsh-general-model-metrics') mount()},
            })
          },
        })
      }}
    })
    await page.addScriptTag({path:bundle})
    const emit = (id, entries) => page.evaluate(([id, entries]) => window.metricsAppend(id, entries), [id,entries])
    const owns = (selector, id) => page.locator(selector).locator(bytes + marker(id)).waitFor({state:'visible'})
    const all = async expected => {
      await frames(page)
      const ids = await page.locator(bytes).evaluateAll(nodes => nodes.map(n => Number(n.dataset.dshGeneralRequestId)).sort((a,b)=>a-b))
      assert.deepEqual(ids, expected, 'Only readings with a native owner are in the DOM')
    }
    const responses = Promise.all([1,2,3,4].map(n => page.waitForResponse(response =>
      response.url().endsWith('session=alpha&turn=1&step=' + n))))
    await emit('alpha', [1,2,3,4].map(n => step('step/start', n)))
    await responses
    await owns('#thinking [data-disclosure-header]',1)
    const wire = await page.locator(bytes + marker(1)).elementHandle()
    const header = page.locator('#thinking [data-disclosure-header]')
    const count = header.locator('[data-dsh-general-output-tokens="reasoning"]')
    await count.waitFor()
    const uploaded = header.locator('[data-dsh-general-upload-bytes="settled"]')
    await uploaded.waitFor()
    await page.waitForFunction(() => {
      const node = document.querySelector('#thinking [data-dsh-general-output-tokens]')
      return node?.textContent === '≈925'
    })
    output.reasoning = 990
    await page.waitForFunction(() => {
      const text = document.querySelector('#thinking [data-dsh-general-output-tokens]')?.textContent
      const n = Number(text?.slice(1))
      return n > 925 && n < 990
    })
    await count.filter({hasText:/^≈990$/}).waitFor()
    const alignment = await header.evaluate(header => {
      const labels = ['[data-dsh-general-output-tokens]', '[data-dsh-general-upload-bytes]', '[data-dsh-general-request-bytes]']
      const rects = labels.map(selector => header.querySelector(selector).getBoundingClientRect())
      return {right: header.getBoundingClientRect().right - rects[2].right,
        gaps: rects.slice(1).map((rect, i) => rect.left - rects[i].right)}
    })
    assert.ok(Math.abs(alignment.right) <= 1 && alignment.gaps.every(gap => Math.abs(gap - 6) <= 1), JSON.stringify(alignment))
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await count.evaluate(n => getComputedStyle(n).animationName), 'none')
    await all([1]) // Includes three pending requests; the shared spacer and footer are never anchors.

    await emit('alpha', ['first','second'].map(id => step('assistant/live-chunk',3,{attemptId:'one',chunk:{type:'tool-call-delta',id}})))
    await page.locator('#flow').evaluate((flow, html) => flow.insertAdjacentHTML('beforeend',html), call('second'))
    await all([1]) // No jump to another tool or to a lookalike call in the footer.
    await page.locator('#flow').evaluate((flow, html) => flow.insertAdjacentHTML('beforeend',html), call('first') +
      assistant(2,'response','late-answer','<p>Second answer</p>'))
    await owns('#flow [data-chat-call-id="first"] [data-disclosure-header]',3)
    await owns('#late-answer > [data-dsh-general-request-meta]',2)
    await all([1,2,3])
    await page.locator('#flow [data-chat-call-id="first"]').evaluate(node => node.setAttribute('hidden',''))
    await page.locator('#thinking').evaluate(node => node.setAttribute('data-chat-motion','collapse'))
    await owns('#answer > [data-dsh-general-request-meta]',1)
    assert.equal(await wire.evaluate((node, selector) => node === document.querySelector(selector), bytes + marker(1)), true,
      'the running request moves the existing reading, rather than replacing it')
    await all([1,2])
    await page.locator('#flow [data-chat-call-id="first"]').evaluate(node => node.removeAttribute('hidden'))
    await page.locator('#thinking').evaluate(node => node.removeAttribute('data-chat-motion'))
    await owns('#thinking [data-disclosure-header]',1)
    await all([1,2,3])
    await page.locator('#flow').evaluate((flow, html) => flow.insertAdjacentHTML('beforeend', '<div id="duplicate" hidden>' + html + '</div>'), call('first'))
    await all([1,2,3]) // The native hidden copy must not disqualify a visible original.
    await page.locator('#duplicate').evaluate(node => { node.hidden = false; node.dataset.chatTurn = '9' })
    await all([1,2,3]) // A visible row with the same call id in another turn is not an owner.
    await page.locator('#duplicate').evaluate(node => { node.dataset.chatTurn = '1' })
    await page.locator('#flow [data-chat-call-id="first"]').first().evaluate(node => { node.dataset.chatTurn = '1' })
    await all([1,2]) // Genuinely ambiguous visible rows must not borrow a reading.
    await page.locator('#duplicate').evaluate(node => node.remove())
    await owns('#flow [data-chat-call-id="first"] [data-disclosure-header]',3)
    await page.locator('#late-answer > p').evaluate(node => node.remove())
    await all([1,3]) // The plugin's previous meta row cannot keep an empty response alive.
    await emit('alpha', [step('tool/call',3,{callId:'committed-first'}), step('tool/call',3,{callId:'second'})])
    await page.locator('#flow [data-chat-call-id="first"]').evaluate(node => { node.dataset.chatCallId = 'committed-first' })
    await owns('#flow [data-chat-call-id="committed-first"] [data-disclosure-header]',3)
    await all([1,3]) // A committed call can replace its draft ID, but the next call must not steal it.

    await page.evaluate(() => window.setMetricsHidden(true))
    await all([])
    samples.set('alpha/1', [{id:1, bytes:2300, ended:true}])
    samples.set('alpha/4', [{id:4, bytes:1400, ended:true}])
    await emit('alpha', [step('tool/call',4,{callId:'while-away'}), ...[1,2,3,4].map(n => step('step/end',n))])
    await page.locator('#flow').evaluate((flow, html) => {flow.innerHTML = html},
      assistant(1,'reasoning','restored',think) + assistant(9,'response','unrelated','<p>Other step</p>') +
      '<div id="restored-tool" data-chat-turn="9">' + call('while-away') + '</div>')
    await page.evaluate(() => window.setMetricsHidden(false))
    await owns('#restored [data-disclosure-header]',1)
    await page.locator(marker(1) + '[data-dsh-general-request-bytes="settled"][title="2300 B"]').waitFor()
    await all([1]) // A recycled tool row from a different turn cannot claim the reading.
    await page.locator('#restored-tool').evaluate(node => { node.dataset.chatTurn = '1' })
    await owns('#restored-tool [data-disclosure-header]',4)
    await all([1,4]) // The call committed while away is recovered from its original step.

    const switchChat = id => page.locator('[data-conversation-session]').evaluateAll((chats, id) => {
      for (const chat of chats) chat.dataset.contentPhase = chat.dataset.conversationSession === id ? 'active' : 'settling'
    }, id)
    await switchChat('beta')
    await all([])
    await emit('beta',[step('step/start',1)])
    await owns('#beta-answer > [data-dsh-general-request-meta]',21)
    await all([21])
    samples.set('beta/1', [...samples.get('beta/1'), {id:22, bytes:910, ended:true}])
    await emit('beta',[step('llm/retry',1)])
    await owns('#beta-answer > [data-dsh-general-request-meta]',22)
    await all([22]) // Retrying the same native step replaces the readout instead of stacking it.
    await switchChat('alpha')
    await owns('#restored [data-disclosure-header]',1)
    await owns('#restored-tool [data-disclosure-header]',4)
    await all([1,4])
    await page.locator('#restored').evaluate(node => { node.dataset.chatNodeKey = '14:assistant-step1:9' })
    await all([4]) // The same DOM element reused for a different step must lose the old reading.
  } finally {
    await browser.close()
  }
})