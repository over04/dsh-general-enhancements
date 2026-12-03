interface Reading {
  id: number
  total: number
  shown: number
  paintedAt?: number
  ended?: boolean
  label?: HTMLSpanElement
}
interface Meter {
  key: string
  turn: number
  step: number
  allow: boolean
  toolIds: Set<string>
  readings: Map<number, Reading>
  controller?: AbortController
  timer?: number
  early?: HTMLDivElement
  nativeEnded?: number
  stopped?: boolean
  finalProbe?: boolean
  tokenFinished?: boolean
  attempt?: string
  retryOf?: string
}
interface ToolTokens {call: string; count: number}
interface OutputCounts {reasoning: number; text: number; tools: ToolTokens[]; profile?: string}
interface TokenReading extends OutputCounts {attempt: string; finished: boolean}
interface WireSample {id: number; bytes: number; ended: boolean}
interface SessionRecord {
  id: string
  source: DshToolEventSource
  output: Map<string, OutputCounts>
  meters: Map<string, Meter>
  detach(): void
}
type DecoratedCount = ['reasoning' | 'text' | 'tool', number, string | undefined]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readMetrics(raw: unknown): {samples: WireSample[]; tokens?: TokenReading} {
  if (!isRecord(raw)) return {samples: []}
  const samples: WireSample[] = []
  if (Array.isArray(raw.samples)) for (const item of raw.samples) {
    if (!isRecord(item) || typeof item.id !== 'number' || typeof item.bytes !== 'number' ||
        !Number.isSafeInteger(item.id) || !Number.isSafeInteger(item.bytes) || item.bytes < 1) continue
    samples.push({id: item.id, bytes: item.bytes, ended: item.ended === true})
  }
  const value = raw.tokens
  if (!isRecord(value) || typeof value.attempt !== 'string' ||
      typeof value.reasoning !== 'number' || !Number.isSafeInteger(value.reasoning) ||
      typeof value.text !== 'number' || !Number.isSafeInteger(value.text)) return {samples}
  const tools: ToolTokens[] = []
  if (Array.isArray(value.tools)) for (const item of value.tools) {
    if (isRecord(item) && typeof item.call === 'string' && typeof item.count === 'number' &&
        Number.isSafeInteger(item.count) && item.count > 0) tools.push({call: item.call, count: item.count})
  }
  return {samples, tokens: {attempt: value.attempt, reasoning: value.reasoning, text: value.text, tools,
    finished: value.finished === true, profile: typeof value.profile === 'string' ? value.profile : undefined}}
}

