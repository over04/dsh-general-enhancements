window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  factory() {
    const cardSelector = '[data-composer-card]'
    const editorSelector = '[data-composer-input][contenteditable="true"]'
    const marker = 'data-dsh-general-composer'
    const expanded = 'data-dsh-general-expanded'
    const styleText = `
      [${marker}] {
        appearance: none; position: absolute; inset-block-start: 4px; inset-inline-end: 6px;
        display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0;
        border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-specific-input-major, Canvas);
        color: var(--dsw-alias-label-secondary, CanvasText); cursor: pointer; touch-action: manipulation;
      }
      [${marker}][hidden] { display: none; }
      [${marker}]:hover { color: var(--dsw-alias-label-primary, CanvasText); background: var(--dsw-alias-interactive-bg-hover, ButtonFace); }
      [${marker}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
      ${cardSelector}:has(> [${marker}]) [data-input-scroll] { padding-inline-end: 40px; }
      ${cardSelector}[${expanded}] [data-input-scroll] {
        box-sizing: border-box;
        height: clamp(72px, calc(var(--dsh-general-viewport, 100dvh) * .52), 34rem);
        max-height: none;
        min-height: 0;
      }
      ${cardSelector}[${expanded}] [data-composer-input] {
        min-height: clamp(72px, calc(var(--dsh-general-viewport, 100dvh) * .52), 34rem);
      }
      @media (pointer: coarse) {
        [${marker}] { width: 44px; height: 44px; }
        ${cardSelector}:has(> [${marker}]) [data-input-scroll] { padding-inline-end: 50px; }
      }
    `
    const arrows = {
      open: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6',
      close: 'M3 9h6V3m12 6h-6V3M9 21v-6H3m12 6v-6h6M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6'
    }

    function mount() {
      const entries = new Map()
      const style = document.createElement('style')
      style.textContent = styleText
      document.head.append(style)
      const viewport = window.visualViewport
      let frame = null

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
        svg.append(path)
        button.append(svg)

        let open = false
        let composing = false
        let justComposed = 0
        function updateViewport() {
          if (open && viewport && viewport.height > 0)
            card.style.setProperty('--dsh-general-viewport', viewport.height + 'px')
        }
        function paint() {
          const zh = (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh')
          const label = zh ? (open ? '还原输入框' : '放大输入框') : (open ? 'Restore composer size' : 'Expand composer')
          button.setAttribute('aria-label', label)
          button.title = label
          button.setAttribute('aria-pressed', String(open))
          path.setAttribute('d', open ? arrows.close : arrows.open)
          card.toggleAttribute(expanded, open)
          if (open) updateViewport()
          else card.style.removeProperty('--dsh-general-viewport')
        }
        const isComposing = (event) => event.isComposing || event.keyCode === 229 || composing || performance.now() < justComposed
        editor.addEventListener('compositionstart', () => { composing = true }, capture)
        editor.addEventListener('compositionend', () => { composing = false; justComposed = performance.now() + 80 }, capture)
        editor.addEventListener('blur', () => { composing = false }, options)
        function newline(event) {
          event.preventDefault()
          event.stopImmediatePropagation()
          if (editor.getAttribute('contenteditable') !== 'true') return
          // Use the editor's existing native line-break path. Lexical updates
          // the draft and selection; browser DOM and draft stay in sync.
          editor.dispatchEvent(new InputEvent('beforeinput', {
            bubbles: true, cancelable: true, composed: true, inputType: 'insertLineBreak'
          }))
        }
        editor.addEventListener('keydown', (event) => {
          if (!open || event.target !== editor || event.key !== 'Enter' || event.shiftKey || isComposing(event)) return
          newline(event)
        }, capture)
        editor.addEventListener('beforeinput', (event) => {
          if (!open || event.target !== editor || event.inputType !== 'insertParagraph' || isComposing(event)) return
          newline(event)
        }, capture)

        viewport?.addEventListener('resize', updateViewport, options)
        button.addEventListener('pointerdown', (event) => {
          if (document.activeElement === editor) event.preventDefault()
        }, options)
        button.addEventListener('click', () => { open = !open; paint() }, options)
        paint()
        card.append(button)
        return { editor, button, paint, release() {
          controller.abort()
          button.remove()
          card.removeAttribute(expanded)
          card.style.removeProperty('--dsh-general-viewport')
        } }
      }

      function reconcile() {
        for (const [card, entry] of entries) {
          const current = card.querySelector('[data-composer-input]')
          if (!card.isConnected || entry.editor !== current || !entry.button.isConnected) {
            entry.release()
            entries.delete(card)
          } else {
            entry.button.hidden = !current.matches(editorSelector)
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
        if (frame !== null || !records.some(record => record.type === 'attributes' ||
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

    return { apply(ctx) { ctx.effect(mount, 'dsh-general-enhancements') } }
  }
})
