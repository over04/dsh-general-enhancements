/** Place one action beside Installed's native Refresh; never alter Discover. */
const toolbarSelector = '[data-plugin-toolbar][data-plugin-header-part="toolbar"]'
const refreshSelector = '[data-icon="dsw-icon-refresh-outline-regular"]'
export const installedAnchor = 'data-dsh-general-installed-updates'

export function watchInstalled(doc: Document,publish: (anchor: HTMLElement | null) => void): () => void {
  let anchor: HTMLElement | null = null
  let toolbar: HTMLElement | null = null
  let frame = 0
  function clear() {
    toolbar = null
    if (anchor) { anchor.remove(); anchor = null; publish(null) }
  }
  function choose() {
    frame = 0
    if (toolbar?.isConnected && !toolbar.hidden && anchor?.parentElement === toolbar) return
    clear()
    for (const candidate of doc.querySelectorAll<HTMLElement>(toolbarSelector)) {
      if (candidate.hidden || candidate.querySelector('['+installedAnchor+']')) continue
      const refresh = candidate.querySelector(refreshSelector)?.closest('button')
      if (!refresh) continue
      let beside: Element = refresh
      while (beside.parentElement && beside.parentElement !== candidate) beside = beside.parentElement
      if (beside.parentElement !== candidate) continue
      anchor = doc.createElement('span')
      anchor.setAttribute(installedAnchor,'')
      candidate.insertBefore(anchor,beside.nextSibling)
      toolbar = candidate
      publish(anchor)
      break
    }
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(choose) }
  const observer = new MutationObserver(mutations => {
    if (toolbar?.isConnected && !toolbar.hidden && anchor?.parentElement === toolbar) return
    if (anchor || mutations.some(item =>
      item.target instanceof Element && item.target.closest(toolbarSelector) ||
      [...item.addedNodes].some(node => node instanceof Element &&
        (node.matches(toolbarSelector) || node.querySelector(toolbarSelector) !== null)),
    )) schedule()
  })
  observer.observe(doc.body ?? doc.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
  choose()
  return () => { observer.disconnect(); cancelAnimationFrame(frame); clear() }
}
