import { Worker } from 'node:worker_threads'
import type { OutputBlock, OutputTokenCounts, TokenizerProfile, TokenWorkerReply, TokenWorkerRequest } from './tokenizer-worker.js'

// Structural host contract shared by supported DSH releases. Only fields the
// counter consumes are projected; unrelated event payloads remain on the host.
type AttemptId = string | number
export type Disposer = () => void
type HookOptions = { global: true }
type TokenAgent = {
  session: { id: unknown }
  model?: { current(): { model: string } | undefined }
}
type AssistantFrame =
  | { type: 'start'; turn: number; step: number; attemptId: AttemptId }
  | { type: 'chunk'; attemptId: AttemptId; chunk: unknown }
  | { type: 'end'; attemptId: AttemptId }
type AssistantStreamEvent = { agent: TokenAgent; frame: AssistantFrame }
type PreStepInput = { agent?: TokenAgent; turn: number; step: number; modelSelection?: { model: string } }

export interface TokenCounterContext {
  on(event: 'agent/pre-step', listener: (input: PreStepInput, next: () => unknown) => unknown, options: HookOptions): Disposer
  on(event: 'agent/assistant-stream', listener: (input: AssistantStreamEvent) => void, options: HookOptions): Disposer
  on(event: 'agent/disposed', listener: (input: { agent: TokenAgent }) => void, options: HookOptions): Disposer
}

interface CounterState {
  key: string
  attempt: AttemptId
  model?: string | undefined
  blocks: Map<number, OutputBlock>
  oversize: Set<number>
  chars: number
  finished: boolean
  dirty: boolean
  inflight?: boolean
  failed?: boolean
  timer?: NodeJS.Timeout | undefined
  counts?: OutputTokenCounts & { profile: TokenizerProfile }
}

