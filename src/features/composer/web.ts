import {resumeIdPrefix} from './stopped.js'

const cardSelector = '[data-composer-card]'
const editorSelector = '[data-composer-input][contenteditable="true"]'
const marker = 'data-dsh-general-composer'
const expanded = 'data-dsh-general-expanded'
const footer = 'data-dsh-general-composer-footer'
const saveMarker = 'data-dsh-general-composer-save'
const overlay = `div[data-composer-overlay]:not([${footer}])`
const vars = ['height', 'width', 'center', 'bottom'] as const
const styleText = `
  /* Chat keys input-message nodes by their durable id, including on replay. */
  [data-chat-flow-kind="turn-trigger"][data-chat-node-key*="${resumeIdPrefix}"] { display: none !important; }
  /* Claude hides the native SVG and draws Return via ::after. Only undo that swap on Resume. */
  body[data-dsh-claude-style] [data-composer-card] button[data-dsh-claude-control][data-dsh-general-resume]::after {
    content: none !important; display: none !important;
  }
  body[data-dsh-claude-style] [data-composer-card] button[data-dsh-claude-control][data-dsh-general-resume] > svg {
    display: block !important;
  }
  /* In a touch chat, keep the whole native composer seat at the scrollport
     floor even when a collapsed turn would place its normal-flow box higher.
     No viewport event writes or scroll position changes are needed. */
  @media (pointer: coarse) {
    [data-conversation-content][data-content-phase="active"]
      [data-conversation-scroll]:has([data-chat-flow]):not(:has([data-conversation-composer-overlay], [data-trajectory-scroll])) > [data-composer-seat] {
      inset-block-start: calc(100% - var(--dsh-composer-height, 100%));
    }
  }
  [${marker}] {
    appearance: none; position: absolute; inset-block-start: 6px; inset-inline-end: 8px;
    display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0;
    border-radius: var(--dsw-radius-md, 8px); background: transparent;
    color: var(--dsw-alias-label-secondary, CanvasText); cursor: pointer; touch-action: manipulation;
  }
  [${marker}][hidden], [${footer}][hidden] { display: none; }
  [${marker}]:hover { color: var(--dsw-alias-label-primary, CanvasText); background: var(--dsw-alias-interactive-bg-hover, ButtonFace); }
  [${marker}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  ${cardSelector}:has(> [${marker}]:not([hidden])):not([${expanded}]) [data-input-scroll] { padding-inline-end: 40px; }
  ${cardSelector}[${expanded}] {
    position: fixed; inset: auto;
    left: var(--dsh-general-center);
    top: var(--dsh-general-bottom);
    translate: -50% -100%;
    display: grid; grid-template: minmax(0, 1fr) auto auto / minmax(0, 1fr);
    gap: 6px; margin: 0; padding: 12px 0 8px;
    width: var(--dsh-general-width);
    height: var(--dsh-general-height);
    max-width: none; max-height: none; overflow: visible;
    color: var(--dsw-alias-label-primary, inherit);
    /* The original card supplies the native surface, elevation, radius,
       editor font and scrollbar tokens in both themes. */
  }
  ${cardSelector}[${expanded}]::backdrop { background: rgb(14 18 27 / 12%); }
  ${cardSelector}[${expanded}] > :not([data-input-scroll], [${footer}], ${overlay}) { display: none !important; }
  ${cardSelector}[${expanded}] > ${overlay} {
    position: relative; inset: auto; grid-area: 2 / 1; height: auto; min-height: 0;
    margin-inline: 10px;
  }
  ${cardSelector}[${expanded}] > ${overlay}:not(:has([data-trigger-menu], [role="dialog"])) { display: none; }
  ${cardSelector}[${expanded}] > ${overlay} :is([data-trigger-menu], [role="dialog"]) {
    position: relative; inset: auto;
    max-height: max(0px, min(228px, calc(var(--dsh-general-height) * .45),
                 calc(var(--dsh-general-height) - 140px))) !important;
  }
  ${cardSelector}[${expanded}] > [data-input-scroll] {
    grid-area: 1 / 1; min-height: 0; max-height: none;
    overflow-y: auto; overscroll-behavior: contain;
  }
  ${cardSelector}[${expanded}] [data-input-scroll] > div,
  ${cardSelector}[${expanded}] [data-composer-input] { min-height: 100%; }
  [${footer}] {
    grid-area: 3 / 1; display: flex; align-items: center; justify-content: space-between;
    gap: 8px; padding-inline: 12px;
    color: var(--dsw-alias-label-tertiary, CanvasText);
    font-size: var(--dsh-content-font-size-secondary, 13px);
  }
  [${saveMarker}] {
    appearance: none; display: inline-flex; align-items: center; justify-content: center;
    gap: 5px; min-height: 34px; padding: 0 12px; border: 0; border-radius: 999px;
    font: 500 var(--dsh-content-font-size-secondary, 13px)/1.2 var(--dsw-font-family, system-ui);
    background: var(--dsw-alias-button-info-fill, Highlight);
    color: var(--dsw-alias-label-on-color, HighlightText);
    cursor: pointer; touch-action: manipulation;
  }
  @media (hover: hover) {
    [${saveMarker}]:hover { background: var(--dsw-alias-button-info-hover, Highlight); }
  }
  [${saveMarker}]:focus-visible { outline: 2px solid var(--dsw-alias-label-primary, currentColor); outline-offset: 2px; }
  @media (pointer: coarse) {
    [${marker}] { width: 44px; height: 44px; }
    [${saveMarker}] { min-height: 44px; padding-inline: 15px; }
    ${cardSelector}:has(> [${marker}]:not([hidden])):not([${expanded}]) [data-input-scroll] { padding-inline-end: 50px; }
  }
`
const openIcon = 'M13 5h6v6m0-6-8 8M7 7H5v12h12v-2'
const checkIcon = 'm5 12 4 4L19 6'

