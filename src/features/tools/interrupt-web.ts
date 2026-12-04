import {activeConversations, callSelector, chatKey, chatSelector, disclosureSelector, inTranscript, visible} from '../../web/conversation.js'

interface InterruptRow {call: string; batch: string; pending: boolean}
interface Session {
  id: string
  rows: InterruptRow[]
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
  const seatKey = 'data-dsh-general-interrupt-seat'
  const toolSelector = ':is([data-program-call], [data-tool], [data-sample])'
  const toolDock = '[data-composer-dock]'
  const controls = new Map<Session, Map<string, ReturnType<typeof control>>>()
  const sessions = new Map<string, Session>()
  const posts = new Set<AbortController>()
  const floating = document.createElement('div')
  floating.setAttribute(seatKey, 'floating')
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
    :is([data-disclosure-header], [data-sample]):has(> [${marker}]) { display: flex; align-items: center; }
    [data-disclosure-header]:has(> [${marker}]) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
    [${seatKey}] { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; box-sizing: border-box; }
    [${seatKey}] > [${marker}] {
      margin: 0; padding: 0 10px; min-block-size: 36px;
      border: 1px solid var(--dsw-alias-interactive-bg-active, ButtonBorder);
      background: var(--dsw-alias-surface-primary, Canvas);
    }
    [${seatKey}="floating"] {
      position: fixed; z-index: 1000; padding: 8px max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) 8px;
      pointer-events: none;
    }
    [${seatKey}="floating"] > [${marker}] { pointer-events: auto; }
  `
  document.head.append(style)
  const url = () => new URL('api/dsh-general-enhancements/tool-interrupt', document.baseURI)
  const zh = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh')
  const viewport = window.visualViewport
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

  type View = ReturnType<typeof bounds>
  function bounds() {
    const left = viewport?.offsetLeft ?? 0
    const top = viewport?.offsetTop ?? 0
    return {left, top, right:left + (viewport?.width ?? document.documentElement.clientWidth),
      bottom:top + (viewport?.height ?? document.documentElement.clientHeight)}
  }

  function intersects(node: Element, view: View) {
    const {left, top, right, bottom, width} = node.getBoundingClientRect()
    // A freshly remounted header can have zero height until its items are inserted.
    return width > 0 && right > view.left && bottom >= view.top && left < view.right && top < view.bottom
  }

  function reachable(button: HTMLButtonElement, view: View) {
    if (!visible(button)) return false
    if (button.checkVisibility) {
      if (!button.checkVisibility({opacityProperty:true})) return false
    } else for (let node: Element | null = button; node; node = node.parentElement) {
      if (getComputedStyle(node).opacity === '0') return false
    }
    const {left, top, right, bottom, width, height} = button.getBoundingClientRect()
    if (!width || !height || left < view.left || top < view.top || right > view.right || bottom > view.bottom) return false
    // Rects alone count content clipped by the scroller or covered by a sticky
    // composer. Test the center and the inner edges of the actual tap target.
    for (const [x, y] of [[left + width / 2, top + height / 2], [left + 4, top + 4], [right - 4, bottom - 4]] as const) {
      if (!button.contains(document.elementFromPoint(x, y))) return false
    }
    return true
  }

  interface Anchor {header: Element; priority: number}
  function candidates(chat: Element, running: Set<string>, view: View) {
    const found = new Map<string, Anchor[]>()
    if (!running.size) return found
    for (const root of chat.querySelectorAll(callSelector)) {
      const call = root.getAttribute('data-chat-call-id')
      if (!call || !running.has(call) || !inTranscript(root, chat) ||
          root.closest('[data-current-subcall], [data-subcalls]')) continue
      for (const row of root.querySelectorAll(toolSelector)) {
        if (row.closest(callSelector) !== root || row.closest('[data-current-subcall], [data-subcalls]') || !visible(row)) continue
        const header = row.hasAttribute('data-sample') ? row : [...row.querySelectorAll(disclosureSelector)].find(node =>
          node.closest(toolSelector) === row && node.closest(callSelector) === root && visible(node))
        if (!header || !intersects(header, view)) continue
        const priority = (row.hasAttribute('data-program-call') ? 4 : row.hasAttribute('data-tool') ? 2 : 0) +
          Number(row.getAttribute('data-state') === 'running')
        const anchors = found.get(call) ?? []
        anchors.push({header, priority})
        found.set(call, anchors)
      }
    }
    return found
  }

  function place(button: HTMLButtonElement, anchors: Anchor[], chat: Element, view: View) {
    const focused = document.activeElement === button
    const inline = anchors.sort((a, b) => b.priority - a.priority).some(({header}) => {
      if (button.parentElement !== header) header.append(button)
      return reachable(button, view)
    })
    if (!inline) {
      const dock = [...chat.querySelectorAll(toolDock)].find(node => node.closest(chatSelector) === chat && visible(node))
      if (dock) {
        let seat = dock.querySelector(':scope > [' + seatKey + ']')
        if (!seat) {
          seat = document.createElement('div')
          seat.setAttribute(seatKey, 'dock')
          dock.append(seat)
        }
        if (button.parentElement !== seat) seat.append(button)
      }
      if (!dock || !reachable(button, view)) {
        floating.style.bottom = Math.max(0, document.documentElement.clientHeight - view.bottom) + 'px'
        floating.style.right = Math.max(0, document.documentElement.clientWidth - view.right) + 'px'
        floating.style.maxWidth = Math.max(0, view.right - view.left) + 'px'
        if (!floating.isConnected) document.body.append(floating)
        if (button.parentElement !== floating) floating.append(button)
      }
    }
    if (focused && document.activeElement !== button) button.focus({preventScroll:true})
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
    const view = bounds()
    for (const [id, chat] of chats) {
      let state = sessions.get(id)
      if (!state) sessions.set(id, state = {id, rows:[], active:false, timer:undefined, due:Infinity, request:undefined})
      if (!state.active) {
        state.active = true
        schedule(state, 0)
      }
      const entries = controls.get(state) ?? new Map<string, ReturnType<typeof control>>()
      const batches = new Map<string, {pending: boolean; anchors: Anchor[]}>()
      const anchors = candidates(chat, new Set(state.rows.map(row => row.call)), view)
      for (const row of state.rows) {
        let batch = batches.get(row.batch)
        if (!batch) batches.set(row.batch, batch = {pending:row.pending, anchors:[]})
        batch.anchors.push(...(anchors.get(row.call) ?? []))
      }
      for (const [batch, entry] of entries) if (!batches.has(batch)) {
        entry.button.remove()
        entries.delete(batch)
      }
      for (const [batch, {pending, anchors}] of batches) {
        let entry = entries.get(batch)
        if (!entry) entries.set(batch, entry = control(state, batch))
        entry.update(pending)
        place(entry.button, anchors, chat, view)
      }
      if (entries.size) controls.set(state, entries)
      else controls.delete(state)
    }
    // Keep a bounded cache on navigation. Remounting a recently viewed session
    // can restore the same live batch before its next successful poll.
    const offscreen = [...sessions.values()].filter(state => !state.active)
    for (const state of offscreen.slice(0, Math.max(0, offscreen.length - 32))) sessions.delete(state.id)
    document.querySelectorAll('[' + seatKey + ']:empty').forEach(seat => seat.remove())
  }

  function renderSoon() {
    if (!dead && !document.hidden && frame === undefined) frame = window.requestAnimationFrame(render)
  }

  const structural = [toolSelector, callSelector, chatSelector, toolDock, disclosureSelector].join(',')
  const observe = new MutationObserver(changes => {
    if (!changes.some(change => change.type === 'attributes'
      ? change.target instanceof Element && !change.target.hasAttribute(seatKey) &&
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
  window.addEventListener('scroll', renderSoon, {capture:true, passive:true})
  window.addEventListener('resize', renderSoon)
  viewport?.addEventListener('scroll', renderSoon)
  viewport?.addEventListener('resize', renderSoon)
  renderSoon()
  return () => {
    dead = true
    observe.disconnect()
    if (frame !== undefined) window.cancelAnimationFrame(frame)
    for (const state of sessions.values()) clearPoll(state)
    for (const request of posts) request.abort()
    document.removeEventListener('visibilitychange', visibilityChanged)
    window.removeEventListener('scroll', renderSoon, true)
    window.removeEventListener('resize', renderSoon)
    viewport?.removeEventListener('scroll', renderSoon)
    viewport?.removeEventListener('resize', renderSoon)
    for (const entries of controls.values()) for (const entry of entries.values()) entry.button.remove()
    document.querySelectorAll('[' + seatKey + ']').forEach(seat => seat.remove())
    style.remove()
  }
}