// Count only incremental model arguments from DSH's existing session feed.
export function mountModelMetrics(sessions: DshToolSessions) {
  const marker = 'data-dsh-general-request-bytes'
  const tokenMarker = 'data-dsh-general-output-tokens'
  const assistantSelector = '[data-chat-flow-kind="assistant-step"][data-chat-node-key]'
  const outputBySession = new Map<string, Map<string, OutputCounts>>()
  const callSelector = '[data-chat-call-id]'
  const chatSelector = '[data-conversation-content][data-conversation-session]'
  const records = new Map<string, SessionRecord>()
  const metersBySession = new Map<string, Map<string, Meter>>()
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
  let animation: number | null = null
  let dead = false
  const visible = (node: Element) => node.getClientRects().length > 0 &&
    !node.closest('[hidden], [inert], [aria-hidden="true"]')
  const format = (bytes: number) => bytes < 1000 ? Math.floor(bytes) + ' B' : (Math.floor(bytes / 100) / 10).toFixed(1) + ' KB'

  const stepKey = (turn: number, step: number) => '14:assistant-step' + turn + ':' + step

  function halt(meter: Meter) {
    meter.controller?.abort()
    if (meter.timer !== undefined) window.clearTimeout(meter.timer)
    meter.controller = undefined
    meter.timer = undefined
  }

  function clearActive(record: SessionRecord) {
    for (const meter of record.meters.values()) {
      halt(meter)
      meter.early?.remove()
      meter.early = undefined
    }
  }

  function follow(record: SessionRecord, turn: number, step: number) {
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

  function tokenFormat(n: number) {
    n = Math.max(1, Math.floor(n))
    if (n < 1000) return String(n)
    const scale = n < 1000000 ? 1000 : 1000000
    return (Math.floor(n * 10 / scale) / 10).toFixed(1) + (scale === 1000 ? 'K' : 'M')
  }

  function resumeOpenStep(record: SessionRecord) {
    // A new session's binding can arrive just after the step starts.
    // Resume only an open step, never a completed request from history.
    const entries = record.source.getSnapshot().entries
    for (let i = entries.length - 1; i >= 0; i--) {
      const event = entries[i].event
      if (event.type === 'step/end' || event.type === 'turn/end') return
      if (event.type === 'step/start' && typeof event.data.turn === 'number' && typeof event.data.step === 'number') {
        follow(record, event.data.turn, event.data.step)
        return
      }
    }
  }

  function settleStep(record: SessionRecord, turn: number | undefined, step: number | undefined) {
    if (typeof turn !== 'number' || typeof step !== 'number' || !Number.isSafeInteger(turn) || !Number.isSafeInteger(step)) return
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

  function consume(record: SessionRecord, change: DshToolSessionSnapshot['change']) {
    if (!change) return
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
      if (event.type === 'step/start' && typeof turn === 'number' && typeof step === 'number') follow(record, turn, step)
      if (event.type === 'assistant/message') settleStep(record, turn, step)
      if (event.type === 'turn/end') {
        for (const meter of record.meters.values()) if (meter.turn === turn) {
          meter.nativeEnded ??= performance.now()
          meter.allow = false
          meter.stopped = /^(aborted|interrupted)$/.test(event.data.reason?.kind ?? '')
        }
        changed = true
      }
      if (event.type === 'step/end' && typeof turn === 'number' && typeof step === 'number') {
        const meter = record.meters.get(stepKey(turn, step))
        if (meter) {
          meter.nativeEnded ??= performance.now()
          meter.allow = false
        }
      }
      if (event.type === 'llm/retry' && typeof turn === 'number' && typeof step === 'number') {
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
      if (event.type !== 'assistant/live-chunk' || typeof turn !== 'number' || typeof step !== 'number') continue
      const { attemptId, chunk } = event.data
      const meter = follow(record, turn, step)
      meter.attempt = attemptId
      if (chunk?.type === 'tool-call-delta' && chunk.id) meter.toolIds.add(String(chunk.id))
      changed = true
    }
    if (changed) schedule()
  }

  async function poll(record: SessionRecord, meter: Meter, controller: AbortController) {
    if (controller.signal.aborted) return
    try {
      const url = new URL('api/dsh-general-enhancements/model-wire', document.baseURI)
      url.searchParams.set('session', record.id)
      url.searchParams.set('turn', String(meter.turn))
      url.searchParams.set('step', String(meter.step))
      const response = await fetch(url, { cache: 'no-store', signal: controller.signal })
      if (controller.signal.aborted) return
      if (response.status === 403 || response.status === 404) { meter.allow = false; halt(meter); return }
      const result = response.ok ? await response.json() : {}
      if (controller.signal.aborted) return
      const {samples, tokens} = readMetrics(result)
      if (tokens && tokens.attempt !== meter.retryOf &&
          (meter.attempt === undefined || tokens.attempt === meter.attempt) &&
          Number.isSafeInteger(tokens.reasoning) && Number.isSafeInteger(tokens.text)) {
        meter.tokenFinished = tokens.finished === true
        record.output.set(meter.key,{reasoning:tokens.reasoning,text:tokens.text,tools:tokens.tools,profile:tokens.profile})
      }
      for (const sample of samples) {
        if (!Number.isSafeInteger(sample.id) || !Number.isSafeInteger(sample.bytes) || sample.bytes < 1) continue
        const item: Reading = meter.readings.get(sample.id) ?? { id: sample.id, total: 0, shown: 0 }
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

  function paint(call: Reading, label: HTMLSpanElement, now: number) {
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

  function makeLabel(status: 'live' | 'settled') {
    const label = document.createElement('span')
    label.setAttribute(marker, status)
    label.setAttribute('aria-hidden', 'true')
    return label
  }

  function metricSeat(node: Element) {
    let seat = node.querySelector(':scope > [data-dsh-general-request-meta]')
    if (!seat) {
      seat = document.createElement('div')
      seat.setAttribute('data-dsh-general-request-meta', '')
    }
    if (node.firstElementChild !== seat) node.prepend(seat)
    return seat
  }

  function renderTokens(chat: Element, values: ReadonlyMap<string, OutputCounts>) {
    const desired = new Map<Element, DecoratedCount>()
    for (const node of chat.querySelectorAll(assistantSelector)) {
      if (node.closest(chatSelector) !== chat) continue
      const counts = values.get(node.getAttribute('data-chat-node-key') ?? '')
      if (!counts) continue
      const part = node.getAttribute('data-chat-group-part')
      if (counts.reasoning && part !== 'response') {
        const headers = node.querySelectorAll('[data-variant="think"] [data-disclosure-header]')
        if (headers.length) desired.set(headers[headers.length - 1], ['reasoning', counts.reasoning, counts.profile])
      }
      if (counts.text && part !== 'reasoning') desired.set(metricSeat(node), ['text', counts.text, counts.profile])
    }
    const toolCounts = new Map<string, DecoratedCount>()
    for (const counts of values.values()) if (Array.isArray(counts.tools)) {
      for (const item of counts.tools) if (typeof item.call === 'string' && Number.isSafeInteger(item.count) && item.count>0) {
        toolCounts.set(item.call,['tool',item.count,counts.profile])
      }
    }
    if (toolCounts.size) for (const root of chat.querySelectorAll(callSelector)) {
      if (root.closest(chatSelector) !== chat) continue
      const count = toolCounts.get(root.getAttribute('data-chat-call-id') ?? '')
      if (!count) continue
      const owned = (node: Element) => node.closest(callSelector) === root
      const header = [...root.querySelectorAll('[data-disclosure-header]')].find(owned)
        ?? [...root.querySelectorAll('[data-sample][data-state]')].find(owned)
      if (header) desired.set(header,count)
    }
    for (const label of chat.querySelectorAll('[' + tokenMarker + ']')) {
      if (label.closest(chatSelector) === chat && (!label.parentElement || !desired.has(label.parentElement))) label.remove()
    }
    for (const [parent, [kind, count, profile]] of desired) {
      let label = parent.querySelector<HTMLSpanElement>(':scope > [' + tokenMarker + ']')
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
    const views = new Map<string, Element>()
    if (!document.hidden) for (const chat of document.querySelectorAll(chatSelector)) {
      if (!visible(chat)) continue
      const id = chat.getAttribute('data-conversation-session')
      const source = id && sessions.binding(id)?.eventSource
      if (!id || !source) continue
      views.set(id, chat)
      if (records.get(id)?.source !== source) {
        const previous = records.get(id)
        if (previous) { previous.detach(); clearActive(previous) }
        let output = outputBySession.get(id)
        if (!output) outputBySession.set(id, output = new Map())
        let meters = metersBySession.get(id)
        if (!meters) metersBySession.set(id, meters = new Map())
        const record: SessionRecord = {id, source, output, meters, detach: () => unsubscribe()}
        const unsubscribe = source.subscribe(() => consume(record, source.getSnapshot().change))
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
      const anchors = new Map<string | null, Element>()
      const reasoning = new Map<string | null, Element>()
      for (const node of chat.querySelectorAll(assistantSelector)) {
        if (node.closest(chatSelector) !== chat || !node.firstElementChild || !visible(node)) continue
        const key = node.getAttribute('data-chat-node-key')
        const part = node.getAttribute('data-chat-group-part')
        const think = node.querySelector('[data-variant="think"] [data-disclosure-header]')
        if (think && visible(think)) reasoning.set(key, think)
        if (part !== 'reasoning') anchors.set(key, node)
      }
      const tools = new Map<string | null, Element>()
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
            const floor: Element | null = chat.querySelector('[data-chat-turn-spacer]')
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
          item.label.setAttribute('data-dsh-general-request-id', String(item.id))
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
        [...change.addedNodes, ...change.removedNodes].some(node => node instanceof Element &&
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

