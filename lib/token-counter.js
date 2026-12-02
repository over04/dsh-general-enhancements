import { Worker } from 'node:worker_threads'

const keyOf = (session, turn, step) => JSON.stringify([session, turn, step])
const MAX_CHARS = 2_000_000
const PULSE_MS = 300

export function mountTokenCounter(ctx) {
  const selected = new WeakMap()
  const active = new Map()
  const records = new Map()
  const jobs = new Map()
  let thread, dead = false, serial = 0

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
    current.on('message', ({id,counts,profile}) => {
      const state = jobs.get(id)
      jobs.delete(id)
      if (!state || dead || records.get(state.key) !== state) return
      state.inflight = false
      if (!counts || state.failed) {
        state.failed = true
        state.blocks.clear()
        return
      }
      state.counts = {...counts, profile}
      if (state.finished && !state.dirty) state.blocks.clear()
      else if (state.dirty) schedule(state)
    })
    return thread = current
  }

  function flush(state) {
    state.timer = undefined
    if (dead || state.failed || state.inflight || !state.dirty || records.get(state.key) !== state) return
    state.dirty = false
    const id = ++serial
    try {
      const current = worker()
      jobs.set(id,state)
      state.inflight = true
      current.postMessage({id,model:state.model,blocks:[...state.blocks.values()]})
    } catch {
      jobs.delete(id)
      state.failed = true
      state.inflight = false
      state.blocks.clear()
    }
  }

  function schedule(state) {
    if (dead || state.failed || state.inflight || !state.dirty) return
    if (state.finished) {
      clearTimeout(state.timer)
      flush(state)
    } else if (state.timer === undefined) {
      state.timer = setTimeout(() => flush(state),state.chars>80_000 ? 1000 : PULSE_MS)
      state.timer.unref?.()
    }
  }

  function release(state) {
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
      const state = {key,attempt:frame.attemptId,
        model:selection?.key===key ? selection.model : agent.model?.current()?.model,
        blocks:new Map(),oversize:new Set(),chars:0,finished:false,dirty:false}
      records.set(key,state)
      active.set(session,state)
      if (records.size > 1024) {
        const oldest = records.keys().next().value
        release(records.get(oldest))
        records.delete(oldest)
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
    const {chunk} = frame
    const terminal = chunk.type === 'block-end'
    const tool = chunk.type === 'tool-call-delta' || (terminal && chunk.block?.type === 'tool-call')
    const kind = tool ? 'tool' : terminal ? chunk.block?.type :
      chunk.type === 'reasoning-delta' ? 'reasoning' : chunk.type === 'text-delta' ? 'text' : null
    const content = tool ? (terminal ? chunk.block.arguments : chunk.argumentsDelta) :
      terminal ? chunk.block?.text : chunk.text
    if ((kind !== 'reasoning' && kind !== 'text' && kind !== 'tool') || !Number.isSafeInteger(chunk.index)) return
    const before = state.blocks.get(chunk.index)
    if (state.oversize.has(chunk.index)) return
    const text = terminal ? (content??'') : (before?.text ?? '')+(content??'')
    const call = tool ? (terminal ? chunk.block.id : chunk.id) : undefined
    const name = tool ? ((terminal ? chunk.block.name : chunk.name) ?? before?.name ?? '') : undefined
    if (before?.text === text && before?.kind === kind && before?.call === call && before?.name === name) return
    state.chars -= before?.text.length ?? 0
    if (state.chars+text.length > MAX_CHARS) {
      state.oversize.add(chunk.index)
      state.blocks.delete(chunk.index)
    } else {
      state.chars += text.length
      state.blocks.set(chunk.index,{kind,text,call,name})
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
    get(session,turn,step) {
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
