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
        display: grid !important; grid-template-rows: minmax(0, 1fr);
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
        inset: auto 8px 64px; height: 0; z-index: 2;
      }
      ${cardSelector}[${expanded}] > ${overlay} > :is([data-trigger-menu], [role="dialog"]) {
        max-height: min(400px, max(48px, calc(var(--dsh-general-panel-height) - 116px))) !important;
      }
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

    // Both sidebar switches are app chrome: neither depends on a selected
    // Session. A mobile drawer makes the frame opener inert while it is open.
    function mountPageRefresh() {
      const selector = '[data-sidebar-opener], [data-sidebar-toggle], [data-conversation-header-leading]'
      const key = 'data-dsh-general-page-refresh'
      const leading = '[data-conversation-header-leading]'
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
        [${key}][data-refresh-rail] { margin-inline-start: -16px; transform: translateY(8px); }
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
        const opener = find('[data-sidebar-opener]')
        const toggle = find('[data-sidebar-toggle]')
        const rail = toggle?.closest('[data-sidebar-collapsed]:not([data-sidebar-drawer])')
        const header = find(leading)
        // The rail is too narrow for another button. The leading seat of the
        // immediately neighboring header keeps both controls at the top left.
        button.toggleAttribute('data-refresh-rail', Boolean(rail && !opener))
        if (opener) {
          if (button.previousElementSibling !== opener) opener.after(button)
        } else if (toggle && !rail) {
          if (button.nextElementSibling !== toggle) toggle.before(button)
        } else if (header) {
          if (button.parentNode !== header) header.append(button)
        } else button.remove()
      }
      function schedule() { if (frame === null) frame = window.requestAnimationFrame(paint) }
      const observer = new MutationObserver(records => {
        if (records.some(record => record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes]
          .some(node => node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))))) schedule()
      })
      observer.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['inert', 'hidden', 'aria-hidden', 'lang', 'data-sidebar-collapsed', 'data-sidebar-drawer']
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

    return { apply(ctx) {
      ctx.effect(mount, 'dsh-general-enhancements')
      ctx.effect(mountPageRefresh, 'dsh-general-page-refresh')
    } }
  }
})
