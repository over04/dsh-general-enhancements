interface DshToolDeadline {startedAt: number; timeoutMs: number | null; limit: number}
interface DshToolTiming {start?: number; end?: number; skipped?: boolean; root?: string; turn?: number; step?: number}
interface DshToolReading {ms: number; live: boolean; timeoutMs?: number}
interface DshToolTimingIndex {
  apply(entries: readonly DshToolEventEntry[]): boolean
  applyDeadlines(rows: readonly unknown[], replace?: boolean): boolean
  read(id: string, state: string | null, now: number): DshToolReading | undefined
}
interface DshToolDurationSession {
  source: DshToolEventSource
  timings: DshToolTimingIndex
  controller: AbortController | null
  nextDeadlineCheck: number
  detach(): void
}
interface DshToolDurationSeat {
  label: HTMLSpanElement
  session: string
  id: string
  index: DshToolTimingIndex
  rowState: string | null
  live: boolean
}

window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  chunk: 'client.toolduration.js',
  factory() {
    const attr = 'data-dsh-general-tool-duration'
    const marker = '[' + attr + ']'
    const chatSelector = '[data-conversation-content][data-conversation-session]'
    const callSelector = '[data-chat-call-id]'
    const mirrorSelector = '[data-current-subcall]'
    const toolOwnerSelector = callSelector + ',' + mirrorSelector
    const rowSelector = ':is([data-program-call],[data-tool],[data-sample="bash"])[data-state]'
    const headerSelector = '[data-disclosure-header]'

    function makeTimingIndex(deadlines = new Map<string, DshToolDeadline>()): DshToolTimingIndex {
      const calls = new Map<string, DshToolTiming>(), stepEnds = new Set<string>(), turnEnds = new Set<number>()
      function applyDeadlines(rows: readonly unknown[], replace = false) {
        let changed = false
        const seen = new Set<string>()
        for (const row of rows) {
          if (typeof row !== 'object' || row === null) continue
          const {callId, startedAt, timeoutMs} = row as Record<string, unknown>
          if (typeof callId !== 'string' || typeof startedAt !== 'number' ||
              !Number.isFinite(startedAt) || startedAt < 0 ||
              (timeoutMs !== null && (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) ||
                timeoutMs <= 0 || !Number.isFinite(startedAt + timeoutMs)))) continue
          // If multiple execution layers enforce a limit, the earliest deadline wins.
          seen.add(callId)
          const limit = timeoutMs === null ? Infinity : startedAt + timeoutMs
          const prior = deadlines.get(callId)
          if (prior && (prior.limit < limit && !replace || (prior.limit === limit && prior.startedAt === startedAt))) continue
          deadlines.set(callId, {startedAt, timeoutMs, limit})
          const earliest = deadlines.keys().next()
          if (deadlines.size > 512 && !earliest.done) deadlines.delete(earliest.value)
          changed = true
        }
        if (replace) for (const [id, value] of deadlines) {
          if (!seen.has(id) && value.timeoutMs !== null) {
            deadlines.set(id, {startedAt:value.startedAt,timeoutMs:null,limit:Infinity})
            changed = true
          }
        }
        return changed
      }
      const stepKey = ({turn, step}: Pick<DshToolTiming, 'turn' | 'step'>) => turn + ':' + step
      function apply(entries: readonly DshToolEventEntry[]) {
        let changed = false
        for (const {event} of entries) {
          const {type, data, time, surfaceOp} = event
          if (type === 'step/end') { stepEnds.add(stepKey(data)); changed = true; continue }
          if (type === 'turn/end') {
            if (data.turn !== undefined) { turnEnds.add(data.turn); changed = true }
            continue
          }
          const start = type === 'tool/call' || type === 'tool/ptc-dispatch-start'
          if (!start && type !== 'tool/result' && type !== 'tool/ptc-dispatch') continue
          // Compaction replaces result text later; that event is not a settlement.
          if (type === 'tool/result' && typeof surfaceOp === 'object' && surfaceOp?.op === 'replace') continue
          const id = data.subCallId ?? (start ? data.callId : (data.message?.source?.callId ?? data.message?.callId))
          if (typeof id !== 'string' || !Number.isFinite(time)) continue
          changed = true
          const timing: DshToolTiming = calls.get(id) ?? {}
          calls.set(id, timing)
          if (start) {
            timing.start = time
            timing.root = data.rootCallId
            if (!timing.root) { timing.turn = data.turn; timing.step = data.step }
          } else {
            // A result can be replayed; retain the original closing time.
            if (timing.end !== undefined) continue
            timing.end = time
            timing.skipped = data.error?.code !== undefined &&
              ['ABORTED_BEFORE_DISPATCH', 'TOOL_NOT_STARTED', 'TOOL_OUTCOME_UNKNOWN'].includes(data.error.code)
          }
        }
        return changed
      }
      function read(id: string, state: string | null, now: number): DshToolReading | undefined {
        const timing = calls.get(id)
        if (!timing || timing.start === undefined || timing.skipped || state === 'preparing') return
        const deadline = deadlines.get(id)
        const startedAt = deadline?.startedAt ?? timing.start
        if (timing.end !== undefined) {
          if (timing.end >= startedAt) return {ms: timing.end - startedAt, live: false}
          return
        }
        const root = calls.get(timing.root ?? id)
        // Without a matching result there is no authoritative duration to save.
        if (state !== 'running' || (root && (root.end !== undefined || stepEnds.has(stepKey(root))
          || (root.turn !== undefined && turnEnds.has(root.turn))))) return
        const timeoutMs = deadline?.timeoutMs
        return {ms: Math.max(0, now - startedAt), live: true,
          ...(timeoutMs != null ? {timeoutMs} : {})}
      }
      return {apply, applyDeadlines, read}
    }


    function display(ms: number, live: boolean, zh = false) {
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

    function displayTimeout(timeoutMs: number, zh = false) {
      if (timeoutMs < 1000) return timeoutMs + (zh ? '毫秒' : 'ms')
      const seconds = timeoutMs / 1000 % 60, minutes = Math.floor(timeoutMs / 60_000) % 60
      const hours = Math.floor(timeoutMs / 3_600_000)
      const parts = []
      if (hours) parts.push(hours + (zh ? '小时' : 'h'))
      if (minutes) parts.push(minutes + (zh ? '分' : 'm'))
      if (seconds) parts.push(Number(seconds.toFixed(3)) + (zh ? '秒' : 's'))
      return parts.join(zh ? '' : ' ')
    }

    function durationText({ms, live, timeoutMs}: DshToolReading, zh = false) {
      const elapsed = display(ms, live, zh)
      return live && timeoutMs != null ? elapsed + ' / ' + displayTimeout(timeoutMs, zh) : elapsed
    }

    function mount(sessions: DshToolSessions) {
      const records = new Map<string, DshToolDurationSession>(), seats = new Map<Element, DshToolDurationSeat>()
      const style = document.createElement('style')
      style.textContent = `
        ${marker} {
          flex: 0 0 auto; order: 2; align-self: center;
          margin-inline-start: 8px;
          white-space: nowrap;
          font-size: .72rem; line-height: 1;
          font-variant-numeric: tabular-nums; text-align: end;
          color: var(--dsw-alias-label-tertiary, CanvasText);
          pointer-events: none;
        }
        ${headerSelector}:has(> ${marker}) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
        :is(${headerSelector},[data-sample="bash"]):has(> ${marker}) > [data-dsh-general-interrupt] {
          order: 3; margin-inline-start: 4px;
        }
        [data-sample="bash"] > ${marker} { margin-inline-start: auto; padding-inline-start: 8px; }
        [data-sample="bash"]:has(> ${marker}) > [data-dsh-general-output-tokens="tool"] {
          margin-inline-start: auto; padding-inline-start: 8px;
        }
        [data-sample="bash"]:has(> [data-dsh-general-output-tokens="tool"]) > ${marker} {
          margin-inline-start: 4px; padding-inline-start: 0;
        }
      `
      document.head.append(style)
      let dead = false, frame: number | null = null, ticker: number | null = null
      const chinese = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh')

      function connect(id: string, source: DshToolEventSource) {
        const prior = records.get(id)
        if (prior?.source === source) return prior
        if (prior) detach(prior)
        const deadlines = new Map<string, DshToolDeadline>()
        const record: DshToolDurationSession = { source, timings: makeTimingIndex(deadlines), controller: null,
          nextDeadlineCheck: 0, detach: () => {} }
        let previous: DshToolSessionSnapshot | undefined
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
            record.timings = makeTimingIndex(deadlines)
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

      function detach(record: DshToolDurationSession) {
        record.detach()
        record.controller?.abort()
      }

      function followDeadline(session: string, now: number) {
        const record = records.get(session)
        if (!record || record.controller || now < record.nextDeadlineCheck) return
        const controller = new AbortController()
        record.controller = controller
        const url = new URL('api/dsh-general-enhancements/tool-deadline', document.baseURI)
        url.searchParams.set('session', session)
        void fetch(url, {cache:'no-store', signal:controller.signal}).then(async (response) => {
          if (!response.ok) {
            record.nextDeadlineCheck = Date.now() + 5000
            return
          }
          const rows: unknown = await response.json()
          if (!controller.signal.aborted && records.get(session) === record && Array.isArray(rows) &&
              record.timings.applyDeadlines(rows, true)) schedule()
        }).catch(() => {
          record.nextDeadlineCheck = Date.now() + 5000
        }).finally(() => {
          if (record.controller === controller) record.controller = null
          record.nextDeadlineCheck = Math.max(record.nextDeadlineCheck, Date.now() + 500)
        })
      }

      function renderSeat(header: Element, index: DshToolTimingIndex, session: string,
          id: string, state: string | null, now: number) {
        const value = index.read(id, state, now)
        if (!value) return
        let seat = seats.get(header)
        if (seat && (seat.id !== id || seat.session !== session)) {
          seat.label.remove()
          seat = undefined
        }
        if (!seat) {
          const label = document.createElement('span')
          seat = {label, id, session, index, rowState: state, live: value.live}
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

      function paint(seat: DshToolDurationSeat, value: DshToolReading) {
        const {ms, live} = value
        const mode = live ? 'live' : 'settled'
        if (seat.label.getAttribute(attr) !== mode) seat.label.setAttribute(attr, mode)
        const label = durationText(value, chinese())
        if (seat.label.textContent !== label) seat.label.textContent = label
        if (!live && seat.label.title !== ms + ' ms') seat.label.title = ms + ' ms'
        else if (live && seat.label.hasAttribute('title')) seat.label.removeAttribute('title')
      }

      function tick() {
        const now = Date.now()
        for (const seat of seats.values()) if (seat.live) {
          const value = seat.index.read(seat.id, seat.rowState, now)
          if (value?.live) {
            paint(seat, value)
            followDeadline(seat.session, now)
          }
          else schedule()
        }
      }

      function reconcile() {
        frame = null
        if (dead) return
        const touched = new Set<Element>(), active = new Set<string>()
        let running = false
        const now = Date.now()
        if (!document.hidden) for (const chat of document.querySelectorAll(chatSelector)) {
          if (chat.closest('[hidden],[inert],[aria-hidden="true"]') || !chat.getClientRects().length) continue
          const sessionId = chat.getAttribute('data-conversation-session')
          if (!sessionId) continue
          const source = sessions.binding(sessionId)?.eventSource
          if (!source) continue
          active.add(sessionId)
          const {timings} = connect(sessionId, source)
          // A collapsed PTC mirror has no call wrapper but carries its own subcall
          // ID. Its displayed deadline must never be joined to the parent program.
          const targets = new Map<Element, {header: Element; row: Element; priority: number}>()
          for (const row of chat.querySelectorAll(rowSelector)) {
            const root = row.closest(toolOwnerSelector)
            const mirror = root?.hasAttribute('data-current-subcall')
            const concealed = row.closest('[hidden],[inert],[aria-hidden="true"]')
            // DSH intentionally makes its visible collapsed subcall mirror inert.
            if (!root || row.closest(chatSelector) !== chat || (concealed && !(mirror &&
                concealed === root && !root.closest('[hidden],[aria-hidden="true"]') &&
                !root.parentElement?.closest('[inert]')))) continue
            const program = row.hasAttribute('data-program-call')
            const priority = program ? 3 : row.hasAttribute('data-sample') ? 2 : 1
            if ((targets.get(root)?.priority ?? 0) >= priority) continue
            const header = row.hasAttribute('data-sample') ? row :
              Array.from(row.querySelectorAll(headerSelector)).find(item =>
                item.closest(toolOwnerSelector) === root && item.closest(rowSelector) === row)
            if (header) targets.set(root, {header, row, priority})
          }
          for (const [root, {header, row}] of targets) {
            const id = root.getAttribute('data-chat-call-id') ?? root.getAttribute('data-current-subcall')
            if (id === null) continue
            const seat = renderSeat(header, timings, sessionId, id, row.getAttribute('data-state'), now)
            if (seat) {
              touched.add(header)
              if (seat.live) { running = true; followDeadline(sessionId, now) }
            }
          }
        }
        for (const [header, seat] of seats) if (!touched.has(header)) {
          seat.label.remove()
          seats.delete(header)
        }
        for (const [id, record] of records) if (!active.has(id)) {
          detach(record)
          records.delete(id)
        }
        if (running && ticker === null) ticker = window.setInterval(tick, 250)
        if (!running && ticker !== null) { window.clearInterval(ticker); ticker = null }
      }

      function schedule() {
        if (!dead && frame === null) frame = window.requestAnimationFrame(reconcile)
      }
      const watched = [chatSelector, toolOwnerSelector, rowSelector, headerSelector].join(',')
      const observer = new MutationObserver(changes => {
        if (changes.some(change => change.type === 'attributes'
          ? change.target instanceof Element && (change.target.matches(watched) || change.target.querySelector(watched))
          : [...change.addedNodes, ...change.removedNodes].some(node =>
            node instanceof Element && (node.matches(watched) || node.querySelector(watched))))) schedule()
      })
      observer.observe(document.documentElement, {subtree: true, childList: true, attributes: true,
        attributeFilter: ['data-state','data-chat-call-id','data-current-subcall','data-conversation-session','hidden','inert','aria-hidden']})
      document.addEventListener('visibilitychange', schedule)
      schedule()
      return () => {
        dead = true
        observer.disconnect()
        document.removeEventListener('visibilitychange', schedule)
        if (frame !== null) window.cancelAnimationFrame(frame)
        if (ticker !== null) window.clearInterval(ticker)
        for (const record of records.values()) detach(record)
        for (const seat of seats.values()) seat.label.remove()
        records.clear()
        seats.clear()
        style.remove()
      }
    }

    return {mount, makeTimingIndex, display, durationText}
  },
})

