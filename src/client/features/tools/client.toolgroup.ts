type DshGroupKind = 'read' | 'search'
interface DshGroupCall {name: string; step: string; path?: string}
interface DshGroupEntry {id: string; seat: Element; root: Element; step: string; kind: DshGroupKind; path?: string}
interface DshGroupSession {source: DshToolEventSource; calls: Map<string, DshGroupCall>; unsubscribe(): void}
interface DshGroupSummary {
  session: string
  button: HTMLButtonElement
  title: HTMLSpanElement
  entries: DshGroupEntry[]
  open: boolean
}

window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  chunk: 'client.toolgroup.js',
  factory() {
    const attr = 'data-dsh-general-tool-group'
    const folded = 'data-dsh-general-tool-group-folded'
    const marker = '[' + attr + ']'
    const chatSelector = '[data-conversation-content][data-conversation-session]'
    const callSelector = '[data-chat-call-id]'
    const rootSeat = '[data-chat-flow-kind="tool-call"]'
    const subcalls = '[data-subcalls]'
    const variants = new Map<string, DshGroupKind>([['read', 'read'], ['grep', 'search'], ['glob', 'search'], ['web_search', 'search']])
    const eligibleRow = Array.from(variants.keys(), name => '[data-tool="' + name + '"][data-state="ok"]').join(',')
    const nativeHidden = '[hidden], [inert], [aria-hidden="true"], [data-turn-process-hidden="true"]'
    const ignored = marker + ', [data-dsh-general-tool-preview], [data-dsh-general-tool-duration]'

    // Do not bridge an unknown row or a step boundary, even when its DOM is empty.
    function runs(children: readonly (DshGroupEntry | null | undefined)[]) {
      const result: DshGroupEntry[][] = []
      let pending: DshGroupEntry[] = []
      const flush = () => { if (pending.length > 1) result.push(pending); pending = [] }
      for (const entry of children) {
        if (entry === undefined) continue // Our own visual decorations are not native rows.
        if (entry === null) { flush(); continue }
        if (pending[0] && pending[0].step !== entry.step) flush()
        pending.push(entry)
      }
      flush()
      return result
    }

    function counts(entries: readonly Pick<DshGroupEntry, 'kind' | 'path'>[], chinese: boolean) {
      let reads = 0, searches = 0
      const paths = new Set<string>()
      for (const {kind, path} of entries) {
        if (kind === 'read') { reads++; if (path !== undefined) paths.add(path) }
        else searches++
      }
      const pieces = []
      if (reads) {
        const files = paths.size === reads
        pieces.push(chinese
          ? (files ? '读取 ' + reads + ' 个文件' : '读取 ' + reads + ' 次')
          : (files ? 'Read ' + reads + (reads === 1 ? ' file' : ' files') : reads + (reads === 1 ? ' read' : ' reads')))
      }
      if (searches) pieces.push(chinese ? '搜索 ' + searches + ' 次' : searches + (searches === 1 ? ' search' : ' searches'))
      return pieces.join(' · ')
    }

    function indexCalls(calls: Map<string, DshGroupCall>, entries: readonly DshToolEventEntry[]) {
      let changed = false
      for (const {event} of entries) {
        if (event.type !== 'tool/call') continue
        const {callId, turn, step, name, arguments: args} = event.data
        if (typeof callId !== 'string' || !Number.isSafeInteger(turn) || !Number.isSafeInteger(step)) continue
        if (!name || !variants.has(name)) { if (calls.delete(callId)) changed = true; continue }
        let path: string | undefined
        if (name === 'read' && typeof args === 'string' && args.length < 100_000) {
          try {
            const value: unknown = JSON.parse(args)
            const file = typeof value === 'object' && value !== null && 'file_path' in value ? value.file_path : undefined
            if (typeof file === 'string' && file !== '') path = file
          } catch { /* A malformed argument must not be interpreted as a path. */ }
        }
        calls.set(callId, {name, step: turn + ':' + step, path})
        changed = true
      }
      return changed
    }

    function describe(seat: Element, root: Element, step: string | null, calls: Map<string, DshGroupCall>): DshGroupEntry | null {
      if (seat.closest(nativeHidden)) return null
      if (root.querySelector(callSelector + ', ' + subcalls + ', [data-program-call], [data-current-subcall]')) return null
      // The renderer may put display:contents slot anchors around the native card.
      const rows = root.querySelectorAll('[data-tool][data-state]')
      const row = rows[0]
      if (rows.length !== 1 || row?.getAttribute('data-state') !== 'ok') return null
      const name = row.getAttribute('data-tool')
      const kind = name === null ? undefined : variants.get(name)
      if (!kind) return null
      const id = root.getAttribute('data-chat-call-id')
      if (id === null) return null
      const call = calls.get(id)
      if (!step && (!call || call.name !== name)) return null
      const nativeStep = step ?? call?.step
      return nativeStep ? {id, seat, root, step: nativeStep, kind, path: call?.path} : null
    }

    function mount(sessions: DshToolSessions) {
      const inputs = new Map<string, DshGroupSession>()
      const summaries = new Map<Element, DshGroupSummary>()
      const annotated = new Set<Element>()
      const style = document.createElement('style')
      style.textContent = `
        [${folded}]:has(${eligibleRow}):not(:has([data-tool][data-state]:not([data-state="ok"]), [data-program-call], [data-subcalls])) {
          display: none !important;
        }
        button${marker} {
          display: inline-flex; align-self: flex-start; align-items: center;
          gap: 7px; box-sizing: border-box; max-inline-size: 100%;
          min-block-size: 25px; min-inline-size: 0; padding: 2px 5px;
          background: transparent; border: 0; border-radius: 5px;
          font: inherit; font-size: .78rem; line-height: 1.35; text-align: start;
          color: var(--dsw-alias-label-secondary, CanvasText); cursor: pointer;
        }
        button${marker}:hover { background: var(--dsw-alias-fill-quaternary, transparent); }
        button${marker}:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
        button${marker} > svg { flex: 0 0 auto; }
        button${marker}[aria-expanded="true"] > svg { transform: rotate(90deg); }
        @media (pointer: coarse) { button${marker} { min-block-size: 32px; } }
      `
      document.head.append(style)
      let frame: number | null = null, dead = false

      function session(id: string, source: DshToolEventSource) {
        const previous = inputs.get(id)
        if (previous?.source === source) return previous
        previous?.unsubscribe()
        const input: DshGroupSession = {source, calls: new Map(), unsubscribe: () => {}}
        let snapshot: DshToolSessionSnapshot | undefined
        function update() {
          const next = source.getSnapshot()
          if (snapshot === next) return
          const consecutive = snapshot && Number.isSafeInteger(snapshot.revision) && snapshot.revision + 1 === next.revision
          let changed = false
          if (consecutive && next.change?.kind === 'append') {
            changed = indexCalls(input.calls, next.change.entries)
          } else if (!consecutive || next.change?.kind !== 'settle-assistant') {
            input.calls.clear()
            indexCalls(input.calls, next.entries)
            changed = true
          }
          snapshot = next
          if (changed) schedule()
        }
        input.unsubscribe = source.subscribe(update)
        inputs.set(id, input)
        update()
        return input
      }

      function schedule() {
        if (!dead && frame === null) frame = requestAnimationFrame(reconcile)
      }

      function setFold(group: DshGroupSummary, collapse: boolean) {
        group.button.setAttribute('aria-expanded', String(!collapse))
        for (const {seat} of group.entries) {
          seat.toggleAttribute(folded, collapse)
          if (collapse) annotated.add(seat)
          else annotated.delete(seat)
        }
      }

      function makeSummary(entries: DshGroupEntry[], session: string) {
        const button = document.createElement('button')
        button.type = 'button'
        button.setAttribute(attr, '')
        const ns = 'http://www.w3.org/2000/svg'
        const icon = document.createElementNS(ns, 'svg')
        icon.setAttribute('aria-hidden', 'true')
        icon.setAttribute('width', '9')
        icon.setAttribute('height', '9')
        icon.setAttribute('viewBox', '0 0 12 12')
        const line = document.createElementNS(ns, 'path')
        line.setAttribute('d', 'M4 2l4 4-4 4')
        line.setAttribute('stroke', 'currentColor')
        line.setAttribute('stroke-linecap', 'round')
        line.setAttribute('stroke-linejoin', 'round')
        line.setAttribute('stroke-width', '1.5')
        line.setAttribute('fill', 'none')
        icon.append(line)
        const title = document.createElement('span')
        button.append(icon, title)
        const group: DshGroupSummary = {button, title, entries, session, open: false}
        // Do not steal focus or hide an already opened native result if a group
        // forms during the current turn.
        group.open = entries.some(({seat, root}) => seat.contains(document.activeElement)
          || root.querySelector('[data-expandable][aria-expanded="true"]'))
        button.addEventListener('click', () => {
          group.open = !group.open
          setFold(group, !group.open)
        })
        return group
      }

      function reconcile() {
        frame = null
        if (dead) return
        const active = new Set<string>(), desired = new Map<Element, {entries: DshGroupEntry[]; id: string}>()
        const chinese = (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh')
        for (const chat of document.querySelectorAll(chatSelector)) {
          if (chat.closest(nativeHidden)) continue
          const id = chat.getAttribute('data-conversation-session')
          if (!id) continue
          const source = sessions.binding(id)?.eventSource
          if (!source) continue
          active.add(id)
          const {calls} = session(id, source)
          const parents = new Map<Element, boolean>()
          for (const root of chat.querySelectorAll(callSelector)) {
            if (root.closest(chatSelector) !== chat) continue
            const parent = root.parentElement
            if (parent?.matches(subcalls)) {
              if (parent.closest(callSelector)) parents.set(parent, true)
              continue
            }
            if (parent?.closest(callSelector)) continue
            const seat = root.closest(rootSeat)
            if (seat?.parentElement && seat.querySelector(callSelector) === root) parents.set(seat.parentElement, false)
          }
          for (const [parent, nested] of parents) {
            const candidates = Array.from(parent.children, seat => {
              if (seat.matches(ignored)) return undefined
              if (nested) return seat.matches(callSelector) ? describe(seat, seat, 'subcalls', calls) : null
              if (!seat.matches(rootSeat)) return null
              const root = seat.querySelector(callSelector)
              return root && describe(seat, root, null, calls)
            })
            for (const entries of runs(candidates)) {
              if (entries[0]) desired.set(entries[0].seat, {entries, id})
            }
          }
        }
        for (const [anchor, group] of summaries) {
          if (desired.get(anchor)?.id === group.session && desired.get(anchor)?.entries[0]?.id === group.entries[0]?.id) continue
          group.button.remove()
          summaries.delete(anchor)
        }
        const hide = new Set<Element>()
        for (const [anchor, {entries, id}] of desired) {
          let group = summaries.get(anchor)
          if (!group) {
            group = makeSummary(entries, id)
            summaries.set(anchor, group)
          }
          group.entries = entries
          if (group.button.nextElementSibling !== anchor) anchor.before(group.button)
          const label = counts(entries, chinese)
          if (group.title.textContent !== label) group.title.textContent = label
          if (!group.open && entries.some(({seat}) => seat.contains(document.activeElement))) group.open = true
          setFold(group, !group.open)
          if (!group.open) for (const {seat} of entries) hide.add(seat)
        }
        for (const seat of annotated) if (!hide.has(seat)) {
          seat.removeAttribute(folded)
          annotated.delete(seat)
        }
        for (const [id, input] of inputs) if (!active.has(id)) {
          input.unsubscribe()
          inputs.delete(id)
        }
      }

      const structural = [chatSelector, callSelector, rootSeat, subcalls, '[data-tool][data-state]', '[data-chat-flow-key]'].join(',')
      const observer = new MutationObserver(changes => {
        if (changes.some(change => change.type === 'attributes'
          ? change.target instanceof Element && (change.target === document.documentElement || change.target.matches(structural)
            || change.target.closest(chatSelector) || change.target.querySelector(chatSelector))
          : Array.from([...change.addedNodes, ...change.removedNodes]).some(node =>
            node instanceof Element && !node.matches(ignored) && (node.matches(structural) || node.querySelector(structural))))) schedule()
      })
      observer.observe(document.documentElement, {subtree: true, childList: true, attributes: true,
        attributeFilter: ['data-state', 'data-chat-call-id', 'hidden', 'inert', 'aria-hidden', 'data-turn-process-hidden', 'data-conversation-session', 'lang']})
      schedule()
      return () => {
        dead = true
        observer.disconnect()
        if (frame !== null) cancelAnimationFrame(frame)
        for (const input of inputs.values()) input.unsubscribe()
        for (const group of summaries.values()) group.button.remove()
        for (const seat of annotated) seat.removeAttribute(folded)
        style.remove()
      }
    }

    return {mount, runs, counts, indexCalls}
  }
})

