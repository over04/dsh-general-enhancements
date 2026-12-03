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
  toolId?: string
  readings: Map<number, Reading>
  controller?: AbortController
  timer?: number
  paused?: boolean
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
  const thinkHeader = '[data-variant="think"] [data-disclosure-header]'
  const metaSelector = '[data-dsh-general-request-meta]'
  const byteSelector = '[' + marker + ']'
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
    ${metaSelector} {
      display: flex; justify-content: flex-end; align-items: center; gap: 6px;
      margin: 0 0 4px;
    }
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
  let mountedLabels = new Set<Element>()
  const visible = (node: Element) => !node.closest(
    '[hidden], [inert], [aria-hidden="true"], [data-turn-process-hidden="true"], ' +
    '[data-turn-process-inline="true"], [data-chat-motion="collapse"]',
  ) && node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible'
  const inTranscript = (node: Element, chat: Element) => node.closest(chatSelector) === chat &&
    !node.closest('[data-chat-turn-spacer], [data-turn-tail], [data-chat-flow-kind="turn-tail"], [data-composer-seat]')
  const format = (bytes: number) => bytes < 1000 ? Math.floor(bytes) + ' B' : (Math.floor(bytes / 100) / 10).toFixed(1) + ' KB'

  const stepKey = (turn: number, step: number) => '14:assistant-step' + turn + ':' + step

  function halt(meter: Meter) {
    meter.controller?.abort()
    if (meter.timer !== undefined) window.clearTimeout(meter.timer)
    meter.controller = undefined
    meter.timer = undefined
  }

  function pausePolling(record: SessionRecord) {
    for (const meter of record.meters.values()) {
      if (meter.controller) meter.paused = true
      halt(meter)
    }
  }

  function startPolling(record: SessionRecord, meter: Meter) {
    if (meter.controller) return
    meter.paused = false
    meter.controller = new AbortController()
    void poll(record, meter, meter.controller)
  }

  function pruneReadings(desired: Set<Element>) {
    // Also release labels in native subtrees that were removed wholesale.
    for (const label of mountedLabels) if (!desired.has(label)) label.remove()
    mountedLabels = desired
    for (const label of document.querySelectorAll(byteSelector)) {
      if (!desired.has(label)) label.remove()
    }
    document.querySelectorAll(metaSelector + ':empty').forEach(seat => seat.remove())
  }

  function follow(record: SessionRecord, turn: number, step: number) {
    const key = stepKey(turn, step)
    let meter = record.meters.get(key)
    if (!meter) {
      meter = { key, turn, step, allow: true, readings: new Map() }
      record.meters.set(key, meter)
    }
    if (meter.allow) startPolling(record, meter)
    return meter
  }

  function rememberTool(record: SessionRecord, {turn, step, callId}: DshToolEventData) {
    if (typeof turn !== 'number' || typeof step !== 'number' || !callId) return false
    const meter = record.meters.get(stepKey(turn, step))
    if (!meter || meter.toolId) return false
    meter.toolId = callId
    return true
  }

  function tokenFormat(n: number) {
    n = Math.max(1, Math.floor(n))
    if (n < 1000) return String(n)
    const scale = n < 1000000 ? 1000 : 1000000
    return (Math.floor(n * 10 / scale) / 10).toFixed(1) + (scale === 1000 ? 'K' : 'M')
  }

  function resumeSteps(record: SessionRecord) {
    // A binding can arrive after the current step starts. Never start a meter
    // for a completed step merely because it was loaded from history.
    const entries = record.source.getSnapshot().entries
    for (let i = entries.length - 1; i >= 0; i--) {
      const event = entries[i].event
      if (event.type === 'step/end' || event.type === 'turn/end' || event.type === 'assistant/message') break
      if (event.type === 'step/start' && typeof event.data.turn === 'number' && typeof event.data.step === 'number') {
        follow(record, event.data.turn, event.data.step)
        break
      }
    }
    // A tool-only request may have committed its tool call while we were away.
    // Recover its exact owner from the step-tagged event, not the rendered order.
    if ([...record.meters.values()].some(meter => meter.paused && !meter.toolId)) {
      for (const {event} of entries) if (event.type === 'tool/call') rememberTool(record, event.data)
    }
    // A request that we were already measuring can finish while its view is
    // away. Give only those paused meters a bounded poll for their final bytes.
    for (const meter of record.meters.values()) {
      if (!meter.paused) continue
      meter.nativeEnded ??= performance.now()
      meter.allow = false
      startPolling(record, meter)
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
    if (change.kind === 'replace') { pausePolling(record); resumeSteps(record); schedule(); return }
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
      if (event.type === 'tool/call' && rememberTool(record, event.data)) changed = true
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
          meter.toolId = undefined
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
      if (chunk?.type === 'tool-call-delta' && chunk.id) meter.toolId ??= String(chunk.id)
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
    let seat = node.querySelector(':scope > ' + metaSelector)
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
        const headers = node.querySelectorAll(thinkHeader)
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
      if (!visible(chat) || chat.matches('[data-content-phase]:not([data-content-phase="active"])')) continue
      const id = chat.getAttribute('data-conversation-session')
      if (!id || views.has(id)) continue
      const source = sessions.binding(id)?.eventSource
      if (!source) continue
      views.set(id, chat)
      if (records.get(id)?.source !== source) {
        const previous = records.get(id)
        if (previous) { previous.detach(); pausePolling(previous) }
        let output = outputBySession.get(id)
        if (!output) outputBySession.set(id, output = new Map())
        let meters = metersBySession.get(id)
        if (!meters) metersBySession.set(id, meters = new Map())
        const record: SessionRecord = {id, source, output, meters, detach: () => unsubscribe()}
        const unsubscribe = source.subscribe(() => consume(record, source.getSnapshot().change))
        records.set(id, record)
        resumeSteps(record)
      }
    }
    let animating = false
    const desired = new Set<Element>()
    const now = performance.now()
    for (const [id, record] of records) {
      const chat = views.get(id)
      if (!chat) {
        record.detach()
        pausePolling(record)
        records.delete(id)
        continue
      }
      if (record.output.size || chat.querySelector('[' + tokenMarker + ']'))
        renderTokens(chat, record.output)
      if (!record.meters.size) continue
      const responses = new Map<string, Element>()
      const reasoning = new Map<string, Element>()
      for (const node of chat.querySelectorAll(assistantSelector)) {
        if (!inTranscript(node, chat) || !visible(node)) continue
        const key = node.getAttribute('data-chat-node-key')
        if (!key) continue
        const part = node.getAttribute('data-chat-group-part')
        if (part !== 'response' && !reasoning.has(key)) {
          const header = [...node.querySelectorAll(thinkHeader)].find(header =>
            header.closest(assistantSelector) === node && !header.closest(callSelector) &&
            inTranscript(header, chat) && visible(header))
          if (header) reasoning.set(key, header)
        }
        // A native step can have an empty shell (e.g. a tool-only response).
        // The plugin's own meta row must never make that shell an anchor.
        if (part !== 'reasoning' && !responses.has(key) && node.querySelector(
          ':scope > :not(' + metaSelector + ', [data-slot="conversation.chat.node"]:empty)',
        )) responses.set(key, node)
      }
      const tools = new Map<string, Element | null>()
      for (const node of chat.querySelectorAll(callSelector)) {
        if (!inTranscript(node, chat)) continue
        const id = node.getAttribute('data-chat-call-id')
        if (!id) continue
        // A duplicated call id (even on a folded row) is not a safe anchor.
        const header = !tools.has(id) && visible(node)
          ? [...node.querySelectorAll('[data-disclosure-header]')].find(header =>
            header.closest(callSelector) === node && inTranscript(header, chat) && visible(header))
          : undefined
        tools.set(id, header ?? null)
      }
      for (const meter of record.meters.values()) {
        const item = [...meter.readings.values()].at(-1)
        if (!item) continue
        // Only mount on this session's exact step or its first tool call.
        // While neither is present, keep the bytes in memory, not in the flow.
        const tool = meter.toolId ? tools.get(meter.toolId) : undefined
        const toolTurn = tool?.closest('[data-chat-turn]')?.getAttribute('data-chat-turn')
        let anchor = reasoning.get(meter.key) ?? responses.get(meter.key)
          ?? (toolTurn == null || toolTurn === String(meter.turn) ? tool : undefined)
        if (!anchor) continue
        if (anchor.matches(assistantSelector)) anchor = metricSeat(anchor)
        const label = item.label ??= makeLabel('live')
        const state = item.ended || meter.stopped || (!meter.controller && meter.nativeEnded !== undefined) ? 'settled' : 'live'
        if (label.getAttribute(marker) !== state) label.setAttribute(marker, state)
        if (!label.hasAttribute('data-dsh-general-request-id')) label.setAttribute('data-dsh-general-request-id', String(item.id))
        const exact = item.total + ' B'
        if (label.title !== exact) label.title = exact
        animating = paint(item, label, now) || animating
        if (label.parentNode !== anchor) anchor.append(label)
        desired.add(label)
      }
    }
    pruneReadings(desired)
    if (animating) schedule()
  }

  function schedule() {
    if (!dead && animation === null) animation = window.requestAnimationFrame(reconcile)
  }
  const ownerSelector = assistantSelector + ', ' + callSelector
  const selector = chatSelector + ', ' + ownerSelector + ', [data-disclosure-header], ' + byteSelector
  const observer = new MutationObserver(changes => {
    if (changes.some(change => change.type === 'attributes' ||
        [...change.addedNodes, ...change.removedNodes].some(node => node instanceof Element &&
          (node.matches(selector) || node.querySelector(selector) ||
            (change.target instanceof Element && change.target.closest(ownerSelector)))))) schedule()
  })
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true,
    attributeFilter: ['data-state', 'data-conversation-session', 'data-content-phase', 'data-chat-node-key',
      'data-chat-flow-kind', 'data-chat-group-part', 'data-chat-turn', 'data-chat-call-id', 'data-turn-process-hidden',
      'data-turn-process-inline', 'data-chat-motion', 'data-composer-seat', 'data-turn-tail',
      'aria-expanded', 'hidden', 'aria-hidden', 'inert'] })
  function visibilityChanged() {
    if (document.hidden) {
      for (const record of records.values()) { record.detach(); pausePolling(record) }
      records.clear()
      pruneReadings(new Set())
    }
    schedule()
  }
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('resize', schedule)
  reconcile()
  return () => {
    dead = true
    observer.disconnect()
    document.removeEventListener('visibilitychange', visibilityChanged)
    if (animation !== null) window.cancelAnimationFrame(animation)
    for (const record of records.values()) { record.detach(); pausePolling(record) }
    window.removeEventListener('resize', schedule)
    pruneReadings(new Set())
    document.querySelectorAll('[' + tokenMarker + '], ' + metaSelector).forEach(label => label.remove())
    style.remove()
  }
}

