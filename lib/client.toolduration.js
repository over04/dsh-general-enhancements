window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  chunk: 'client.toolduration.js',
  factory() {
    const attr = 'data-dsh-general-tool-duration'
    const marker = '[' + attr + ']'
    const chatSelector = '[data-conversation-content][data-conversation-session]'
    const callSelector = '[data-chat-call-id]'
    const rowSelector = ':is([data-program-call],[data-tool],[data-sample="bash"])[data-state]'
    const headerSelector = '[data-disclosure-header]'

    // Consume native lifecycle events, not transient model-argument deltas.
    function makeTimingIndex() {
      const calls = new Map(), stepEnds = new Set(), turnEnds = new Set()
      const stepKey = ({turn, step}) => turn + ':' + step
      function apply(entries) {
        let changed = false
        for (const {event} of entries) {
          const {type, data, time} = event
          if (type === 'step/end') { stepEnds.add(stepKey(data)); changed = true; continue }
          if (type === 'turn/end') { turnEnds.add(data.turn); changed = true; continue }
          const start = type === 'tool/call' || type === 'tool/ptc-dispatch-start'
          if (!start && type !== 'tool/result' && type !== 'tool/ptc-dispatch') continue
          // Compaction replaces result text later; that event is not a settlement.
          if (type === 'tool/result' && event.surfaceOp?.op === 'replace') continue
          const id = data.subCallId ?? (start ? data.callId : (data.message?.source?.callId ?? data.message?.callId))
          if (typeof id !== 'string' || !Number.isFinite(time)) continue
          changed = true
          const timing = calls.get(id) ?? {}
          calls.set(id, timing)
          if (start) {
            timing.start = time
            timing.root = data.rootCallId
            if (!timing.root) { timing.turn = data.turn; timing.step = data.step }
          } else {
            // A result can be replayed; retain the original closing time.
            if (timing.end !== undefined) continue
            timing.end = time
            timing.skipped = ['ABORTED_BEFORE_DISPATCH', 'TOOL_NOT_STARTED', 'TOOL_OUTCOME_UNKNOWN']
              .includes(data.error?.code)
          }
        }
        return changed
      }
      function read(id, state, now) {
        const timing = calls.get(id)
        if (!timing || timing.start === undefined || timing.skipped || state === 'preparing') return
        if (timing.end !== undefined) {
          if (timing.end >= timing.start) return {ms: timing.end - timing.start, live: false}
          return
        }
        const root = calls.get(timing.root ?? id)
        // Do not keep ticking a stale DOM row after its containing step ends.
        // Without a matching result there is no authoritative duration to save.
        if (state !== 'running' || (root && (root.end !== undefined ||
          stepEnds.has(stepKey(root)) || turnEnds.has(root.turn)))) return
        return {ms: Math.max(0, now - timing.start), live: true}
      }
      return {apply, read}
    }

    function display(ms, live, zh = false) {
      const sec = zh ? '秒' : 's', min = zh ? '分' : 'm', hour = zh ? '小时' : 'h'
      const gap = zh ? '' : ' '
      if (ms < 1000) return (live ? '0' : '<1') + sec
      const seconds = Math.floor(ms / 1000)
      if (seconds < 60) return seconds + sec
      const minutes = Math.floor(seconds / 60)
      if (minutes < 60) return minutes + min + gap + (seconds % 60) + sec
      const hours = Math.floor(minutes / 60)
      return hours + hour + gap + (minutes % 60) + min
    }

    function mount(sessions) {
      const records = new Map(), seats = new Map()
      const style = document.createElement('style')
      style.textContent = `
        ${marker} {
          flex: 0 0 auto; order: 1; align-self: center;
          margin-inline-start: 8px;
          min-inline-size: 0; max-inline-size: 30%;
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
          font-size: .72rem; line-height: 1;
          font-variant-numeric: tabular-nums; text-align: end;
          color: var(--dsw-alias-label-tertiary, CanvasText);
          pointer-events: none;
        }
        ${headerSelector}:has(> ${marker}) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
        :is(${headerSelector},[data-sample="bash"]):has(> ${marker}) > [data-dsh-general-interrupt] {
          margin-inline-start: 4px;
        }
        [data-sample="bash"] > ${marker} { margin-inline-start: auto; padding-inline-start: 8px; }
      `
      document.head.append(style)
      let dead = false, frame = null, ticker = null
      const chinese = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh')

      function connect(id, source) {
        const prior = records.get(id)
        if (prior?.source === source) return prior
        prior?.detach()
        const record = { source, timings: makeTimingIndex() }
        let previous
        function update() {
          const current = source.getSnapshot()
          if (previous === current) return
          const delta = current.change
          let changed = false
          if (previous && Number.isSafeInteger(previous.revision) &&
              previous.revision + 1 === current.revision && delta?.kind === 'append') {
            changed = record.timings.apply(delta.entries)
          } else if (!(previous && Number.isSafeInteger(previous.revision) &&
              previous.revision + 1 === current.revision && delta?.kind === 'settle-assistant')) {
            // Prepend, replace and missed revisions invalidate scan order.
            record.timings = makeTimingIndex()
            record.timings.apply(current.entries)
            changed = true
          }
          previous = current
          if (changed) schedule()
        }
        record.detach = source.subscribe(update)
        records.set(id, record)
        update()
        return record
      }

      function renderSeat(header, index, session, id, state, now) {
        const value = index.read(id, state, now)
        if (!value) return
        let seat = seats.get(header)
        if (seat && (seat.id !== id || seat.session !== session)) {
          seat.label.remove()
          seat = undefined
        }
        if (!seat) {
          const label = document.createElement('span')
          seat = {label, id, session}
          paint(seat, value)
          header.append(label)
          seats.set(header, seat)
        } else {
          paint(seat, value)
          if (seat.label.parentNode !== header) header.append(seat.label)
        }
        seat.index = index
        seat.rowState = state
        seat.live = value.live
        return seat
      }

      function paint(seat, {ms, live}) {
        const mode = live ? 'live' : 'settled'
        if (seat.label.getAttribute(attr) !== mode) seat.label.setAttribute(attr, mode)
        const label = display(ms, live, chinese())
        if (seat.label.textContent !== label) seat.label.textContent = label
        if (!live && seat.label.title !== ms + ' ms') seat.label.title = ms + ' ms'
        else if (live && seat.label.hasAttribute('title')) seat.label.removeAttribute('title')
      }

      function tick() {
        const now = Date.now()
        for (const seat of seats.values()) if (seat.live) {
          const value = seat.index.read(seat.id, seat.rowState, now)
          if (value?.live) paint(seat, value)
          else schedule()
        }
      }

      function reconcile() {
        frame = null
        if (dead) return
        const touched = new Set(), active = new Set()
        let running = false
        const now = Date.now()
        if (!document.hidden) for (const chat of document.querySelectorAll(chatSelector)) {
          if (chat.closest('[hidden],[inert],[aria-hidden="true"]') || !chat.getClientRects().length) continue
          const sessionId = chat.getAttribute('data-conversation-session')
          const source = sessionId && sessions.binding(sessionId)?.eventSource
          if (!source) continue
          active.add(sessionId)
          const {timings} = connect(sessionId, source)
          // Use only the keyed, real tool row. In particular a collapsed PTC
          // mirror has no call wrapper of its own and is not its parent's title.
          const targets = new Map()
          for (const row of chat.querySelectorAll(rowSelector)) {
            const root = row.closest(callSelector)
            if (!root || row.closest(chatSelector) !== chat ||
                row.closest('[data-current-subcall],[hidden],[inert],[aria-hidden="true"]')) continue
            const program = row.hasAttribute('data-program-call')
            const priority = program ? 3 : row.hasAttribute('data-sample') ? 2 : 1
            if ((targets.get(root)?.priority ?? 0) >= priority) continue
            const header = row.hasAttribute('data-sample') ? row :
              Array.from(row.querySelectorAll(headerSelector)).find(item =>
                item.closest(callSelector) === root && item.closest(rowSelector) === row)
            if (header) targets.set(root, {header, row, priority})
          }
          for (const [root, {header, row}] of targets) {
            const seat = renderSeat(header, timings, sessionId, root.getAttribute('data-chat-call-id'), row.getAttribute('data-state'), now)
            if (seat) { touched.add(header); running ||= seat.live }
          }
        }
        for (const [header, seat] of seats) if (!touched.has(header)) {
          seat.label.remove()
          seats.delete(header)
        }
        for (const [id, record] of records) if (!active.has(id)) {
          record.detach()
          records.delete(id)
        }
        if (running && ticker === null) ticker = window.setInterval(tick, 250)
        if (!running && ticker !== null) { window.clearInterval(ticker); ticker = null }
      }

      function schedule() {
        if (!dead && frame === null) frame = window.requestAnimationFrame(reconcile)
      }
      const watched = [chatSelector, callSelector, rowSelector, headerSelector].join(',')
      const observer = new MutationObserver(changes => {
        if (changes.some(change => change.type === 'attributes'
          ? change.target.matches(watched) || change.target.querySelector(watched)
          : [...change.addedNodes, ...change.removedNodes].some(node =>
            node.nodeType === 1 && (node.matches(watched) || node.querySelector(watched))))) schedule()
      })
      observer.observe(document.documentElement, {subtree: true, childList: true, attributes: true,
        attributeFilter: ['data-state','data-chat-call-id','data-conversation-session','hidden','inert','aria-hidden']})
      document.addEventListener('visibilitychange', schedule)
      schedule()
      return () => {
        dead = true
        observer.disconnect()
        document.removeEventListener('visibilitychange', schedule)
        if (frame !== null) window.cancelAnimationFrame(frame)
        if (ticker !== null) window.clearInterval(ticker)
        for (const record of records.values()) record.detach()
        for (const seat of seats.values()) seat.label.remove()
        records.clear()
        seats.clear()
        style.remove()
      }
    }

    return {mount, makeTimingIndex, display}
  },
})
