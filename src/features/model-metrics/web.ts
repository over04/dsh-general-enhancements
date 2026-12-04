import {modelWirePath, type TokenReading, type ToolTokens, type WireSample} from '../../shared/metrics.js'
import {activeConversations, callSelector, chatSelector, inTranscript, visible} from '../../web/conversation.js'

interface Reading {
  total: number
  shown: number
  paintedAt?: number
  targetAt?: number
}
interface RequestReading {
  id: number
  attempt?: string
  up: Reading
  down: Reading
  uploadEnded: boolean
  ended: boolean
}
interface Meter {
  key: string
  turn: number
  step: number
  allow: boolean
  toolId?: string
  committedToolId?: string
  wire?: RequestReading
  output?: TokenReading
  counters: Map<string, Reading>
  controller?: AbortController
  timer?: number
  paused?: boolean
  nativeEnded?: number
  stopped?: boolean
  finalProbe?: boolean
  attempt?: string
  retryOf?: string
  retryWireId?: number
}
type BrowserWireSample = Omit<WireSample, 'attempt'> & {attempt?: string}
interface SessionRecord {
  id: string
  source: DshToolEventSource
  meters: Map<string, Meter>
  detach(): void
}
interface PaintJob {reading: Reading; format: (n: number) => string}
const newReading = (): Reading => ({total: 0, shown: 0})
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
const attemptId = (v: unknown) => typeof v === 'string' || typeof v === 'number' ? String(v) : undefined

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readMetrics(raw: unknown): {samples: BrowserWireSample[]; tokens?: TokenReading} {
  if (!isRecord(raw)) return {samples: []}
  const samples: BrowserWireSample[] = []
  if (Array.isArray(raw.samples)) for (const item of raw.samples) {
    if (!isRecord(item) || !count(item.id) || !count(item.bytes)) continue
    const sent = count(item.sent) ? item.sent : 0
    if (!item.bytes && !sent) continue
    samples.push({id: item.id, attempt: attemptId(item.attempt), bytes: item.bytes, sent,
      uploadEnded: item.uploadEnded === true, ended: item.ended === true})
  }
  const value = raw.tokens
  if (!isRecord(value) || !count(value.reasoning) || !count(value.text)) return {samples}
  const attempt = attemptId(value.attempt)
  if (attempt === undefined) return {samples}
  const tools: ToolTokens[] = []
  if (Array.isArray(value.tools)) for (const item of value.tools) {
    if (isRecord(item) && typeof item.call === 'string' && typeof item.count === 'number' &&
        Number.isSafeInteger(item.count) && item.count > 0) tools.push({call: item.call, count: item.count})
  }
  return {samples, tokens: {attempt, reasoning: value.reasoning, text: value.text, tools,
    finished: value.finished === true, profile: typeof value.profile === 'string' ? value.profile : undefined}}
}

