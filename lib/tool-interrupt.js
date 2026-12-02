import { makeSshInterrupt } from './ssh-interrupt.js'

const route = '/api/dsh-general-enhancements/tool-interrupt'
const keyOf = (session, call) => JSON.stringify([session, call])
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 384

export const interrupted = {
  isError: true,
  content: [{type: 'text', text: 'Tool call interrupted by the user.'}],
  error: {message: 'Tool call interrupted by the user.',
    info: {name: 'ToolInterruptedError', code: 'TOOL_INTERRUPTED_BY_USER'}},
}

export function mountToolInterrupt(ctx) {
  const active = new Map()
  let ssh
  ctx.inject(['dshSsh'], scope => {
    const service = scope.dshSsh
    scope.effect(() => {
      if (service?.apiVersion !== 1 || typeof service.exec !== 'function') return
      ssh = makeSshInterrupt(service)
      return () => { ssh = undefined }
    }, 'dsh-general:ssh-interrupt')
  })
  const remove = ctx.on('tools/execute', async (exec, next) => {
    const session = exec.agent?.session?.id
    const call = exec.callId
    if (!validId(session) || !validId(call) || exec.signal.aborted) return next()
    const key = keyOf(session, call)
    if (active.has(key)) return next()
    const root = validId(exec.rootCallId) ? active.get(keyOf(session, exec.rootCallId)) : undefined
    if (root?.children && exec.rootCallId !== call) {
      if (root.children.length < 2 && !root.children.includes(call)) root.children.push(call)
    }
    const isSsh = exec.name.startsWith('ssh_')
    const adapter = exec.name === 'ssh_exec' ? ssh : undefined
    if (isSsh && !adapter) return next()

    const parent = exec.signal
    const controller = new AbortController()
    const entry = {session, call, started: true, requested: false, confirmed: false, pending: null, remote: null, cancel: () => controller.abort(new DOMException("Tool call interrupted by the user.", "AbortError"))}
    if (exec.name === 'run_code') entry.children = []
    active.set(key, entry)
    const askRemote = async () => {
      if (!entry.remote) return true
      try { return await entry.remote.stop() } catch { return false }
    }
    const cancelParent = () => { if (entry.remote) void askRemote() }
    parent.addEventListener('abort', cancelParent, {once:true})
    exec.signal = AbortSignal.any([parent, controller.signal])
    try {
      if (adapter) {
        entry.remote = await adapter.prepare(exec.arguments, exec.signal)
        if (entry.confirmed) return interrupted
        if (!entry.remote) {
          active.delete(key)
          exec.signal = parent
          return next()
        }
      }
      const result = entry.remote
        ? {isError:false,value:await entry.remote.run(),content:[]}
        : await next()
      if (entry.pending) await entry.pending
      return entry.confirmed ? interrupted : result
    } catch (error) {
      if (entry.pending) await entry.pending
      if (entry.confirmed) return interrupted
      throw error
    } finally {
      entry.started = false
      parent.removeEventListener('abort', cancelParent)
      exec.signal = parent
      if (active.get(key) === entry) active.delete(key)
      entry.remote?.dispose()
    }
  }, {global:true})
  const stopRoute = ctx.connection.fetch.register({
    path:route, methods:['GET','POST'], requestBody:'buffered',
    async fetch(request) {
      const json = (data, status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
      if (request.method === 'GET') {
        const session = new URL(request.url).searchParams.get('session')
        if (!validId(session)) return json([],400)
        return json([...active.values()].filter(e=>e.session===session).slice(0,64)
          .map(e=>({call:e.call, pending:e.requested, ...(e.children ? {children:e.children} : {})})))
      }
      if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return json(null,415)
      let body
      try { body = await request.json() } catch { return json(null,400) }
      if (!validId(body?.session) || !validId(body?.call)) return json(null,400)
      const entry = active.get(keyOf(body.session,body.call))
      if (!entry?.started) return json({state:'finished'},409)
      if (entry.pending) return json({state:'stopping'},202)
      entry.requested = true
      if (!entry.remote) {
        entry.confirmed = true
        entry.cancel()
        return json({state:'stopping'},202)
      }
      const pending = entry.remote.stop().catch(() => false)
      entry.pending = pending.then(ok=>{
        entry.confirmed = ok
        entry.pending = null
        if (!ok) entry.requested = false
        return ok
      })
      return await entry.pending ? json({state:'stopping'},202) : json({state:'not-stopped'},503)
    },
  })
  return () => { remove(); return stopRoute() }
}
