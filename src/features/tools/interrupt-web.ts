import {activeConversations, callSelector, chatKey, chatSelector, disclosureSelector, inTranscript, visible} from '../../web/conversation.js'

interface InterruptRow {call: string; batch: string; pending: boolean}
interface Session {
  id: string
  rows: InterruptRow[]
  owners: Map<string, string>
  active: boolean
  timer: number | undefined
  due: number
  request: AbortController | undefined
}
function interruptRows(value: unknown): InterruptRow[] | undefined {
  if (!Array.isArray(value)) return
  const rows = value.filter((row: unknown): row is InterruptRow => typeof row === 'object' && row !== null &&
    'call' in row && typeof row.call === 'string' && 'batch' in row && typeof row.batch === 'string' &&
    'pending' in row && typeof row.pending === 'boolean')
  return rows.length === value.length ? rows : undefined
}

export function mountInterruptControls() {
  const marker = 'data-dsh-general-interrupt'
  const toolSelector = ':is([data-program-call], [data-tool], [data-sample])'
  const headingSelector = disclosureSelector + ', [data-sample]'
  const subcallSelector = '[data-current-subcall], [data-subcalls]'
  const controls = new Map<Session, Map<string, ReturnType<typeof control>>>()
  const sessions = new Map<string, Session>()
  const posts = new Set<AbortController>()
  const style = document.createElement('style')
  style.textContent = `
    [${marker}] {
      appearance: none; box-sizing: border-box; display: inline-flex; align-items: center;
      justify-content: center; gap: 4px; flex: none; order: 3; margin-inline-start: auto;
      min-block-size: 24px; padding: 0 6px; border: 0; border-radius: var(--dsw-radius-sm, 6px);
      font: inherit; font-size: var(--dsh-content-font-size-secondary, 13px);
      line-height: 1; white-space: nowrap; color: var(--dsw-alias-label-secondary, CanvasText);
      background: transparent; cursor: pointer; touch-action: manipulation;
    }
    [${marker}]::before {
      content: ''; box-sizing: border-box; inline-size: 8px; block-size: 8px;
      border: 1px solid currentColor; border-radius: 2px;
    }
    @media (hover: hover) {
      [${marker}]:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, ButtonFace); }
    }
    [${marker}]:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active, ButtonFace); }
    [${marker}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
    [${marker}]:disabled { opacity: .5; cursor: default; }
    :is([data-disclosure-header], [data-sample]):not([hidden]):has(> [${marker}]) { display: flex; align-items: center; }
    [data-disclosure-header]:has(> [${marker}]) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
    :is([data-disclosure-header], [data-sample]):has(> [${marker}]) >
        :is([data-dsh-general-metric-rail], [data-dsh-general-tool-duration]) {
      flex-shrink: 1; min-inline-size: 0; overflow: hidden; text-overflow: ellipsis;
    }
  `
  document.head.append(style)
  const url = () => new URL('api/dsh-general-enhancements/tool-interrupt', document.baseURI)
  const zh = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh')
  let frame: number | undefined
  let dead = false

  function conversations() {
    const chats = activeConversations()
    if (!chats.size && !document.hidden) {
      // During the initial/return transition, the visible conversation already
      // has a session ID, even when its composer and transcript are still hidden.
      for (const chat of document.querySelectorAll(chatSelector)) {
        const id = chat.getAttribute(chatKey)
        if (id && !chats.has(id) && visible(chat)) chats.set(id, chat)
      }
    }
    return chats
  }

  function toolHeadings(chat: Element, running: Set<string>) {
    const headings = new Map<string, Element>()
    if (!running.size) return headings
    for (const root of chat.querySelectorAll(callSelector)) {
      const call = root.getAttribute('data-chat-call-id')
      if (!call || !running.has(call) || headings.has(call) || !inTranscript(root, chat) || root.closest(subcallSelector)) continue
      // Native tool renderings share an outer call ID, including run_code. A
      // compact sample row is its own heading; child calls never own this action.
      const heading = root.matches('[data-sample]') ? root : [...root.querySelectorAll(headingSelector)].find(node =>
        node.closest(callSelector) === root && node.closest(toolSelector)?.closest(callSelector) === root && !node.closest(subcallSelector))
      if (heading) headings.set(call, heading)
    }
    return headings
  }

  function place(button: HTMLButtonElement, heading: Element | undefined) {
    if (!heading) button.remove()
    else if (button.parentElement !== heading) {
      const focused = document.activeElement === button
      heading.append(button)
      if (focused) button.focus({preventScroll:true})
    }
  }

  function control(state: Session, batch: string) {
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute(marker, '')
    let posting = false
    let pending = false
    let failed = false
    function paint() {
      button.disabled = posting || pending
      const label = button.disabled ? (zh() ? '终止中…' : 'Interrupting…')
        : failed ? (zh() ? '终止失败，重试' : 'Retry interrupt')
        : (zh() ? '终止' : 'Interrupt')
      if (button.textContent !== label) button.textContent = label
      if (button.title !== label) button.title = label
    }
    button.addEventListener('keydown', event => event.stopPropagation())
    button.addEventListener('click', async event => {
      event.preventDefault()
      event.stopPropagation()
      if (button.disabled || !state.active || dead) return
      posting = true
      failed = false
      paint()
      const request = new AbortController()
      posts.add(request)
      const timeout = window.setTimeout(() => request.abort(), 12_000)
      try {
        const response = await fetch(url(), {method:'POST', cache:'no-store', signal:request.signal,
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({session:state.id,batch})})
        if (response.status === 409) state.rows = state.rows.filter(row => row.batch !== batch)
        else if (response.ok) {
          pending = true
          state.rows = state.rows.map(row => row.batch === batch ? {...row, pending:true} : row)
        } else {
          failed = true
          if (response.status === 503) {
            pending = false
            state.rows = state.rows.map(row => row.batch === batch ? {...row, pending:false} : row)
          }
        }
      } catch { failed = true }
      finally {
        window.clearTimeout(timeout)
        posts.delete(request)
        posting = false
        if (!dead) {
          paint()
          // Discard a poll started before the stop reply, then revalidate.
          clearPoll(state)
          schedule(state, 0)
          renderSoon()
        }
      }
    })
    return {button, update(next: boolean) { pending = next; paint() }}
  }

  function clearPoll(state: Session) {
    window.clearTimeout(state.timer)
    state.timer = undefined
    state.due = Infinity
    state.request?.abort()
    state.request = undefined
  }

  function schedule(state: Session, delay: number) {
    if (dead || !state.active || document.hidden || state.request) return
    const due = performance.now() + delay
    if (state.due <= due) return
    window.clearTimeout(state.timer)
    state.due = due
    state.timer = window.setTimeout(() => { void poll(state) }, delay)
  }

  async function poll(state: Session) {
    state.timer = undefined
    state.due = Infinity
    if (dead || !state.active || document.hidden) return
    const request = state.request = new AbortController()
    const timeout = window.setTimeout(() => request.abort(), 2500)
    try {
      const endpoint = url()
      endpoint.searchParams.set('session', state.id)
      const result = await fetch(endpoint, {cache:'no-store', signal:request.signal})
      const rows = result.ok ? interruptRows(await result.json())
        : [401,403,404].includes(result.status) ? [] : undefined
      if (rows && state.request === request && !request.signal.aborted) state.rows = rows
    } catch { /* A transport failure does not settle a running tool. */ }
    finally {
      window.clearTimeout(timeout)
      if (state.request === request) {
        state.request = undefined
        renderSoon()
        schedule(state, state.rows.length ? 400 : 1000)
      }
    }
  }

  function render() {
    frame = undefined
    if (dead || document.hidden) return
    const chats = conversations()
    for (const [id, state] of sessions) if (!chats.has(id)) {
      state.active = false
      clearPoll(state)
      for (const entry of controls.get(state)?.values() ?? []) entry.button.remove()
      controls.delete(state)
      if (!state.rows.length) sessions.delete(id)
    }
    for (const [id, chat] of chats) {
      let state = sessions.get(id)
      if (!state) sessions.set(id, state = {id, rows:[], owners:new Map(), active:false, timer:undefined, due:Infinity, request:undefined})
      if (!state.active) {
        state.active = true
        schedule(state, 0)
      }
      const entries = controls.get(state) ?? new Map<string, ReturnType<typeof control>>()
      const batches = new Map<string, {pending: boolean; calls: Set<string>}>()
      const headings = toolHeadings(chat, new Set(state.rows.map(row => row.call)))
      for (const row of state.rows) {
        let batch = batches.get(row.batch)
        if (!batch) batches.set(row.batch, batch = {pending:row.pending, calls:new Set()})
        batch.calls.add(row.call)
      }
      for (const batch of state.owners.keys()) if (!batches.has(batch)) state.owners.delete(batch)
      for (const [batch, entry] of entries) if (!batches.has(batch)) {
        entry.button.remove()
        entries.delete(batch)
      }
      for (const [batch, {pending, calls}] of batches) {
        let entry = entries.get(batch)
        if (!entry) entries.set(batch, entry = control(state, batch))
        // Keep the same call when its heading is hidden or temporarily missing.
        // A different call may take ownership only after the old one settles.
        let owner = state.owners.get(batch)
        if (!owner || !calls.has(owner)) {
          owner = [...calls].find(call => headings.has(call))
          if (owner) state.owners.set(batch, owner)
          else state.owners.delete(batch)
        }
        entry.update(pending)
        place(entry.button, owner ? headings.get(owner) : undefined)
      }
      if (entries.size) controls.set(state, entries)
      else controls.delete(state)
    }
    // Keep a bounded cache on navigation. Remounting a recently viewed session
    // can restore the same live batch before its next successful poll.
    const offscreen = [...sessions.values()].filter(state => !state.active)
    for (const state of offscreen.slice(0, Math.max(0, offscreen.length - 32))) sessions.delete(state.id)
  }

  function renderSoon() {
    if (!dead && !document.hidden && frame === undefined) frame = window.requestAnimationFrame(render)
  }

  const structural = [toolSelector, callSelector, chatSelector, headingSelector].join(',')
  const observe = new MutationObserver(changes => {
    if (!changes.some(change => change.type === 'attributes'
      ? change.target instanceof Element &&
        (change.target.closest(chatSelector) || change.target.querySelector(structural))
      : [...change.addedNodes, ...change.removedNodes].some(node =>
        node instanceof Element && (node.matches(structural) || node.querySelector(structural) ||
          (!node.isConnected && node.hasAttribute(marker)))))) return
    renderSoon()
    // A native running row can advance an idle poll. Layout-only changes (e.g.
    // animated metrics) should never increase the request rate.
    const running = toolSelector + '[data-state="running"]'
    const starting = changes.some(change => change.attributeName === 'data-state'
      ? change.target instanceof Element && change.target.matches(running)
      : [...change.addedNodes].some(node => node instanceof Element && (node.matches(running) || node.querySelector(running))))
    if (starting) for (const state of sessions.values()) if (!state.rows.length) schedule(state, 60)
  })
  observe.observe(document.documentElement, {subtree:true, attributes:true, childList:true,
    attributeFilter:['data-state','hidden','aria-hidden','inert','class','style','open','lang','data-content-phase','data-chat-motion',
      'data-turn-process-hidden','data-turn-process-inline','data-chat-call-id',chatKey]})
  function visibilityChanged() {
    if (document.hidden) {
      if (frame !== undefined) window.cancelAnimationFrame(frame)
      frame = undefined
      for (const state of sessions.values()) clearPoll(state)
    } else {
      renderSoon()
      for (const state of sessions.values()) schedule(state, 0)
    }
  }
  document.addEventListener('visibilitychange', visibilityChanged)
  renderSoon()
  return () => {
    dead = true
    observe.disconnect()
    if (frame !== undefined) window.cancelAnimationFrame(frame)
    for (const state of sessions.values()) clearPoll(state)
    for (const request of posts) request.abort()
    document.removeEventListener('visibilitychange', visibilityChanged)
    for (const entries of controls.values()) for (const entry of entries.values()) entry.button.remove()
    style.remove()
  }
}