type Contribution = { index: number; kind: OutputBlock['kind']; terminal: boolean; content: string; call?: string; name?: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isTokenWorkerReply(value: unknown): value is TokenWorkerReply {
  if (!isRecord(value) || typeof value.id !== 'number') return false
  if (value.counts === undefined) return true
  const counts = value.counts
  return (value.profile === 'deepseek-v4' || value.profile === 'cl100k' ||
    value.profile === 'o200k' || value.profile === 'fallback') &&
    isRecord(counts) && typeof counts.reasoning === 'number' && typeof counts.text === 'number' &&
    Array.isArray(counts.tools) && counts.tools.every((tool: unknown) =>
      isRecord(tool) && typeof tool.call === 'string' && typeof tool.count === 'number')
}

function readContribution(chunk: unknown): Contribution | undefined {
  if (!isRecord(chunk) || typeof chunk.index !== 'number' || !Number.isSafeInteger(chunk.index)) return
  const index = chunk.index
  switch (chunk.type) {
    case 'tool-call-delta':
      return { index, kind: 'tool', terminal: false,
        content: typeof chunk.argumentsDelta === 'string' ? chunk.argumentsDelta : '',
        ...(typeof chunk.id === 'string' ? { call: chunk.id } : {}),
        ...(typeof chunk.name === 'string' ? { name: chunk.name } : {}) }
    case 'text-delta':
    case 'reasoning-delta':
      return { index, kind: chunk.type === 'text-delta' ? 'text' : 'reasoning', terminal: false,
        content: typeof chunk.text === 'string' ? chunk.text : '' }
    case 'block-end': {
      const block = chunk.block
      if (!isRecord(block)) return
      if (block.type === 'tool-call') {
        return { index, kind: 'tool', terminal: true,
          content: typeof block.arguments === 'string' ? block.arguments : '',
          ...(typeof block.id === 'string' ? { call: block.id } : {}),
          ...(typeof block.name === 'string' ? { name: block.name } : {}) }
      }
      if (block.type === 'text' || block.type === 'reasoning') {
        return { index, kind: block.type, terminal: true, content: typeof block.text === 'string' ? block.text : '' }
      }
    }
  }
}

const keyOf = (session: string, turn: number, step: number) => JSON.stringify([session, turn, step])
const MAX_CHARS = 2_000_000
const PULSE_MS = 300

export function mountTokenCounter(ctx: TokenCounterContext) {
  const selected = new WeakMap<TokenAgent, { key: string; model: string }>()
  const active = new Map<string, CounterState>()
  const records = new Map<string, CounterState>()
  const jobs = new Map<number, CounterState>()
  let thread: Worker | undefined
  let dead = false, serial = 0

  function worker() {
    if (thread) return thread
    const current = new Worker(new URL('./tokenizer-worker.js', import.meta.url))
    current.unref()
    const stopped = () => {
      if (thread !== current) return
      thread = undefined
      for (const state of jobs.values()) {
        state.inflight = false
        state.failed = true
        state.blocks.clear()
      }
      jobs.clear()
    }
    current.once('error', stopped)
    current.once('exit', stopped)
    current.on('message', (message: unknown) => {
      if (!isTokenWorkerReply(message)) return
      const {id} = message
      const counts = 'counts' in message ? message.counts : undefined
      const state = jobs.get(id)
      jobs.delete(id)
      if (!state || dead || records.get(state.key) !== state) return
      state.inflight = false
      if (!counts || state.failed) {
        state.failed = true
        state.blocks.clear()
        return
      }
      if ('profile' in message) state.counts = {...counts, profile: message.profile}
      if (state.finished && !state.dirty) state.blocks.clear()
      else if (state.dirty) schedule(state)
    })
    return thread = current
  }

  function flush(state: CounterState) {
    state.timer = undefined
    if (dead || state.failed || state.inflight || !state.dirty || records.get(state.key) !== state) return
    state.dirty = false
    const id = ++serial
    try {
      const current = worker()
      jobs.set(id,state)
      state.inflight = true
      const request: TokenWorkerRequest = {id,model:state.model,blocks:[...state.blocks.values()]}
      current.postMessage(request)
    } catch {
      jobs.delete(id)
      state.failed = true
      state.inflight = false
      state.blocks.clear()
    }
  }

  function schedule(state: CounterState) {
    if (dead || state.failed || state.inflight || !state.dirty) return
    if (state.finished) {
      clearTimeout(state.timer)
      flush(state)
    } else if (state.timer === undefined) {
      state.timer = setTimeout(() => flush(state),state.chars>80_000 ? 1000 : PULSE_MS)
      state.timer.unref?.()
    }
  }

  function release(state: CounterState | undefined) {
    if (!state) return
    clearTimeout(state.timer)
    state.blocks.clear()
  }

  const step = ctx.on('agent/pre-step', (input,next) => {
    if (input.agent && input.modelSelection?.model) selected.set(input.agent,{
      key:keyOf(String(input.agent.session.id),input.turn,input.step),model:input.modelSelection.model,
    })
    return next()
  }, {global:true})

  const frames = ctx.on('agent/assistant-stream', ({agent,frame}) => {
    const session = String(agent.session.id)
    if (frame.type === 'start') {
      const key = keyOf(session,frame.turn,frame.step)
      const selection = selected.get(agent)
      const previous = records.get(key)
      if (previous) release(previous)
      const state: CounterState = {key,attempt:frame.attemptId,
        model:selection?.key===key ? selection.model : agent.model?.current()?.model,
        blocks:new Map(),oversize:new Set(),chars:0,finished:false,dirty:false}
      records.set(key,state)
      active.set(session,state)
      if (records.size > 1024) {
        const oldest = records.keys().next().value
        if (oldest !== undefined) { release(records.get(oldest)); records.delete(oldest) }
      }
      return
    }
    const state = active.get(session)
    if (!state || state.attempt !== frame.attemptId) return
    if (frame.type === 'end') {
      active.delete(session)
      state.finished = true
      if (state.dirty) schedule(state)
      else if (!state.inflight) state.blocks.clear()
      return
    }
    if (frame.type !== 'chunk' || state.failed) return
    const contribution = readContribution(frame.chunk)
    if (!contribution) return
    const {index, kind, terminal, content, call} = contribution
    const before = state.blocks.get(index)
    if (state.oversize.has(index)) return
    const text = terminal ? content : (before?.text ?? '') + content
    const name = kind === 'tool' ? contribution.name ?? before?.name ?? '' : undefined
    if (before?.text === text && before?.kind === kind && before?.call === call && before?.name === name) return
    state.chars -= before?.text.length ?? 0
    if (state.chars+text.length > MAX_CHARS) {
      state.oversize.add(index)
      state.blocks.delete(index)
    } else {
      state.chars += text.length
      state.blocks.set(index,{kind,text,call,name})
    }
    state.dirty = true
    schedule(state)
  }, {global:true})
  const detach = ctx.on('agent/disposed', ({agent}) => {
    const session = String(agent.session.id)
    const state = active.get(session)
    if (state) { release(state); records.delete(state.key); active.delete(session) }
  }, {global:true})

  return {
    get(session: string,turn: number,step: number) {
      const state = records.get(keyOf(session,turn,step))
      return state ? {attempt:state.attempt, reasoning:state.counts?.reasoning??0, text:state.counts?.text??0,
        tools:state.counts?.tools??[], profile:state.counts?.profile, finished:state.finished && !state.dirty && !state.inflight || !!state.failed} : undefined
    },
    dispose() {
      dead = true
      step(); frames(); detach()
      for (const state of records.values()) release(state)
      records.clear(); active.clear(); jobs.clear()
      if (thread) { void thread.terminate(); thread = undefined }
    },
  }
}
