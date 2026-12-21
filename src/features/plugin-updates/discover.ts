/** Attach to the Discover toolbar verified on supported Web releases, without replacing the stock Refresh. */
const toolbarSelector = '[data-discover-toolbar]'
const refreshSelector = '[data-icon="dsw-icon-refresh-outline-regular"]'
export const anchorAttribute = 'data-dsh-general-discover-updates'

function buttonFor(icon: Element | null, toolbar: Element): HTMLButtonElement | null {
  const button = icon?.closest('button')
  return button instanceof HTMLButtonElement && toolbar.contains(button) ? button : null
}

export function watchDiscover(
  doc: Document, publish: (anchor: HTMLElement | null) => void, onRefresh: () => void,
): () => void {
  let anchor: HTMLElement | null = null
  let active: Element | null = null
  let frame = 0
  const choose = () => {
    frame = 0
    if (active?.isConnected && anchor?.parentElement === active) return
    clear()
    for (const toolbar of doc.querySelectorAll(toolbarSelector)) {
      const button = buttonFor(toolbar.querySelector(refreshSelector), toolbar)
      if (!button || toolbar.querySelector('[' + anchorAttribute + ']')) continue
      let before: Element = button
      while (before.parentElement && before.parentElement !== toolbar) before = before.parentElement
      if (before.parentElement !== toolbar) continue
      anchor = doc.createElement('span')
      anchor.setAttribute(anchorAttribute, '')
      toolbar.insertBefore(anchor, before)
      active = toolbar
      active.addEventListener('click', click, true)
      publish(anchor)
      break
    }
  }
  function click(event: Event) {
    const toolbar = active
    const target = event.target instanceof Element ? event.target : null
    const hit = target?.closest('button')
    if (toolbar && hit && hit === buttonFor(hit.querySelector(refreshSelector), toolbar) && !hit.hasAttribute('disabled'))
      onRefresh()
  }
  function clear() {
    active?.removeEventListener('click', click, true)
    active = null
    if (anchor) {
      anchor.remove()
      anchor = null
      publish(null)
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(choose)
  }
  const observer = new MutationObserver(mutations => {
    if (anchor?.isConnected && active?.isConnected) return
    if (anchor || mutations.some(item =>
      item.target instanceof Element && item.target.closest(toolbarSelector) ||
      [...item.addedNodes].some(node => node instanceof Element &&
        (node.matches(toolbarSelector) || node.querySelector(toolbarSelector) !== null)),
    )) schedule()
  })
  observer.observe(doc.body, {childList: true, subtree: true})
  choose()
  return () => { observer.disconnect(); cancelAnimationFrame(frame); clear() }
}
