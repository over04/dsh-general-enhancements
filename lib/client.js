window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  factory(require) {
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
    function mountModelMetrics(sessions) {
      const marker = 'data-dsh-general-request-bytes'
      const tokenMarker = 'data-dsh-general-output-tokens'
      const assistantSelector = '[data-chat-flow-kind="assistant-step"][data-chat-node-key]'
      const outputBySession = new Map()
      const callSelector = '[data-chat-call-id]'
      const chatSelector = '[data-conversation-content][data-conversation-session]'
      const records = new Map()
      const metersBySession = new Map()
      const style = document.createElement('style')
      style.textContent = `
        [${marker}], [${tokenMarker}] {
          flex: none; min-width: 0;
          font: 400 .75rem/1.2 var(--dsw-font-family, system-ui);
          font-variant-numeric: tabular-nums; white-space: nowrap; text-align: end;
          color: var(--dsw-alias-label-secondary, #707770); pointer-events: none;
        }
        [${marker}] { order: 1; inline-size: 11ch; max-inline-size: 38%; overflow: hidden; text-overflow: ellipsis; }
        [data-dsh-general-request-meta], [data-dsh-general-request-early] {
          display: flex; justify-content: flex-end; align-items: center; gap: 8px;
          margin: 0 0 4px;
        }
        [data-dsh-general-request-meta] { gap: 6px; }
        [data-dsh-general-request-meta] > [${marker}] { inline-size: auto; }
        [data-disclosure-header]:has(> [${marker}], > [${tokenMarker}="reasoning"]) > [data-disclosure-row] {
          flex: 1 1 0; min-inline-size: 0;
        }
        [data-disclosure-header] > :is([${marker}], [${tokenMarker}="reasoning"], [${tokenMarker}="tool"]),
        [data-sample] > [${tokenMarker}="tool"] { margin-inline-start: 8px; }
        [data-disclosure-header]:has(> [${tokenMarker}="tool"]) > [data-disclosure-row] {
          flex: 1 1 0; min-inline-size: 0;
        }
        [${tokenMarker}="tool"] { order: 1; }
        [${marker}="live"] { animation: dsh-general-bytes-breathe 2.4s ease-in-out infinite; }
        @keyframes dsh-general-bytes-breathe {
          0%, 100% { opacity: .6; }
          50% { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          [${marker}="live"] { animation: none; }
        }
      `
      document.head.append(style)
      let animation = null
      let dead = false
      const visible = node => node.getClientRects().length > 0 &&
        !node.closest('[hidden], [inert], [aria-hidden="true"]')
      const format = bytes => bytes < 1000 ? Math.floor(bytes) + ' B' : (Math.floor(bytes / 100) / 10).toFixed(1) + ' KB'

      const stepKey = (turn, step) => '14:assistant-step' + turn + ':' + step

      function halt(meter) {
        meter.controller?.abort()
        if (meter.timer !== undefined) window.clearTimeout(meter.timer)
        meter.controller = undefined
        meter.timer = undefined
      }

      function clearActive(record) {
        for (const meter of record.meters.values()) {
          halt(meter)
          meter.early?.remove()
          meter.early = undefined
        }
      }

      function follow(record, turn, step) {
        const key = stepKey(turn, step)
        let meter = record.meters.get(key)
        if (!meter) {
          meter = { key, turn, step, allow: true, toolIds: new Set(), readings: new Map() }
          record.meters.set(key, meter)
        }
        if (!meter.controller && meter.allow) {
          meter.controller = new AbortController()
          poll(record, meter, meter.controller)
        }
        return meter
      }

      function tokenFormat(n) {
        n = Math.max(1, Math.floor(n))
        if (n < 1000) return String(n)
        const scale = n < 1000000 ? 1000 : 1000000
        return (Math.floor(n * 10 / scale) / 10).toFixed(1) + (scale === 1000 ? 'K' : 'M')
      }

      function resumeOpenStep(record) {
        // A new session's binding can arrive just after the step starts.
        // Resume only an open step, never a completed request from history.
        const entries = record.source.getSnapshot().entries
        for (let i = entries.length - 1; i >= 0; i--) {
          const event = entries[i].event
          if (event.type === 'step/end' || event.type === 'turn/end') return
          if (event.type === 'step/start') {
            follow(record, event.data.turn, event.data.step)
            return
          }
        }
      }

      function settleStep(record, turn, step) {
        if (!Number.isSafeInteger(turn) || !Number.isSafeInteger(step)) return
        const key = stepKey(turn, step)
        const existing = record.meters.get(key)
        // Short responses can settle before the live step opened a poll.
        // A settlement observed on this page is not an old history replay.
        const meter = existing ?? follow(record, turn, step)
        if (!meter.controller && !meter.readings.size && !meter.finalProbe) {
          meter.finalProbe = true
          meter.allow = true
          follow(record, turn, step)
        }
        meter.nativeEnded ??= performance.now()
        meter.allow = false
      }

      function consume(record, change) {
        if (change.kind === 'replace') { clearActive(record); resumeOpenStep(record); return }
        if (change.kind === 'settle-assistant') {
          if (document.hidden) return
          const event = change.entry?.event
          if (event?.type === 'assistant/message') settleStep(record, event.data.turn, event.data.step)
          for (const meter of record.meters.values()) if (meter.attempt === change.attemptId) {
            meter.nativeEnded ??= performance.now()
            meter.allow = false
          }
          return
        }
        if (change.kind !== 'append' || document.hidden) return
        let changed = false
        for (const { event } of change.entries) {
          const { turn, step } = event.data ?? {}
          if (event.type === 'step/start') follow(record, turn, step)
          if (event.type === 'assistant/message') settleStep(record, turn, step)
          if (event.type === 'turn/end') {
            for (const meter of record.meters.values()) if (meter.turn === turn) {
              meter.nativeEnded ??= performance.now()
              meter.allow = false
              meter.stopped = /^(aborted|interrupted)$/.test(event.data.reason?.kind ?? '')
            }
            changed = true
          }
          if (event.type === 'step/end') {
            const meter = record.meters.get(stepKey(turn, step))
            if (meter) {
              meter.nativeEnded ??= performance.now()
              meter.allow = false
            }
          }
          if (event.type === 'llm/retry') {
            record.output.delete(stepKey(turn, step))
            const meter = record.meters.get(stepKey(turn, step))
            if (meter) {
              meter.retryOf = meter.attempt
              meter.attempt = undefined
              meter.tokenFinished = false
              meter.allow = true
              meter.nativeEnded = undefined
            }
            follow(record, turn, step)
            changed = true
          }
          if (event.type !== 'assistant/live-chunk') continue
          const { attemptId, chunk } = event.data
          const meter = follow(record, turn, step)
          meter.attempt = attemptId
          if (chunk.type === 'tool-call-delta' && chunk.id) meter.toolIds.add(String(chunk.id))
          changed = true
        }
        if (changed) schedule()
      }

      async function poll(record, meter, controller) {
        if (controller.signal.aborted) return
        try {
          const url = new URL('api/dsh-general-enhancements/model-wire', document.baseURI)
          url.searchParams.set('session', record.id)
          url.searchParams.set('turn', meter.turn)
          url.searchParams.set('step', meter.step)
          const response = await fetch(url, { cache: 'no-store', signal: controller.signal })
          if (controller.signal.aborted) return
          if (response.status === 403 || response.status === 404) { meter.allow = false; halt(meter); return }
          const result = response.ok ? await response.json() : {}
          if (controller.signal.aborted) return
          const {samples, tokens} = result ?? {}
          if (tokens && tokens.attempt !== meter.retryOf &&
              (meter.attempt === undefined || tokens.attempt === meter.attempt) &&
              Number.isSafeInteger(tokens.reasoning) && Number.isSafeInteger(tokens.text)) {
            meter.tokenFinished = tokens.finished === true
            record.output.set(meter.key,{reasoning:tokens.reasoning,text:tokens.text,tools:tokens.tools,profile:tokens.profile})
          }
          if (Array.isArray(samples)) for (const sample of samples) {
            if (!Number.isSafeInteger(sample.id) || !Number.isSafeInteger(sample.bytes) || sample.bytes < 1) continue
            const item = meter.readings.get(sample.id) ?? { id: sample.id, total: 0, shown: 0 }
            if (sample.bytes < item.total) continue
            item.total = sample.bytes
            item.ended = sample.ended
            meter.readings.set(sample.id, item)
          }
          schedule()
        } catch { /* This counter must not affect execution. */ }
        if (controller.signal.aborted) return
        if (meter.nativeEnded !== undefined) {
          const elapsed = performance.now() - meter.nativeEnded
          if (elapsed > 8000 || (meter.tokenFinished &&
            (elapsed > 2500 || (meter.readings.size && [...meter.readings.values()].every(item => item.ended))))) {
            halt(meter)
            return
          }
        }
        if (!controller.signal.aborted) meter.timer = window.setTimeout(() => poll(record, meter, controller), meter.readings.size ? 180 : 100)
      }

      function paint(call, label, now) {
        // Polling only changes total. This frame owns shown, including after
        // the server settles. Clamp elapsed time so a stalled frame or a
        // background tab does not turn a delayed update into a jump.
        const dt = call.paintedAt === undefined ? 0 : Math.min(24, Math.max(0, now - call.paintedAt))
        call.paintedAt = now
        const remaining = call.total - call.shown
        if (remaining > 0 && dt > 0) {
          const visualUnit = call.shown < 1000 ? 1 : 100
          const change = Math.max(remaining * -Math.expm1(-dt / 200), visualUnit * dt / 24)
          call.shown = change >= remaining ? call.total : call.shown + change
        }
        const value = '↓ ' + format(call.shown)
        if (label.textContent !== value) label.textContent = value
        return call.shown < call.total
      }

      function makeLabel(status) {
        const label = document.createElement('span')
        label.setAttribute(marker, status)
        label.setAttribute('aria-hidden', 'true')
        return label
      }

      function metricSeat(node) {
        let seat = node.querySelector(':scope > [data-dsh-general-request-meta]')
        if (!seat) {
          seat = document.createElement('div')
          seat.setAttribute('data-dsh-general-request-meta', '')
        }
        if (node.firstElementChild !== seat) node.prepend(seat)
        return seat
      }

      function renderTokens(chat, values) {
        const desired = new Map()
        for (const node of chat.querySelectorAll(assistantSelector)) {
          if (node.closest(chatSelector) !== chat) continue
          const counts = values.get(node.getAttribute('data-chat-node-key'))
          if (!counts) continue
          const part = node.getAttribute('data-chat-group-part')
          if (counts.reasoning && part !== 'response') {
            const headers = node.querySelectorAll('[data-variant="think"] [data-disclosure-header]')
            if (headers.length) desired.set(headers[headers.length - 1], ['reasoning', counts.reasoning, counts.profile])
          }
          if (counts.text && part !== 'reasoning') desired.set(metricSeat(node), ['text', counts.text, counts.profile])
        }
        const toolCounts = new Map()
        for (const counts of values.values()) if (Array.isArray(counts.tools)) {
          for (const item of counts.tools) if (typeof item.call === 'string' && Number.isSafeInteger(item.count) && item.count>0) {
            toolCounts.set(item.call,['tool',item.count,counts.profile])
          }
        }
        if (toolCounts.size) for (const root of chat.querySelectorAll(callSelector)) {
          if (root.closest(chatSelector) !== chat) continue
          const count = toolCounts.get(root.getAttribute('data-chat-call-id'))
          if (!count) continue
          const owned = node => node.closest(callSelector) === root
          const header = [...root.querySelectorAll('[data-disclosure-header]')].find(owned)
            ?? [...root.querySelectorAll('[data-sample][data-state]')].find(owned)
          if (header) desired.set(header,count)
        }
        for (const label of chat.querySelectorAll('[' + tokenMarker + ']')) {
          if (label.closest(chatSelector) === chat && !desired.has(label.parentNode)) label.remove()
        }
        for (const [parent, [kind, count, profile]] of desired) {
          let label = parent.querySelector(':scope > [' + tokenMarker + ']')
          if (!label) {
            label = document.createElement('span')
            label.setAttribute(tokenMarker, kind)
            parent.append(label)
          }
          const zh = (document.documentElement.lang || '').startsWith('zh')
          const title = kind === 'tool'
            ? profile==='fallback'
              ? (zh ? '工具调用 token（通用分词估算）' : 'Tool-call tokens (generic tokenizer)')
              : (zh ? '工具调用 token（按模型分词估算）' : 'Tool-call tokens (model tokenizer)')
            : profile==='fallback'
              ? (zh ? '累计 token（通用分词估算）' : 'Estimated tokens (generic tokenizer)')
              : (zh ? '累计 token（按模型分词估算）' : 'Estimated tokens (model tokenizer)')
          if (label.title !== title) label.title = title
          const value = '≈' + tokenFormat(count)
          if (label.textContent !== value) label.textContent = value
        }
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
            let output = outputBySession.get(id)
            if (!output) outputBySession.set(id, output = new Map())
            let meters = metersBySession.get(id)
            if (!meters) metersBySession.set(id, meters = new Map())
            const record = { id, source, output, meters }
            record.detach = source.subscribe(() => consume(record, source.getSnapshot().change))
            records.set(id, record)
            resumeOpenStep(record)
          }
        }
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
          if (record.output.size || chat.querySelector('[' + tokenMarker + ']'))
            renderTokens(chat, record.output)
          if (!record.meters.size) continue
          const anchors = new Map()
          const reasoning = new Map()
          for (const node of chat.querySelectorAll(assistantSelector)) {
            if (node.closest(chatSelector) !== chat || !node.firstElementChild || !visible(node)) continue
            const key = node.getAttribute('data-chat-node-key')
            const part = node.getAttribute('data-chat-group-part')
            const think = node.querySelector('[data-variant="think"] [data-disclosure-header]')
            if (think && visible(think)) reasoning.set(key, think)
            if (part !== 'reasoning') anchors.set(key, node)
          }
          const tools = new Map()
          for (const node of chat.querySelectorAll(callSelector)) {
            if (node.closest(chatSelector) !== chat) continue
            const header = node.querySelector('[data-disclosure-header]')
            if (header) tools.set(node.getAttribute('data-chat-call-id'), header)
          }
          for (const meter of record.meters.values()) {
            // Prefer the beginning of the same response even when its prose
            // appears later as a separate native node.
            const assistant = reasoning.get(meter.key) ?? anchors.get(meter.key)
            const tool = Array.from(meter.toolIds, id => tools.get(id)).find(Boolean)
            const latest = [...meter.readings.values()].at(-1)
            for (const item of meter.readings.values()) {
              // Retries can share one native step, but never stack duplicate
              // readouts under one assistant node or the shared turn footer.
              if (item !== latest) { item.label?.remove(); continue }
              let anchor = assistant ?? (item.ended && !meter.stopped ? tool : undefined)
              if (!anchor && !meter.stopped && meter.nativeEnded === undefined) {
                const floor = chat.querySelector('[data-chat-turn-spacer]')
                const flow = floor?.parentElement
                if (flow && floor.closest(chatSelector) === chat) {
                  if (meter.early?.parentNode !== flow) {
                    meter.early = document.createElement('div')
                    meter.early.setAttribute('data-dsh-general-request-early', '')
                    floor.before(meter.early)
                  }
                  anchor = meter.early
                }
              }
              if (!anchor) { item.label?.remove(); continue }
              item.label ??= makeLabel('live')
              const state = item.ended || meter.stopped ? 'settled' : 'live'
              if (item.label.getAttribute(marker) !== state) item.label.setAttribute(marker, state)
              item.label.setAttribute('data-dsh-general-request-id', item.id)
              const exact = item.total + ' B'
              if (item.label.title !== exact) item.label.title = exact
              animating = paint(item, item.label, now) || animating
              if (anchor.matches(assistantSelector)) anchor = metricSeat(anchor)
              if (item.label.parentNode !== anchor) anchor.append(item.label)
            }
            if (meter.early && !meter.early.childElementCount) { meter.early.remove(); meter.early = undefined }
          }
          for (const seat of chat.querySelectorAll('[data-dsh-general-request-meta]:empty')) seat.remove()
        }
        if (animating) schedule()
      }

      function schedule() {
        if (!dead && animation === null) animation = window.requestAnimationFrame(reconcile)
      }
      const selector = chatSelector + ', ' + callSelector + ', ' + assistantSelector + ', [data-disclosure-header]'
      const observer = new MutationObserver(changes => {
        if (changes.some(change => change.type === 'attributes' ||
            [...change.addedNodes, ...change.removedNodes].some(node => node.nodeType === 1 &&
              (node.matches(selector) || node.querySelector(selector))))) schedule()
      })
      observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['data-state', 'data-conversation-session', 'data-turn-process-hidden', 'aria-expanded', 'hidden', 'aria-hidden', 'inert'] })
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
        for (const record of records.values()) { record.detach(); clearActive(record) }
        document.querySelectorAll('[' + marker + '], [' + tokenMarker + '], [data-dsh-general-request-early], [data-dsh-general-request-meta]').forEach(label => label.remove())
        style.remove()
      }
    }

    function mountInterruptControls() {
      const marker = 'data-dsh-general-interrupt'
      const rootKey = 'data-chat-call-id'
      const chatKey = 'data-conversation-session'
      const controls = new Map()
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
      let timer
      let busy = false
      let dead = false

      const keyOf = (session, call) => JSON.stringify([session, call])
      const rootSelector = '[' + rootKey + ']'
      const runningRow = ':is([data-program-call], [data-tool], [data-sample])[data-state="running"]'

      function candidates() {
        const result = new Map()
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

      function control(target) {
        const button = document.createElement('button')
        button.type = 'button'
        button.setAttribute(marker, '')
        const set = (pending, failed = false) => {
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
        return {button, paint(pending){ if (!posting && (requested || pending)) set(true) }}
      }

      async function tick() {
        timer = undefined
        if (dead || busy) return
        busy = true
        try {
          const found = document.hidden ? new Map() : candidates()
          for (const [key, entry] of controls) if (!entry.button.isConnected) {
            entry.button.remove()
            controls.delete(key)
          }
          const sessions = [...new Set([...found.values()].map(entry=>entry.session))].slice(0,8)
          const active = new Map()
          await Promise.all(sessions.map(async session=>{
            const request = url()
            request.searchParams.set('session', session)
            try {
              const result = await fetch(request,{cache:'no-store',signal:controller.signal})
              const rows = result.ok ? await result.json() : []
              for (const row of rows) active.set(JSON.stringify([session,row.call]), row)
            } catch {}
          }))
          if (dead) return
          const placed = new Map()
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
        if (!dead && timer === undefined) timer = setTimeout(tick, delay)
      }
      const toolRow = '[data-tool][data-state], [data-sample][data-state], [data-program-call], [data-chat-call-id], [data-conversation-content]'
      const observe = new MutationObserver(changes => {
        if (!changes.some(change => change.type === 'attributes'
          ? change.target.matches(toolRow)
          : [...change.addedNodes, ...change.removedNodes].some(node =>
            node.nodeType === 1 && (node.matches(toolRow) || node.querySelector(toolRow))))) return
        if (timer !== undefined) clearTimeout(timer)
        timer = undefined
        schedule()
      })
      observe.observe(document.documentElement, {subtree:true,attributes:true,childList:true,attributeFilter:['data-state','hidden','aria-hidden','data-conversation-session']})
      schedule()
      return () => {
        dead = true
        observe.disconnect()
        controller.abort()
        if (timer !== undefined) clearTimeout(timer)
        for (const entry of controls.values()) entry.button.remove()
        style.remove()
      }
    }

    function mountSteeringDock(slots) {
      const slot = 'conversation.input.dock'
      const marker = 'data-dsh-general-merged-queue'
      const {createElement, cloneElement, isValidElement, useMemo, useRef, useLayoutEffect} = require('react')
      const style = document.createElement('style')
      style.textContent = `
        [${marker}] { display: contents; }
        [data-conversation-content]:has([${marker}]) [data-pending-steering] { display: none; }
        [data-dsh-general-steering-label] {
          flex: none; color: var(--dsw-alias-label-tertiary, inherit); font-size: 11px;
          line-height: 1.2; white-space: nowrap;
        }
      `
      document.head.append(style)

      function wrapQueue(NativeQueue) {
        return function MergedQueueDock(props) {
          const inbox = props.useProjection('inbox')
          const pending = props.useSession(state => state.pendingSubmissions)
          const seen = useRef(new Set())
          const {steers, projected, arrivals} = useMemo(() => {
            const steers = (inbox?.['next-step'] ?? []).filter(message => message?.source?.kind === 'user')
            const turns = inbox?.['next-turn'] ?? []
            const ids = new Set(steers.map(message => message.id))
            // A steer is promoted ahead of the next-turn FIFO without changing
            // either server queue or its claim order.
            const projected = steers.length ? {...inbox,
              'next-turn': [...steers, ...turns.filter(item => !ids.has(item.id))],
            } : inbox
            const arrivals = new Set(steers.map(message => message.source.rpcId).filter(Boolean))
            return {steers, projected, arrivals}
          }, [inbox])
          const echoes = useMemo(() => pending.some(item => item.placement === 'steering')
            ? pending.flatMap(item => {
              if (item.placement !== 'steering') return [item]
              return arrivals.has(item.requestId) || seen.current.has(item.requestId)
                ? [] : [{...item, placement:'queued'}]
            })
            : pending, [pending, arrivals])
          useLayoutEffect(() => {
            seen.current = new Set(pending.filter(item =>
              item.placement === 'steering' &&
              (arrivals.has(item.requestId) || seen.current.has(item.requestId))).map(item => item.requestId))
          }, [pending, arrivals])

          // Reuse the native stateful QueueDock render with a local presentation
          // view. All edit/remove actions still use the native occurrence ID/RPC.
          const view = NativeQueue({...props,
            useProjection: (key, select) => key !== 'inbox' ? props.useProjection(key, select)
              : typeof select === 'function' ? select(projected) : projected,
            useSession: (select, ...args) => props.useSession(state => select(
              state.pendingSubmissions === pending && echoes !== pending ? {...state, pendingSubmissions:echoes} : state,
            ), ...args),
          })
          const steerIds = new Set(steers.map(item => item.id))
          for (const item of pending) if (item.placement === 'steering') steerIds.add(item.requestId)
          const steerAction = props.t('queue.steer')
          const label = (document.documentElement.lang || navigator.language).startsWith('zh') ? '插话' : 'Steer'
          function annotate(node, isSteer = false) {
            if (Array.isArray(node)) return node.map(child => annotate(child, isSteer))
            if (!isValidElement(node)) return node
            if (isSteer && (node.props.label === steerAction ||
              node.type === 'button' && node.props['aria-label'] === steerAction)) return null
            const row = node.type === 'li' && steerIds.has(node.key)
            const children = node.props.children
            if (row) {
              const items = [].concat(annotate(children, true))
              const lead = items[0]?.type === 'span' && items[0]?.props['aria-hidden'] === true
              items.splice(lead ? 1 : 0, 0, createElement('span', {
                key:'dsh-general-steering-label','data-dsh-general-steering-label':'',
              }, label))
              return cloneElement(node, {'data-dsh-general-steering-row':''}, items)
            }
            if (children == null) return node
            return cloneElement(node, undefined, annotate(children, isSteer))
          }
          return createElement('div', {[marker]:''}, steerIds.size ? annotate(view) : view)
        }
      }

      const stop = slots.inject(slot, () => {
        let native
        let remove
        let stopped = false
        function bind() {
          if (stopped) return
          const next = slots.entries(slot).find(entry => entry.options?.id === 'queue' &&
            entry.options?.priority !== -50 && typeof entry.component === 'function' && !entry.children)
          if (next === native) return
          remove?.()
          remove = undefined
          native = next
          // Do not supersede another plugin that intentionally owns the cell.
          if (!native || slots.entriesOfSlot(slot).find(entry => entry.options?.id === 'queue') !== native) return
          remove = slots.register({name:slot, id:'queue', order:native.options.order,
            priority:-50, locale:native.locale, inject:native.inject}, wrapQueue(native.component))
        }
        const unwatch = slots.subscribe(slot, bind)
        bind()
        return () => { stopped = true; unwatch(); remove?.() }
      })
      return () => { stop?.(); style.remove() }
    }

    return { apply(ctx) {
      ctx.effect(mount, 'dsh-general-enhancements')
      ctx.effect(mountPageRefresh, 'dsh-general-page-refresh')
      ctx.effect(mountInterruptControls, 'dsh-general-tool-interrupt-controls')
      ctx.inject(['slots'], scope => {
        scope.effect(() => mountSteeringDock(scope.slots), 'dsh-general-merged-queue')
      })
      ctx.inject(['sessions'], scope => {
        scope.effect(() => mountModelMetrics(scope.sessions), 'dsh-general-model-metrics')
        scope.effect(() => {
          let disposed = false
          const cleanups = []
          const streams = [
            require.async('./client.toolpreview.js'),
            require.async('./client.toolduration.js'),
            require.async('./client.toolgroup.js'),
          ]
          for (const stream of streams) void stream.then(({mount}) => {
            if (disposed || typeof mount !== 'function') return
            const release = mount(scope.sessions)
            if (typeof release === 'function') cleanups.push(release)
          }).catch(() => { /* Native tool rows remain usable if a decoration cannot load. */ })
          return () => {
            disposed = true
            for (const release of cleanups.reverse()) release()
          }
        }, 'dsh-general-tool-presentation')
      })
    } }
  }
})