// The host counts; the browser only binds and animates numeric readings.
export function mountModelMetrics(sessions: DshToolSessions) {
  const marker = 'data-dsh-general-request-bytes'
  const tokenMarker = 'data-dsh-general-output-tokens'
  const assistantSelector = '[data-chat-flow-kind="assistant-step"][data-chat-node-key]'
  const uploadMarker = 'data-dsh-general-upload-bytes'
  const thinkHeader = '[data-variant="think"] [data-disclosure-header]'
  const metaSelector = '[data-dsh-general-request-meta]'
  const railSelector = '[data-dsh-general-metric-rail]'
  const wrappers = metaSelector + ', ' + railSelector
  const rowSelector = ':is([data-disclosure-header], [data-sample])'
  const records = new Map<string, SessionRecord>()
  const metersBySession = new Map<string, Map<string, Meter>>()
  const style = document.createElement('style')
  style.textContent =     `
    :is([${marker}], [${uploadMarker}], [${tokenMarker}]) {
      flex: none; font: 400 .75rem/1.2 var(--dsw-font-family, system-ui);
      font-variant-numeric: tabular-nums; white-space: nowrap;
      color: var(--dsw-alias-label-secondary, #707770);
      direction: ltr; unicode-bidi: isolate; text-align: end;
    }
    [${tokenMarker}] { order: 0; }
    [${uploadMarker}] { order: 1; }
    [${marker}] { order: 2; }
    :is(${wrappers}) {
      display: flex; flex: none; justify-content: flex-end; align-items: center; gap: 6px;
    }
    ${metaSelector} { margin-block-end: 4px; }
    ${rowSelector}:has(> ${railSelector}) { display: flex; align-items: center; column-gap: 6px; }
    [data-disclosure-header]:has(> ${railSelector}) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
    ${railSelector} { order: 1; margin-inline-start: auto; }
    ${rowSelector}:has(> ${railSelector}) > :is([data-dsh-general-tool-duration], [data-dsh-general-interrupt]) {
      margin-inline-start: 0;
    }
    :is([${marker}="live"], [${uploadMarker}="live"], [data-dsh-general-token-live]) {
      animation: dsh-general-metric-breathe 2.4s ease-in-out infinite;
    }
    @keyframes dsh-general-metric-breathe {
      0%, 100% { opacity: .6; }
      50% { opacity: 1; }
    }
    @media (prefers-reduced-motion: reduce) {
      :is([${marker}], [${uploadMarker}], [${tokenMarker}]) { animation: none; }
    }
  `
  document.head.append(style)
  let frame: number | null = null
  let animation: number | null = null
  let dead = false
  let mountedLabels = new Set<HTMLSpanElement>()
  const painting = new Map<HTMLSpanElement, PaintJob>()
  const labels = new WeakMap<Reading, HTMLSpanElement>()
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

  function pruneReadings(desired: Set<HTMLSpanElement>) {
    for (const label of mountedLabels) if (!desired.has(label)) {
      painting.delete(label)
      label.remove()
    }
    mountedLabels = desired
    document.querySelectorAll(metaSelector + ':empty, ' + railSelector + ':empty').forEach(seat => seat.remove())
  }

  function follow(record: SessionRecord, turn: number, step: number) {
    const key = stepKey(turn, step)
    let meter = record.meters.get(key)
    if (!meter) {
      meter = { key, turn, step, allow: true, counters: new Map() }
      record.meters.set(key, meter)
    }
    if (meter.allow) startPolling(record, meter)
    return meter
  }

  function rememberTool(record: SessionRecord, {turn, step, callId}: DshToolEventData) {
    if (typeof turn !== 'number' || typeof step !== 'number' || !callId) return false
    const meter = record.meters.get(stepKey(turn, step))
    if (!meter || meter.committedToolId) return false
    meter.committedToolId = callId
    return true
  }

  function tokenFormat(n: number) {
    n = Math.floor(n)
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
    if ([...record.meters.values()].some(meter => !meter.committedToolId)) {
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
    if (!meter.controller && !meter.wire && !meter.finalProbe) {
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
      for (const meter of record.meters.values()) if (meter.attempt === String(change.attemptId)) {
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
        const meter = record.meters.get(stepKey(turn, step))
        if (meter) {
          meter.retryOf = meter.attempt ?? meter.output?.attempt ?? meter.wire?.attempt
          meter.retryWireId = meter.wire?.id ?? meter.retryWireId
          meter.attempt = undefined
          meter.output = undefined
          meter.wire = undefined
          meter.counters.clear()
          meter.toolId = undefined
          meter.committedToolId = undefined
          meter.allow = true
          meter.nativeEnded = undefined
        }
        follow(record, turn, step)
        changed = true
      }
      if (event.type !== 'assistant/live-chunk' || typeof turn !== 'number' || typeof step !== 'number') continue
      const { attemptId, chunk } = event.data
      const meter = follow(record, turn, step)
      meter.attempt = attemptId === undefined ? undefined : String(attemptId)
      if (chunk?.type === 'tool-call-delta' && chunk.id) meter.toolId ??= String(chunk.id)
      changed = true
    }
    if (changed) schedule()
  }

  function addBytes(reading: Reading, total: number) {
    if (total <= reading.total) return
    reading.total = total
    reading.targetAt = performance.now()
  }

  async function poll(record: SessionRecord, meter: Meter, controller: AbortController) {
    if (controller.signal.aborted) return
    try {
      const url = new URL(modelWirePath.slice(1), document.baseURI)
      url.searchParams.set('session', record.id)
      url.searchParams.set('turn', String(meter.turn))
      url.searchParams.set('step', String(meter.step))
      const response = await fetch(url, { cache: 'no-store', signal: controller.signal })
      if (controller.signal.aborted) return
      if (response.status === 403 || response.status === 404) { meter.allow = false; halt(meter); return }
      const result = response.ok ? await response.json() : {}
      if (controller.signal.aborted) return
      const {samples, tokens} = readMetrics(result)
      const matchesAttempt = (attempt: string) => attempt !== meter.retryOf &&
        (meter.attempt === undefined || attempt === meter.attempt)
      if (tokens && matchesAttempt(tokens.attempt)) meter.output = tokens
      const sample = samples.filter(item => item.id > (meter.retryWireId ?? 0) &&
        (item.attempt === undefined || matchesAttempt(item.attempt)))
        .reduce<BrowserWireSample | undefined>((latest, next) => !latest || next.id > latest.id ? next : latest, undefined)
      if (sample && (!meter.wire || sample.id >= meter.wire.id)) {
        const reading = meter.wire?.id === sample.id ? meter.wire : {
          id: sample.id, attempt: sample.attempt, up: newReading(), down: newReading(), uploadEnded: false, ended: false,
        }
        addBytes(reading.up, sample.sent)
        addBytes(reading.down, sample.bytes)
        reading.uploadEnded ||= sample.uploadEnded || sample.ended
        reading.ended ||= sample.ended
        meter.wire = reading
      }
      schedule()
    } catch { /* This counter must not affect execution. */ }
    if (controller.signal.aborted) return
    if (meter.nativeEnded !== undefined) {
      const elapsed = performance.now() - meter.nativeEnded
      if (elapsed > 8000 || (meter.output?.finished &&
        (elapsed > 2500 || meter.wire?.ended))) {
        halt(meter)
        return
      }
    }
    if (!controller.signal.aborted) meter.timer = window.setTimeout(() => poll(record, meter, controller), meter.wire ? 160 : 100)
  }

  function paintFrame(now: number) {
    animation = null
    for (const [label, {reading, format}] of painting) {
      if (!label.isConnected) { painting.delete(label); continue }
      const dt = reading.paintedAt === undefined ? 0 : Math.min(24, Math.max(0, now - reading.paintedAt))
      reading.paintedAt = now
      const remaining = reading.total - reading.shown
      const unit = reading.shown < 1000 ? 1 : 10 ** (Math.floor(Math.log10(reading.shown)) - 1)
      const change = Math.max(Math.abs(remaining) * -Math.expm1(-dt / 200), unit * dt / 24)
      // Even after missed animation frames, a paused byte stream should stop
      // moving within a bounded time after its last observed increase.
      const caughtUp = reading.targetAt !== undefined && now - reading.targetAt >= 650
      reading.shown = caughtUp || Math.abs(remaining) <= change ? reading.total : reading.shown + Math.sign(remaining) * change
      const text = format(reading.shown)
      if (label.textContent !== text) label.textContent = text
      if (reading.shown === reading.total) {
        reading.paintedAt = undefined
        painting.delete(label)
      }
    }
    if (painting.size) animation = window.requestAnimationFrame(paintFrame)
  }

  function metricSeat(node: Element) {
    const response = node.matches(assistantSelector)
    const attr = response ? 'data-dsh-general-request-meta' : 'data-dsh-general-metric-rail'
    const existing = node.querySelector(':scope > [' + attr + ']')
    if (existing) return existing
    const seat = document.createElement(response ? 'div' : 'span')
    seat.setAttribute(attr, '')
    if (response) node.prepend(seat)
    else node.append(seat)
    return seat
  }

  function decorate(anchor: Element, attr: string, kind: string, reading: Reading, title: string,
    format: PaintJob['format'], desired: Set<HTMLSpanElement>) {
    const seat = metricSeat(anchor)
    // The reading owns its label. Native seats can be replaced, or reused
    // for a different request, during a transcript transition.
    let label = labels.get(reading)
    if (!label) {
      label = document.createElement('span')
      labels.set(reading, label)
    }
    if (label.getAttribute(attr) !== kind) label.setAttribute(attr, kind)
    if (label.title !== title) label.title = title
    const text = format(reading.shown)
    if (label.textContent !== text) label.textContent = text
    if (label.parentElement !== seat) seat.append(label)
    if (reading.shown !== reading.total) {
      painting.set(label, {reading, format})
      if (animation === null) animation = window.requestAnimationFrame(paintFrame)
    } else painting.delete(label)
    desired.add(label)
    return label
  }

  function token(anchor: Element, meter: Meter, key: string, kind: 'reasoning' | 'text' | 'tool', value: number,
    desired: Set<HTMLSpanElement>) {
    if (!value || !meter.output) return
    const reading = meter.counters.get(key) ?? newReading()
    reading.total = value
    meter.counters.set(key, reading)
    const zh = (document.documentElement.lang || navigator.language).startsWith('zh')
    const fallback = meter.output.profile === 'fallback'
    const title = zh ? (kind === 'tool' ? '工具调用 Token' : '输出 Token') + (fallback ? '（通用分词估算）' : '（按模型分词估算）') :
      (kind === 'tool' ? 'Tool-call tokens' : 'Output tokens') + (fallback ? ' (generic tokenizer)' : ' (model tokenizer)')
    const label = decorate(anchor, tokenMarker, kind, reading, title, n => '≈' + tokenFormat(n), desired)
    label.toggleAttribute('data-dsh-general-token-live', !meter.output.finished && !meter.stopped)
  }

  function reconcile() {
    frame = null
    if (dead) return
    const views = new Map<string, Element>()
    for (const [id, chat] of activeConversations()) {
      const source = sessions.binding(id)?.eventSource
      if (!source) continue
      views.set(id, chat)
      if (records.get(id)?.source !== source) {
        const previous = records.get(id)
        if (previous) { previous.detach(); pausePolling(previous) }
        let meters = metersBySession.get(id)
        if (!meters) metersBySession.set(id, meters = new Map())
        const record: SessionRecord = {id, source, meters, detach: () => unsubscribe()}
        const unsubscribe = source.subscribe(() => consume(record, source.getSnapshot().change))
        records.set(id, record)
        resumeSteps(record)
      }
    }
    const desired = new Set<HTMLSpanElement>()
    for (const [id, record] of records) {
      const chat = views.get(id)
      if (!chat) {
        record.detach()
        pausePolling(record)
        records.delete(id)
        continue
      }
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
      const tools = new Map<string, Array<{header: Element; turn: string | null}>>()
      for (const node of chat.querySelectorAll(callSelector)) {
        if (!inTranscript(node, chat) || !visible(node) || node.closest('[data-subcalls], [data-current-subcall]')) continue
        const id = node.getAttribute('data-chat-call-id')
        if (!id) continue
        const owned = (header: Element) => header.closest(callSelector) === node && visible(header)
        const header = [...node.querySelectorAll('[data-program-call] [data-disclosure-header], [data-disclosure-header]')].find(owned)
          ?? [...node.querySelectorAll('[data-sample][data-state]')].find(owned)
        if (!header) continue
        const candidates = tools.get(id) ?? []
        candidates.push({header, turn:node.closest('[data-chat-turn]')?.getAttribute('data-chat-turn') ?? null})
        tools.set(id, candidates)
      }
      for (const meter of record.meters.values()) {
        const header = reasoning.get(meter.key)
        const response = responses.get(meter.key)
        const toolAt = (id: string) => {
          const candidates = tools.get(id) ?? []
          const exact = candidates.filter(tool => tool.turn === String(meter.turn))
          const matching = exact.length ? exact : candidates.filter(tool => tool.turn === null)
          return matching.length === 1 ? matching[0]?.header : undefined
        }
        if (meter.output) {
          if (header) token(header, meter, 'reasoning', 'reasoning', meter.output.reasoning, desired)
          if (response) token(response, meter, 'text', 'text', meter.output.text, desired)
          for (const entry of meter.output.tools) {
            const tool = toolAt(entry.call)
            if (tool) token(tool, meter, 'tool:' + entry.call, 'tool', entry.count, desired)
          }
        }
        const item = meter.wire
        // An unrendered step never claims another request's transcript row.
        const toolId = meter.committedToolId ?? meter.toolId
        const anchor = header ?? response ?? (toolId ? toolAt(toolId) : undefined)
        if (!item || !anchor) continue
        const settled = item.ended || meter.stopped || (!meter.controller && meter.nativeEnded !== undefined)
        for (const [attr, arrow, reading, done] of [
          [uploadMarker, '↑ ', item.up, settled || item.uploadEnded],
          [marker, '↓ ', item.down, settled],
        ] as const) {
          if (!reading.total) continue
          const label = decorate(anchor, attr, done ? 'settled' : 'live', reading, reading.total + ' B',
            n => arrow + format(n), desired)
          const id = String(item.id)
          if (label.getAttribute('data-dsh-general-request-id') !== id) label.setAttribute('data-dsh-general-request-id', id)
        }
      }
    }
    pruneReadings(desired)
  }

  function schedule() {
    if (!dead && frame === null) frame = window.requestAnimationFrame(reconcile)
  }
  const ownerSelector = assistantSelector + ', ' + callSelector
  const selector = chatSelector + ', ' + ownerSelector + ', [data-disclosure-header], [data-sample], ' + wrappers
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
    if (frame !== null) window.cancelAnimationFrame(frame)
    if (animation !== null) window.cancelAnimationFrame(animation)
    for (const record of records.values()) { record.detach(); pausePolling(record) }
    window.removeEventListener('resize', schedule)
    pruneReadings(new Set())
    style.remove()
  }
}
