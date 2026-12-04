import {activeConversations, callSelector, chatKey, chatSelector, inTranscript, visible} from '../../web/conversation.js'

interface InterruptRow {call: string; batch: string; pending: boolean}
interface Snapshot {rows: InterruptRow[]; expires: number}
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
  const controls = new Map<string, ReturnType<typeof control>>()
  const snapshots = new Map<string, Snapshot>()
  const controller = new AbortController()
  const style = document.createElement('style')
  style.textContent = `
    [${marker}] {
      appearance: none; box-sizing: border-box; display: inline-flex; align-items: center;
      justify-content: center; gap: 4px; flex: none; order: 3; margin-inline-start: auto;
      block-size: min(24px, calc(24px + var(--dsh-content-font-delta, 0px)));
      padding: 0 6px; border: 0; border-radius: var(--dsw-radius-sm, 6px);
      font: inherit; font-size: var(--dsh-content-font-size-secondary, 13px);
      line-height: 1; white-space: nowrap; color: var(--dsw-alias-label-tertiary, CanvasText);
      background: transparent; cursor: pointer; touch-action: manipulation;
    }
    [${marker}]::before {
      content: ''; box-sizing: border-box; inline-size: 8px; block-size: 8px;
      border: 1px solid currentColor; border-radius: 2px;
    }
    @media (hover: hover) {
      [${marker}]:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover, ButtonFace);
        color: var(--dsw-alias-label-secondary, CanvasText);
      }
    }
    [${marker}]:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active, ButtonFace); }
    [${marker}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
    [data-dsh-general-interrupt-seat] { display: flex; justify-content: flex-end; padding-inline: 8px; }
    :is([data-disclosure-header], [data-sample]):has(> [${marker}]) { display: flex; align-items: center; }
    [data-disclosure-header]:has(> [${marker}]) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
    [${marker}]:disabled { opacity: .4; cursor: default; }
  `
  document.head.append(style)
  const url = () => new URL('api/dsh-general-enhancements/tool-interrupt', document.baseURI)
  const zh = () => (document.documentElement.lang || navigator.language).startsWith('zh')
  let timer: number | undefined
  let due = Infinity
  let frame: number | undefined
  let busy = false
  let dead = false

  function candidates(chat: Element) {
    const found = new Map<string, {header: Element; priority: number}>()
    for (const row of chat.querySelectorAll(toolSelector)) {
      const root = row.closest(callSelector)
      const call = root?.getAttribute('data-chat-call-id')
      if (!call || !visible(row) || !inTranscript(row, chat) ||
          row.closest('[data-current-subcall], [data-subcalls], [data-turn-tail], [data-chat-turn-spacer]')) continue
      const header = [...row.querySelectorAll('[data-disclosure-header]')].find(node =>
        node.closest(callSelector) === root && node.closest(toolSelector) === row && visible(node)) ??
        (row.hasAttribute('data-sample') ? row : undefined)
      if (!header) continue
      // The host decides which tools are running. DSH can recycle a header or
      // change its data-state before the batch actually finishes.
      const priority = (row.hasAttribute('data-program-call') ? 4 : row.hasAttribute('data-tool') ? 2 : 0) +
        Number(row.getAttribute('data-state') === 'running')
      if (priority > (found.get(call)?.priority ?? -1)) found.set(call, {header, priority})
    }
    return found
  }

  function fallback(chat: Element) {
    const preferred = chat.querySelector('[data-composer-dock]')
    const parent = preferred && visible(preferred) ? preferred : chat
    let seat = parent.querySelector(':scope > [' + seatKey + ']')
    if (!seat) {
      seat = document.createElement('div')
      seat.setAttribute(seatKey, '')
      if (parent === chat) parent.prepend(seat)
      else parent.append(seat)
    }
    return seat
  }

  function control(session: string, batch: string) {
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute(marker, '')
    let posting = false
    let accepted = false
    let pending = false
    let failed = false
    function paint() {
      button.disabled = posting || accepted || pending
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
      if (button.disabled || dead) return
      posting = true
      failed = false
      paint()
      try {
        const response = await fetch(url(), {method:'POST', cache:'no-store', signal:controller.signal,
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({session,batch})})
        accepted = response.ok
        failed = !response.ok && response.status !== 409
        if (response.status === 409) {
          const snapshot = snapshots.get(session)
          if (snapshot) snapshot.rows = snapshot.rows.filter(row => row.batch !== batch)
        }
      } catch { failed = true }
      finally {
        posting = false
        if (!dead) { paint(); renderSoon(); schedule(0) }
      }
    })
    return {button, update(next: boolean) { pending = next; paint() }}
  }

  function render() {
    frame = undefined
    if (dead) return
    const placed = new Set<string>()
    for (const [session, chat] of activeConversations()) {
      const snapshot = snapshots.get(session)
      if (!snapshot || snapshot.expires < performance.now() || !snapshot.rows.length) continue
      const anchors = candidates(chat)
      // One control per host batch, preferring the outer PTC header, then any
      // remaining visible sibling; keep a composer action when all are folded.
      const batches = new Map<string, {row: InterruptRow; anchor?: Element; priority: number}>()
      for (const row of snapshot.rows) {
        const target = anchors.get(row.call)
        const priority = target?.priority ?? -1
        if (priority > (batches.get(row.batch)?.priority ?? -2))
          batches.set(row.batch, {row, anchor: target?.header, priority})
      }
      for (const [batch, {row, anchor}] of batches) {
        const key = JSON.stringify([session, batch])
        const parent = anchor ?? fallback(chat)
        placed.add(key)
        let entry = controls.get(key)
        if (!entry) controls.set(key, entry = control(session, batch))
        entry.update(row.pending)
        if (entry.button.parentElement !== parent) parent.append(entry.button)
      }
    }
    for (const [key, entry] of controls) if (!placed.has(key)) {
      entry.button.remove()
      controls.delete(key)
    }
    document.querySelectorAll('[' + seatKey + ']:empty').forEach(seat => seat.remove())
  }

  function renderSoon() {
    if (!dead && frame === undefined) frame = window.requestAnimationFrame(render)
  }
  async function tick() {
    timer = undefined
    due = Infinity
    if (dead || busy) return
    busy = true
    try {
      const active = activeConversations()
      for (const id of snapshots.keys()) if (!active.has(id)) snapshots.delete(id)
      await Promise.all([...active.keys()].slice(0, 8).map(async session => {
        const request = url()
        request.searchParams.set('session', session)
        try {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(2500)])
          const result = await fetch(request, {cache:'no-store', signal})
          const rows = result.ok ? interruptRows(await result.json())
            : result.status === 403 || result.status === 404 ? [] : undefined
          // Keep the last good state across an isolated timeout, 5xx or invalid body.
          if (rows && !dead) snapshots.set(session, {rows, expires: performance.now() + 5500})
        } catch { /* A poll failure does not settle a running tool. */ }
      }))
    } finally {
      busy = false
      renderSoon()
      const live = [...snapshots.values()].some(snapshot => snapshot.rows.length)
      if (!document.hidden && activeConversations().size) schedule(live ? 400 : 1000)
    }
  }

  function schedule(delay = 60) {
    if (dead || busy || document.hidden) return
    const next = performance.now() + delay
    if (due <= next) return
    if (timer !== undefined) window.clearTimeout(timer)
    due = next
    timer = window.setTimeout(tick, delay)
  }
  const toolRow = toolSelector + ', ' + callSelector + ', ' + chatSelector + ', [data-composer-dock], [data-disclosure-header]'
  const observe = new MutationObserver(changes => {
    if (!changes.some(change => change.type === 'attributes'
      ? change.target instanceof Element && (change.target.matches(toolRow) || change.target.querySelector(toolRow))
      : [...change.addedNodes, ...change.removedNodes].some(node =>
        node instanceof Element && (node.matches(toolRow) || node.querySelector(toolRow))))) return
    renderSoon()
    schedule()
  })
  observe.observe(document.documentElement, {subtree:true, attributes:true, childList:true,
    attributeFilter:['data-state','hidden','aria-hidden','inert','data-content-phase','data-chat-motion',
      'data-turn-process-hidden','data-chat-call-id',chatKey]})
  function visibilityChanged() {
    if (document.hidden) {
      if (frame !== undefined) window.cancelAnimationFrame(frame)
      render()
    } else { renderSoon(); schedule(0) }
  }
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('resize', renderSoon)
  schedule()
  return () => {
    dead = true
    observe.disconnect()
    controller.abort()
    if (timer !== undefined) window.clearTimeout(timer)
    if (frame !== undefined) window.cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', visibilityChanged)
    window.removeEventListener('resize', renderSoon)
    for (const entry of controls.values()) entry.button.remove()
    document.querySelectorAll('[' + seatKey + ']').forEach(seat => seat.remove())
    style.remove()
  }
}
