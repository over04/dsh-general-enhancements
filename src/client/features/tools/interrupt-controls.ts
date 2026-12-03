interface Target {session: string; header: Element; programHeader: boolean}
interface InterruptRow {call: string; batch: string; pending: boolean}
function interruptRows(value: unknown): InterruptRow[] {
  if (!Array.isArray(value)) return []
  return value.filter((row: unknown): row is InterruptRow => typeof row === 'object' && row !== null &&
    'call' in row && typeof row.call === 'string' && 'batch' in row && typeof row.batch === 'string' &&
    'pending' in row && typeof row.pending === 'boolean')
}

export function mountInterruptControls() {
  const marker = 'data-dsh-general-interrupt'
  const rootKey = 'data-chat-call-id'
  const chatKey = 'data-conversation-session'
  const controls = new Map<string, ReturnType<typeof control>>()
  const controller = new AbortController()
  const style = document.createElement('style')
  style.textContent = `
    [${marker}] {
      appearance: none; box-sizing: border-box; display: inline-flex; align-items: center;
      justify-content: center; gap: 4px; flex: none; order: 2; margin-inline-start: auto;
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
    [${marker}]:disabled { opacity: .4; cursor: default; }
  `
  document.head.append(style)
  const url = () => new URL('api/dsh-general-enhancements/tool-interrupt', document.baseURI)
  const zh = () => (document.documentElement.lang || navigator.language).startsWith('zh')
  let timer: number | undefined
  let busy = false
  let dead = false

  const keyOf = (session: string, call: string) => JSON.stringify([session, call])
  const rootSelector = '[' + rootKey + ']'
  const runningRow = ':is([data-program-call], [data-tool], [data-sample])[data-state="running"]'

  function candidates() {
    const result = new Map<string, Target>()
    for (const row of document.querySelectorAll(runningRow)) {
      if (!row.getClientRects().length || row.closest('[hidden],[inert],[aria-hidden="true"]')) continue
      const root = row.closest(rootSelector)
      const session = row.closest('[data-conversation-content][' + chatKey + ']')?.getAttribute(chatKey)
      const call = root?.getAttribute(rootKey)
      const header = (root && [...row.querySelectorAll('[data-disclosure-header]')]
        .find(node => node.closest(rootSelector) === root)) ??
        (row.hasAttribute('data-sample') ? row : null)
      if (!session || !call || !header) continue
      const key = keyOf(session, call)
      // Newer DSH versions render the program header and its source row under the same call.
      if (result.get(key)?.programHeader) continue
      const programHeader = row.hasAttribute('data-program-call')
      result.set(key, {session, header, programHeader})
    }
    return result
  }

  function control(target: Target & InterruptRow) {
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute(marker, '')
    const set = (pending: boolean, failed = false) => {
      button.disabled = pending
      const label = pending ? (zh() ? '终止中…' : 'Interrupting…')
        : failed ? (zh() ? '终止失败' : 'Interrupt failed')
        : (zh() ? '终止' : 'Interrupt')
      button.textContent = label
      button.title = label
    }
    let posting = false
    let requested = false
    button.addEventListener('keydown', event => event.stopPropagation())
    button.addEventListener('click', async event => {
      event.preventDefault()
      event.stopPropagation()
      if (posting || requested || controller.signal.aborted) return
      posting = true
      set(true)
      try {
        const response = await fetch(url(), {method:'POST', cache:'no-store', signal:controller.signal,
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({session:target.session,batch:target.batch})})
        requested = response.ok
        set(requested, !requested)
      } catch { set(false, true) }
      finally {posting = false}
    })
    set(false)
    return {button, paint(pending: boolean){ if (!posting && (requested || pending)) set(true) }}
  }

  async function tick() {
    timer = undefined
    if (dead || busy) return
    busy = true
    try {
      const found = document.hidden ? new Map<string, Target>() : candidates()
      for (const [key, entry] of controls) if (!entry.button.isConnected) {
        entry.button.remove()
        controls.delete(key)
      }
      const sessions = [...new Set([...found.values()].map(entry=>entry.session))].slice(0,8)
      const active = new Map<string, InterruptRow>()
      await Promise.all(sessions.map(async session=>{
        const request = url()
        request.searchParams.set('session', session)
        try {
          const result = await fetch(request,{cache:'no-store',signal:controller.signal})
          const rows = result.ok ? interruptRows(await result.json()) : []
          for (const row of rows) active.set(JSON.stringify([session,row.call]), row)
        } catch {}
      }))
      if (dead) return
      const placed = new Map<string, Target & InterruptRow>()
      for (const [key,target] of document.hidden ? [] : candidates()) {
        const state = active.get(key)
        if (state?.batch && !placed.has(state.batch)) placed.set(state.batch,{...target,...state})
      }
      for (const [key, entry] of controls) if (!placed.has(key)) {
        entry.button.remove()
        controls.delete(key)
      }
      for (const [key, target] of placed) {
        let entry = controls.get(key)
        if (!entry) controls.set(key, entry = control(target))
        entry.paint(target.pending)
        if (entry.button.parentNode !== target.header) target.header.append(entry.button)
      }
    } finally {
      busy = false
      schedule(candidates().size && !document.hidden ? 400 : 1000)
    }
  }

  function schedule(delay = 60) {
    if (!dead && timer === undefined) timer = window.setTimeout(tick, delay)
  }
  const toolRow = '[data-tool][data-state], [data-sample][data-state], [data-program-call], [data-chat-call-id], [data-conversation-content]'
  const observe = new MutationObserver(changes => {
    if (!changes.some(change => change.type === 'attributes'
      ? change.target instanceof Element && change.target.matches(toolRow)
      : [...change.addedNodes, ...change.removedNodes].some(node =>
        node instanceof Element && (node.matches(toolRow) || node.querySelector(toolRow))))) return
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
    schedule()
  })
  observe.observe(document.documentElement, {subtree:true,attributes:true,childList:true,attributeFilter:['data-state','hidden','aria-hidden','data-conversation-session']})
  schedule()
  return () => {
    dead = true
    observe.disconnect()
    controller.abort()
    if (timer !== undefined) window.clearTimeout(timer)
    for (const entry of controls.values()) entry.button.remove()
    style.remove()
  }
}

