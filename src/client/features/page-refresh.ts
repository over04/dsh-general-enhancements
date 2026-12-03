// Put the action in the expanded sidebar itself, including the mobile
// drawer; the collapsed rail and the conversation header stay native.
export function mountPageRefresh() {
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

  const visible = (node: Element) => !node.closest('[hidden], [inert], [aria-hidden="true"]') &&
    node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible'
  const find = (query: string) => Array.from(document.querySelectorAll(query)).find(visible)
  let frame: number | null = null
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
      .some(node => node instanceof Element && (node.matches(selector) || node.querySelector(selector))))) schedule()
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