function icon(d: string, size: number) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  for (const [key, value] of Object.entries({d, fill:'none', stroke:'currentColor', 'stroke-width':'2',
    'stroke-linecap':'round', 'stroke-linejoin':'round'})) path.setAttribute(key, value)
  svg.append(path)
  return svg
}

export function mountComposer() {
  if (typeof HTMLElement.prototype.showPopover !== 'function') return
  const entries = new Map<HTMLElement, ReturnType<typeof attach>>()
  const style = document.createElement('style')
  style.setAttribute('data-dsh-general-composer-style', '')
  style.textContent = styleText
  document.head.append(style)
  const viewport = window.visualViewport
  let frame: number | null = null
  let closeActive: ((restoreFocus?: boolean) => void) | undefined

  function attach(card: HTMLElement, editor: HTMLElement) {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    const capture = { ...options, capture: true }
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute(marker, '')
    button.setAttribute('aria-haspopup', 'dialog')
    button.setAttribute('data-composer-overlay', '')
    button.append(icon(openIcon, 16))
    const bar = document.createElement('div')
    bar.setAttribute(footer, '')
    bar.setAttribute('data-composer-overlay', '')
    bar.hidden = true
    const title = document.createElement('span')
    title.setAttribute('aria-hidden', 'true')
    const save = document.createElement('button')
    save.type = 'button'
    save.setAttribute(saveMarker, '')
    const saveLabel = document.createTextNode('')
    save.append(icon(checkIcon, 15), saveLabel)
    bar.append(title, save)
    const saved = new Map<string, [HTMLElement, string | null]>()
    function setAttribute(node: HTMLElement, name: string, value: string) {
      saved.set(name, [node, node.getAttribute(name)])
      node.setAttribute(name, value)
    }

    let native: DOMRect | undefined
    let open = false
    let composing = false
    let justComposed = 0
    function updateViewport() {
      if (!open || !native) return
      const width = viewport?.width || window.innerWidth
      const height = viewport?.height || window.innerHeight
      const x = viewport?.offsetLeft || 0
      const y = viewport?.offsetTop || 0
      const touch = window.matchMedia('(pointer: coarse)').matches
      const inset = touch ? 8 : 16
      const panelWidth = Math.max(0, Math.min(width - 2 * inset, touch ? 640 : Math.max(native.width, 560)))
      const panelHeight = Math.max(0, Math.min(height - 2 * inset, touch ? Math.max(280, height * .49) : Math.max(320, height * .52), 480))
      const center = Math.min(x + width - inset - panelWidth / 2, Math.max(x + inset + panelWidth / 2, native.x + native.width / 2))
      const floor = y + height - inset
      const bottom = touch ? floor : Math.min(floor, Math.max(native.bottom, y + panelHeight + inset))
      const box = {width: panelWidth, height: panelHeight, center, bottom}
      for (const v of vars) card.style.setProperty('--dsh-general-' + v, box[v] + 'px')
    }
    function paint() {
      const zh = (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh')
      const name = zh ? '编辑消息' : 'Edit message'
      const label = zh ? '展开编辑' : 'Expand editor'
      title.textContent = name
      bar.hidden = !open
      saveLabel.data = zh ? '保存' : 'Save'
      button.hidden = open || !editor.matches(editorSelector)
      button.setAttribute('aria-label', label)
      button.title = label
      button.setAttribute('aria-expanded', String(open))
      if (open) card.setAttribute('aria-label', name)
    }
    function close(restoreFocus = true) {
      if (!open) return
      open = false
      if (closeActive === close) closeActive = undefined
      if (card.matches(':popover-open')) card.hidePopover()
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
      native = card.getBoundingClientRect()
      open = true
      closeActive = close
      card.setAttribute(expanded, '')
      setAttribute(card, 'role', 'dialog')
      setAttribute(card, 'aria-label', '')
      setAttribute(editor, 'enterkeyhint', 'enter')
      updateViewport()
      paint()
      try {
        setAttribute(card, 'popover', 'manual')
        card.showPopover()
      } catch {
        close(false)
        return
      }
      // Synchronous focus keeps this a trusted tap on mobile Safari.
      editor.focus({ preventScroll: true })
    }
    const isComposing = (event: KeyboardEvent | InputEvent) => event.isComposing || ('keyCode' in event && event.keyCode === 229) || composing || performance.now() < justComposed
    editor.addEventListener('compositionstart', () => { composing = true }, capture)
    editor.addEventListener('compositionend', () => { composing = false; justComposed = performance.now() + 80 }, capture)
    editor.addEventListener('blur', () => { composing = false }, options)
    function handleEnter(event: KeyboardEvent | InputEvent) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (editor.getAttribute('contenteditable') !== 'true') return
      // Accept the native highlighted suggestion without handing an empty
      // selection to DSH's Enter-to-send fallback.
      if (!('ctrlKey' in event) || (!event.ctrlKey && !event.metaKey && !event.altKey)) {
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
    document.addEventListener('pointerdown', event => {
      if (open && event.target instanceof Node && !card.contains(event.target)) close(false)
    }, capture)
    card.addEventListener('keydown', event => {
      if (!open || event.key !== 'Escape' || event.defaultPrevented || isComposing(event)) return
      event.preventDefault()
      close()
    }, options)
    function bindButton(control: HTMLButtonElement, activate: () => void) {
      const keepEditing = (event: Event) => {
        if (document.activeElement === editor) event.preventDefault()
      }
      control.addEventListener('pointerdown', keepEditing, options)
      control.addEventListener('mousedown', keepEditing, options)
      let touch: Touch | undefined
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
    card.append(button, bar)
    return { editor, button, paint, close, release() {
      close(false)
      controller.abort()
      bar.remove()
      button.remove()
    } }
  }

  function reconcile() {
    for (const [card, entry] of entries) {
      if (!entry.button.isConnected || entry.editor !== card.querySelector('[data-composer-input]')) {
        entry.release()
        entries.delete(card)
      } else {
        if (!entry.editor.matches(editorSelector) || card.closest('[data-content-phase]:not([data-content-phase="active"])')) entry.close(false)
        entry.paint()
      }
    }
    for (const card of document.querySelectorAll<HTMLElement>(cardSelector)) {
      if (entries.has(card)) continue
      const editor = card.querySelector<HTMLElement>(editorSelector)
      if (editor && card.querySelector('[data-input-scroll]'))
        entries.set(card, attach(card, editor))
    }
  }

  const observer = new MutationObserver(records => {
    if (frame !== null || !records.some(record => (record.type === 'attributes' &&
      (record.target === document.documentElement || (record.target instanceof Element && record.target.matches('[data-composer-input], [data-content-phase]')))) ||
      [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element &&
        (node.matches(cardSelector + ', [data-composer-input], [' + marker + ']') || node.querySelector(cardSelector + ', [data-composer-input]'))))) return
    frame = window.requestAnimationFrame(() => { frame = null; reconcile() })
  })
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['lang', 'contenteditable', 'data-content-phase'] })
  reconcile()
  return () => {
    observer.disconnect()
    if (frame !== null) window.cancelAnimationFrame(frame)
    for (const entry of entries.values()) entry.release()
    entries.clear()
    style.remove()
  }
}
