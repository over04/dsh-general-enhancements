window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  factory() {
    const cardSelector = '[data-composer-card]'
    const editorSelector = '[data-composer-input][contenteditable="true"]'
    const marker = 'data-dsh-general-composer'
    const expanded = 'data-dsh-general-expanded'
    const heading = 'data-dsh-general-composer-heading'
    const saveMarker = 'data-dsh-general-composer-save'
    const overlay = 'div[data-composer-overlay]'
    const vars = ['height', 'width', 'x', 'y']
    const styleText = `
      /* In a touch chat, keep the whole native composer seat at the scrollport
         floor even when a collapsed turn would place its normal-flow box higher.
         No viewport event writes or scroll position changes are needed. */
      @media (pointer: coarse) {
        [data-conversation-content][data-content-phase="active"]
          [data-conversation-scroll]:not(:has([data-conversation-composer-overlay])) > [data-composer-seat] {
          inset-block-start: calc(100% - var(--dsh-composer-height, 100%));
        }
      }
      [${marker}] {
        appearance: none; position: absolute; inset-block-start: 2px; inset-inline-end: 6px;
        display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 0;
        border-radius: var(--dsw-radius-md, 8px); background: transparent;
        color: var(--dsw-alias-label-secondary, CanvasText); cursor: pointer; touch-action: manipulation;
      }
      [${marker}][hidden], [${heading}][hidden], [${saveMarker}][hidden] { display: none; }
      [${marker}]:hover { color: var(--dsw-alias-label-primary, CanvasText); background: var(--dsw-alias-interactive-bg-hover, ButtonFace); }
      [${marker}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
      ${cardSelector}:has(> [${marker}]:not([hidden])):not([${expanded}]) [data-input-scroll] { padding-inline-end: 40px; }
      ${cardSelector}[${expanded}] {
        position: fixed;
        display: grid !important; grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
        box-sizing: border-box; inset: auto;
        left: calc(var(--dsh-general-x, 0px) + var(--dsh-general-width, 100vw) / 2);
        top: calc(var(--dsh-general-y, 0px) + var(--dsh-general-height, 100dvh) / 2);
        transform: translate(-50%, -50%);
        width: min(calc(var(--dsh-general-width, 100vw) - 24px), 48rem);
        --dsh-general-panel-height: min(calc(var(--dsh-general-height, 100dvh) - 24px), 38rem);
        height: var(--dsh-general-panel-height);
        max-width: none; max-height: none; margin: 0; padding: 46px 0 64px;
        background: var(--dsw-specific-input-major, Canvas);
        color: var(--dsw-alias-label-primary, CanvasText);
        border: 1px solid var(--dsw-alias-border-l2, transparent);
        overflow: visible; z-index: 10000;
      }
      ${cardSelector}[${expanded}]::backdrop { background: rgb(20 22 28 / 36%); }
      ${cardSelector}[${expanded}] > :not([data-input-scroll], [${heading}], [${saveMarker}], ${overlay}) { display: none !important; }
      ${cardSelector}[${expanded}] > ${overlay} {
        position: relative; inset: auto; grid-area: 2 / 1; height: auto; min-height: 0;
        margin-inline: 8px;
      }
      ${cardSelector}[${expanded}] > ${overlay}:not(:has([data-trigger-menu], [role="dialog"])) { display: none; }
      ${cardSelector}[${expanded}] > ${overlay} :is([data-trigger-menu], [role="dialog"]) {
        position: relative; inset: auto;
        max-height: max(0px, min(240px, calc(var(--dsh-general-panel-height) * .45),
                    calc(var(--dsh-general-panel-height) - 186px))) !important;
      }
      ${cardSelector}[${expanded}] > [data-input-scroll] { grid-area: 1 / 1; }
      [${saveMarker}] {
        appearance: none; position: absolute; inset: auto 12px 12px auto; min-height: 44px;
        margin: 0; padding: 0 18px; border: 0;
        border-radius: var(--dsw-radius-md, 8px); cursor: pointer; touch-action: manipulation;
        font: 600 14px/1.2 system-ui;
        background: var(--dsw-alias-state-business-primary, #356ae6); color: white;
      }
      [${saveMarker}]:focus-visible { outline: 2px solid var(--dsw-alias-label-primary, currentColor); outline-offset: 2px; }
      ${cardSelector}[${expanded}] [data-input-scroll] {
        box-sizing: border-box; height: 100%; max-height: 100%; min-height: 0;
        overflow-y: auto; overscroll-behavior: contain;
      }
      ${cardSelector}[${expanded}] [data-input-scroll] > div,
      ${cardSelector}[${expanded}] [data-composer-input] { min-height: 100%; }
      [${heading}] {
        position: absolute; inset: 0 0 auto; height: 40px; padding-inline: 14px;
        display: flex; align-items: center; border-bottom: 1px solid var(--dsw-alias-border-l2, transparent);
        font: 600 13px/1.25 system-ui; pointer-events: none;
      }
      @media (pointer: coarse) {
        [${marker}] { width: 44px; height: 44px; }
        ${cardSelector}[${expanded}] {
          width: calc(var(--dsh-general-width, 100vw) - 16px);
          --dsh-general-panel-height: min(calc(var(--dsh-general-height, 100dvh) - 24px),
                      clamp(18rem, calc(var(--dsh-general-height, 100dvh) * .66), 30rem));
        }
        ${cardSelector}:has(> [${marker}]:not([hidden])):not([${expanded}]) [data-input-scroll] { padding-inline-end: 50px; }
      }
    `
    const openIcon = 'M13 5h6v6m0-6-8 8M7 7H5v12h12v-2'

    function mount() {
      const entries = new Map()
      const style = document.createElement('style')
      style.textContent = styleText
      document.head.append(style)
      const viewport = window.visualViewport
      let frame = null
      let closeActive

      function attach(card, editor) {
        const controller = new AbortController()
        const options = { signal: controller.signal }
        const capture = { ...options, capture: true }
        const button = document.createElement('button')
        button.type = 'button'
        button.setAttribute(marker, '')
        button.setAttribute('data-composer-overlay', '')
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('viewBox', '0 0 24 24')
        svg.setAttribute('width', '17')
        svg.setAttribute('height', '17')
        svg.setAttribute('aria-hidden', 'true')
        const path = document.createElementNS(svg.namespaceURI, 'path')
        for (const [key, value] of Object.entries({fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round','stroke-linejoin':'round'})) path.setAttribute(key, value)
        path.setAttribute('d', openIcon)
        svg.append(path)
        button.append(svg)
        const title = document.createElement('div')
        title.setAttribute(heading, '')
        title.setAttribute('aria-hidden', 'true')
        title.hidden = true
        const save = document.createElement('button')
        save.type = 'button'
        save.setAttribute(saveMarker, '')
        save.setAttribute('data-composer-overlay', '')
        save.hidden = true
        const geometry = () => ({
          width: viewport?.width || window.innerWidth,
          height: viewport?.height || window.innerHeight,
          x: viewport?.offsetLeft || 0,
          y: viewport?.offsetTop || 0
        })
        const saved = new Map()
        function setAttribute(node, name, value) {
          if (!saved.has(name)) saved.set(name, [node, node.getAttribute(name)])
          node.setAttribute(name, value)
        }

        let open = false
        let composing = false
        let justComposed = 0
        function updateViewport() {
          if (!open) return
          const box = geometry()
          for (const v of vars) card.style.setProperty('--dsh-general-' + v, box[v] + 'px')
        }
        function paint() {
          const zh = (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh')
          const name = zh ? '编辑消息' : 'Edit message'
          const label = zh ? '展开编辑' : 'Expand editor'
          title.textContent = name
          title.hidden = !open
          save.textContent = zh ? '保存' : 'Save'
          save.hidden = !open
          button.hidden = open || !editor.matches(editorSelector)
          button.setAttribute('aria-label', label)
          button.title = label
          button.setAttribute('aria-expanded', String(open))
          button.setAttribute('aria-haspopup', 'dialog')
          if (open) card.setAttribute('aria-label', name)
        }
        function close(restoreFocus = true) {
          if (!open) return
          open = false
          if (closeActive === close) closeActive = undefined
          if (typeof card.hidePopover === 'function' && card.matches(':popover-open')) card.hidePopover()
          for (const [name, [node, value]] of saved) {
            if (value === null) node.removeAttribute(name)
            else node.setAttribute(name, value)
          }
          saved.clear()
          card.removeAttribute(expanded)
          for (const v of vars) card.style.removeProperty('--dsh-general-' + v)
          paint()
          if (restoreFocus && card.isConnected && !button.hidden) button.focus({ preventScroll: true })
        }
        function show() {
          if (open || card.hasAttribute('popover')) return
          closeActive?.(false)
          open = true
          closeActive = close
          card.setAttribute(expanded, '')
          setAttribute(card, 'role', 'dialog')
          setAttribute(card, 'aria-label', '')
          setAttribute(editor, 'enterkeyhint', 'enter')
          updateViewport()
          paint()
          if (typeof card.showPopover === 'function') {
            try {
              setAttribute(card, 'popover', 'manual')
              card.showPopover()
            } catch {
              card.removeAttribute('popover')
            }
          }
          // Synchronous focus keeps this a trusted tap on mobile Safari.
          editor.focus({ preventScroll: true })
        }
        const isComposing = (event) => event.isComposing || event.keyCode === 229 || composing || performance.now() < justComposed
        editor.addEventListener('compositionstart', () => { composing = true }, capture)
        editor.addEventListener('compositionend', () => { composing = false; justComposed = performance.now() + 80 }, capture)
        editor.addEventListener('blur', () => { composing = false }, options)
        function handleEnter(event) {
          event.preventDefault()
          event.stopImmediatePropagation()
          if (editor.getAttribute('contenteditable') !== 'true') return
          // Accept the native highlighted suggestion without handing an empty
          // selection to DSH's Enter-to-send fallback.
          if (!event.ctrlKey && !event.metaKey && !event.altKey) {
            const option = card.querySelector(overlay + ' [data-trigger-menu] [role="option"][aria-selected="true"]')
            if (option instanceof HTMLElement && option.getClientRects().length > 0) {
              option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }))
              return
            }
          }
          // Use the editor's existing native line-break path. Lexical updates
          // the draft and selection; browser DOM and draft stay in sync.
          editor.dispatchEvent(new InputEvent('beforeinput', {
            bubbles: true, cancelable: true, composed: true, inputType: 'insertLineBreak'
          }))
        }
        editor.addEventListener('keydown', (event) => {
          if (!open || event.target !== editor || event.key !== 'Enter' || event.shiftKey || isComposing(event)) return
          handleEnter(event)
        }, capture)
        editor.addEventListener('beforeinput', (event) => {
          if (!open || event.target !== editor || event.inputType !== 'insertParagraph' || isComposing(event)) return
          handleEnter(event)
        }, capture)

        viewport?.addEventListener('resize', updateViewport, options)
        viewport?.addEventListener('scroll', updateViewport, options)
        window.addEventListener('resize', updateViewport, options)
        card.addEventListener('keydown', event => {
          if (!open || event.key !== 'Escape' || event.defaultPrevented || isComposing(event)) return
          event.preventDefault()
          close()
        }, options)
        function bindButton(control, activate) {
          const keepEditing = event => {
            if (document.activeElement === editor) event.preventDefault()
          }
          control.addEventListener('pointerdown', keepEditing, options)
          control.addEventListener('mousedown', keepEditing, options)
          let touch
          control.addEventListener('touchstart', event => {
            touch = event.touches.length === 1 ? event.changedTouches[0] : undefined
          }, { ...options, passive: true })
          control.addEventListener('touchcancel', () => { touch = undefined }, options)
          control.addEventListener('touchend', event => {
            const start = touch
            touch = undefined
            if (!start || control.hidden || !event.cancelable) return
            const end = Array.from(event.changedTouches).find(finger => finger.identifier === start.identifier)
            if (!end || Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 12) return
            // Run inside the tap. A later synthesized click can be lost when
            // Safari shifts the viewport to dismiss the keyboard.
            event.preventDefault()
            activate()
          }, { ...options, passive: false })
          control.addEventListener('click', () => { if (!control.hidden) activate() }, options)
        }
        bindButton(button, show)
        bindButton(save, () => close())
        paint()
        card.append(title, button, save)
        return { editor, button, paint, release() {
          close(false)
          controller.abort()
          title.remove()
          button.remove()
          save.remove()
        } }
      }

      function reconcile() {
        for (const [card, entry] of entries) {
          const current = card.querySelector('[data-composer-input]')
          if (!card.isConnected || entry.editor !== current || !entry.button.isConnected) {
            entry.release()
            entries.delete(card)
          } else {
            entry.paint()
          }
        }
        for (const card of document.querySelectorAll(cardSelector)) {
          const editor = card.querySelector(editorSelector)
          if (editor && !entries.has(card) && card.querySelector('[data-input-scroll]'))
            entries.set(card, attach(card, editor))
        }
      }

      const observer = new MutationObserver(records => {
        if (frame !== null || !records.some(record => (record.type === 'attributes' &&
          (record.target === document.documentElement || record.target.matches('[data-composer-input]'))) ||
          [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1 &&
            (node.matches(cardSelector + ', [data-composer-input], [' + marker + ']') || node.querySelector(cardSelector + ', [data-composer-input]'))))) return
        frame = window.requestAnimationFrame(() => { frame = null; reconcile() })
      })
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['lang', 'contenteditable'] })
      reconcile()
      return () => {
        observer.disconnect()
        if (frame !== null) window.cancelAnimationFrame(frame)
        for (const entry of entries.values()) entry.release()
        entries.clear()
        style.remove()
      }
    }

    // Put the action in the expanded sidebar itself, including the mobile
    // drawer; the collapsed rail and the conversation header stay native.
    function mountPageRefresh() {
      const selector = '[data-sidebar-toggle]'
      const key = 'data-dsh-general-page-refresh'
      const style = document.createElement('style')
      style.textContent = `
        [${key}] {
          appearance: none; box-sizing: border-box; display: inline-grid; place-items: center;
          flex: 0 0 auto; inline-size: 28px; block-size: 28px; padding: 0; border: 0;
          border-radius: var(--dsw-radius-sm, 6px); background: transparent;
          color: var(--dsw-alias-label-secondary, CanvasText); cursor: pointer;
          touch-action: manipulation; -webkit-app-region: no-drag;
        }
        [${key}]:hover, [${key}]:active {
          background: var(--dsw-alias-interactive-bg-hover, ButtonFace);
          color: var(--dsw-alias-label-primary, CanvasText);
        }
        [${key}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
        @media (pointer: coarse) { [${key}] { inline-size: 36px; block-size: 36px; } }
      `
      document.head.append(style)
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute(key, '')
      const ns = 'http://www.w3.org/2000/svg'
      const icon = document.createElementNS(ns, 'svg')
      for (const [name, value] of Object.entries({ width: '17', height: '17', viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round',
        'stroke-linejoin': 'round', 'aria-hidden': 'true' })) icon.setAttribute(name, value)
      const path = document.createElementNS(ns, 'path')
      path.setAttribute('d', 'M20 4v6h-6m5.3-.2a7.5 7.5 0 1 0 .2 4.2')
      icon.append(path)
      button.append(icon)
      button.addEventListener('click', () => window.location.reload())

      const visible = node => !node.closest('[hidden], [inert], [aria-hidden="true"]') &&
        node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible'
      const find = query => Array.from(document.querySelectorAll(query)).find(visible)
      let frame = null
      function paint() {
        frame = null
        const lang = document.documentElement.lang || navigator.language
        const label = /^zh\b/i.test(lang) ? '刷新页面' : 'Refresh page'
        button.setAttribute('aria-label', label)
        button.title = label
        const toggle = find(selector + ':not([data-sidebar-collapsed] *)')
        if (!toggle) button.remove()
        else if (button.nextElementSibling !== toggle) toggle.before(button)
      }
      function schedule() { if (frame === null) frame = window.requestAnimationFrame(paint) }
      const observer = new MutationObserver(records => {
        if (records.some(record => record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes]
          .some(node => node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))))) schedule()
      })
      observer.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['inert', 'hidden', 'aria-hidden', 'lang', 'data-sidebar-collapsed']
      })
      window.addEventListener('resize', schedule, { passive: true })
      paint()
      return () => {
        observer.disconnect()
        window.removeEventListener('resize', schedule)
        if (frame !== null) window.cancelAnimationFrame(frame)
        button.remove()
        style.remove()
      }
    }

    // Count only incremental model arguments from DSH's existing session feed.
    function mountToolArgumentRate(sessions) {
      const marker = 'data-dsh-general-tool-rate'
      const callSelector = '[data-chat-call-id]'
      const chatSelector = '[data-conversation-content][data-conversation-session]'
      const rowSelector = '[data-tool][data-state]'
      const records = new Map()
      const completed = new Map()
      const encoder = new TextEncoder()
      const style = document.createElement('style')
      style.textContent = `
        [${marker}] {
          flex: 0 0 auto; inline-size: 11ch; max-inline-size: 34%; min-width: 0;
          margin-inline-start: 8px; align-self: center;
          font: 400 .75rem/1.2 var(--dsw-font-family, system-ui);
          font-variant-numeric: tabular-nums; white-space: nowrap;
          color: var(--dsw-alias-label-secondary, #707770);
          pointer-events: none; overflow: hidden; text-overflow: ellipsis;
        }
        [data-disclosure-header]:has(> [${marker}]) > [data-disclosure-row] {
          flex: 0 1 auto;
        }
        [${marker}="live"] {
          animation: dsh-general-rate-breathe 2.4s ease-in-out infinite;
        }
        @keyframes dsh-general-rate-breathe {
          0%, 100% { opacity: .6; }
          50% { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          [${marker}="live"] { animation: none; }
        }
      `
      document.head.append(style)
      let animation = null
      let timer = null
      let dead = false
      const visible = node => node.getClientRects().length > 0 &&
        !node.closest('[hidden], [inert], [aria-hidden="true"]')
      const rate = bytes => bytes < 1000 ? Math.floor(bytes) + ' B/s' : (bytes / 1000).toFixed(1) + ' KB/s'
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

      function clearActive(record, test = () => true, retain = false) {
        for (const [id, call] of record.calls) if (test(id, call)) {
          if (retain && call.displayed) {
            const bytes = call.shown >= 1 ? call.shown : call.target
            let byCall = completed.get(record.id)
            if (!byCall) completed.set(record.id, byCall = new Map())
            byCall.set(id, bytes)
            if (call.label) {
              call.label.setAttribute(marker, 'settled')
              call.label.textContent = '↓ ' + rate(bytes)
            }
          } else call.label?.remove()
          record.calls.delete(id)
        }
        schedule()
      }

      function consume(record, change) {
        if (change.kind === 'replace') {
          // Opening/reconnection can replay a partial argument; it is not new traffic.
          clearActive(record)
          return
        }
        if (change.kind === 'settle-assistant') {
          clearActive(record, (_, call) => call.attemptId === change.attemptId, true)
          return
        }
        if (change.kind !== 'append' || document.hidden) return
        let changed = false
        for (const { event } of change.entries) {
          if (event.type !== 'assistant/live-chunk') continue
          const { attemptId, chunk } = event.data
          if (chunk.type === 'block-end' && chunk.block.type === 'tool-call') {
            clearActive(record, (id, call) => id === String(chunk.block.id) && call.attemptId === attemptId, true)
            continue
          }
          if (chunk.type !== 'tool-call-delta' || !chunk.argumentsDelta) continue
          const id = String(chunk.id)
          let call = record.calls.get(id)
          if (call?.attemptId !== attemptId) {
            call?.label?.remove()
            const now = performance.now()
            call = { attemptId, started: now, measuredAt: now, lastReceived: now,
              unmeasuredBytes: 0, rate: null, label: null, shown: 0 }
            record.calls.set(id, call)
          }
          call.lastReceived = performance.now()
          call.unmeasuredBytes += encoder.encode(chunk.argumentsDelta).byteLength
          changed = true
        }
        if (changed) schedule()
      }

      function measure(call, now) {
        const age = now - call.started
        const elapsed = now - call.measuredAt
        if (age < 1000 || elapsed < 500) return
        // Ignore normal inter-chunk gaps; only a sustained pause feeds zero
        // to the smoother. Each sample uses actual elapsed time, not a fixed
        // denominator or a rolling byte bucket whose edge causes step drops.
        if (!call.unmeasuredBytes && now - call.lastReceived < 1200) return
        const sample = call.unmeasuredBytes * 1000 / elapsed
        const weight = 1 - Math.exp(-elapsed / 1600)
        call.rate = call.rate === null ? sample : call.rate + (sample - call.rate) * weight
        call.unmeasuredBytes = 0
        call.measuredAt = now
      }

      function makeLabel(status) {
        const label = document.createElement('span')
        label.setAttribute(marker, status)
        label.setAttribute('aria-hidden', 'true')
        return label
      }

      function reconcile() {
        animation = null
        if (dead) return
        const views = new Map()
        if (!document.hidden) for (const chat of document.querySelectorAll(chatSelector)) {
          if (!visible(chat)) continue
          const id = chat.getAttribute('data-conversation-session')
          const source = id && sessions.binding(id)?.eventSource
          if (!source) continue
          views.set(id, chat)
          if (records.get(id)?.source !== source) {
            const previous = records.get(id)
            if (previous) { previous.detach(); clearActive(previous) }
            const record = { id, source, calls: new Map() }
            record.detach = source.subscribe(() => consume(record, source.getSnapshot().change))
            records.set(id, record)
          }
        }
        let live = false
        let animating = false
        const now = performance.now()
        for (const [id, record] of records) {
          const chat = views.get(id)
          if (!chat) {
            record.detach()
            clearActive(record)
            records.delete(id)
            continue
          }
          const finishedCalls = completed.get(id)
          if (!finishedCalls?.size && !record.calls.size) continue
          const headers = new Map()
          for (const row of chat.querySelectorAll(rowSelector)) {
            const root = row.closest(callSelector)
            if (!root || root.closest(chatSelector) !== chat || !visible(row)) continue
            const header = row.querySelector('[data-disclosure-header]')
            if (!header) continue
            const callId = root.getAttribute('data-chat-call-id')
            const finished = finishedCalls?.get(callId)
            if (finished !== undefined) {
              let label = header.querySelector(':scope > [' + marker + '="settled"]')
              if (!label) {
                label = makeLabel('settled')
                label.textContent = '↓ ' + rate(finished)
                header.append(label)
              }
            }
            if (row.getAttribute('data-state') === 'preparing') headers.set(callId, header)
          }
          for (const [callId, call] of record.calls) {
            live = true
            measure(call, now)
            const target = call.rate
            const header = headers.get(callId)
            if (!header || target === null) { call.label?.remove(); continue }
            call.displayed = true
            call.target = target
            const first = !call.label
            if (first) {
              call.label = makeLabel('live')
            }
            if (reduceMotion.matches) call.shown = target
            else {
              const transition = call.transition
              if (transition) {
                const p = Math.min(1, (now - transition.time) / transition.duration)
                call.shown = transition.from + (transition.to - transition.from) * (1 - (1 - p) ** 3)
                if (p < 1) animating = true
              }
              if (transition?.to !== target) {
                call.transition = { from: call.shown, to: target, time: now, duration: first ? 420 : 360 }
                animating = true
              }
            }
            const value = '↓ ' + rate(call.shown)
            if (call.label.textContent !== value) call.label.textContent = value
            if (call.label.parentNode !== header) {
              header.append(call.label)
              if (first && !reduceMotion.matches) call.label.animate(
                [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }
              )
            }
          }
        }
        if (animating) schedule()
        else if (live && timer === null) timer = window.setTimeout(() => { timer = null; schedule() }, 100)
      }

      function schedule() {
        if (!dead && animation === null) animation = window.requestAnimationFrame(reconcile)
      }
      const selector = chatSelector + ', ' + callSelector + ', [data-disclosure-header]'
      const observer = new MutationObserver(changes => {
        if (changes.some(change => change.type === 'attributes' ||
            [...change.addedNodes, ...change.removedNodes].some(node => node.nodeType === 1 &&
              (node.matches(selector) || node.querySelector(selector))))) schedule()
      })
      observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['data-state', 'data-conversation-session', 'hidden', 'aria-hidden', 'inert'] })
      function visibilityChanged() {
        if (document.hidden) for (const record of records.values()) clearActive(record)
        schedule()
      }
      document.addEventListener('visibilitychange', visibilityChanged)
      reconcile()
      return () => {
        dead = true
        observer.disconnect()
        document.removeEventListener('visibilitychange', visibilityChanged)
        if (animation !== null) window.cancelAnimationFrame(animation)
        if (timer !== null) window.clearTimeout(timer)
        for (const record of records.values()) { record.detach(); clearActive(record) }
        document.querySelectorAll('[' + marker + ']').forEach(label => label.remove())
        style.remove()
      }
    }

    return { apply(ctx) {
      ctx.effect(mount, 'dsh-general-enhancements')
      ctx.effect(mountPageRefresh, 'dsh-general-page-refresh')
      ctx.inject(['sessions'], scope => {
        scope.effect(() => mountToolArgumentRate(scope.sessions), 'dsh-general-tool-argument-rate')
      })
    } }
  }
})
