const route = '/api/dsh-general-enhancements/tool-deadline'
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 384
const positive = value => Number.isFinite(value) && value > 0
const validMs = value => positive(value) && value <= 2_147_483_647
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const shellTools = new Set(['bash', 'pwsh'])
const jobToolPackage = '@deepseek-ai/dsh-tool-jobs'
const timeoutPolicyPackage = '@deepseek-ai/dsh-tool-call-timeout-policy'

function lookup(ctx, exec, name) {
  return exec.agent?.ctx?.get?.(name) ?? ctx.get?.(name)
}

function activePolicy(ctx) {
  const rows = ctx.get?.('loader')?.entries?.()
  if (!rows) return false
  for (const row of rows) {
    if (row.options?.name === timeoutPolicyPackage && row.fiber?.uid != null && !row.disabled) return true
  }
  return false
}

// The job wait uses the registered tool's validated config, not the job
// registry's generic wait defaults and not run_code's independent budget.
function jobWaitTimeout(ctx,exec,schema,args) {
  if (!object(args) || args.wait !== true || !validId(args.job_id) ||
      (args.timeout_ms !== undefined && !positive(args.timeout_ms))) return
  const properties = schema?.parameters?.properties
  if (schema?.name !== 'job_output' || properties?.job_id?.type !== 'string' ||
      properties?.wait?.type !== 'boolean' || properties?.timeout_ms?.type !== 'number' ||
      properties?.timeout_ms?.description !== 'Max wait in milliseconds with wait: true. Defaults to and is capped by configuration.') return
  // An already finished job does not enter a timed wait. The owner-aware
  // getter only reads state; it never waits, consumes output or changes the job.
  const job = lookup(ctx,exec,'jobs')?.get?.(args.job_id,exec.agent?.id)
  if (job?.status !== 'running' && job?.status !== 'stopping') return
  let budget
  for (const runtime of ctx.registry?.values?.() ?? []) {
    for (const fiber of runtime.fibers ?? []) {
      if (fiber.uid == null || fiber.entry?.options?.name !== jobToolPackage || fiber.entry.disabled) continue
      const config = fiber.effectiveConfig
      if (!validMs(config?.waitTimeoutMs) || !validMs(config?.maxWaitTimeoutMs)) return
      const candidate = Math.min(args.timeout_ms ?? config.waitTimeoutMs,config.maxWaitTimeoutMs)
      // A preset can retain a different generation. Only show a denominator
      // when all live candidates agree, instead of borrowing another preset's.
      if (budget !== undefined && budget !== candidate) return
      budget = candidate
    }
  }
  return budget
}

/**
 * Read budgets from DSH's public execution inputs and services. Never execute
 * a tool or start/cancel a timer here. PTC inner calls use this same resolver
 * with their own arguments and identity.
 */
export function resolveToolTimeout(ctx, exec) {
  let definition
  try {
    // Alpha exposes the pinned definition; on RC the stock policy obtains it
    // from this public registry accessor (which only sees the PTC root).
    definition = 'definition' in exec ? exec.definition : ctx.tools.get(exec.name,exec.agent)
  } catch {}
  const limits = []
  try {
    if (validMs(definition?.timeoutMs) && activePolicy(ctx)) limits.push(definition.timeoutMs)
  } catch {}

  try {
    const args = exec.arguments
    if (exec.name === 'job_output') {
      const jobBudget = jobWaitTimeout(ctx,exec,definition ?? exec.schema,args)
      if (validMs(jobBudget)) limits.push(jobBudget)
    } else if (object(args) && (args.timeoutMs === undefined || positive(args.timeoutMs)) &&
        args.sandbox_permissions === undefined && args.justification === undefined) {
      if (exec.name === 'run_code' && (exec.rootCallId == null || exec.rootCallId === exec.callId) &&
          typeof args.code === 'string') {
        // RC does not return the synthetic PTC definition to observers. Its
        // reserved name plus the active runtime capability identify this call.
        const cap = lookup(ctx,exec,'ptcRuntime')?.timeout
        if (validMs(cap?.defaultMs) && validMs(cap?.maxMs)) limits.push(Math.min(args.timeoutMs ?? cap.defaultMs,cap.maxMs))
      } else if (shellTools.has(exec.name) && typeof args.command === 'string' && args.run_in_background !== true) {
        const schema = definition ?? exec.schema
        const parameters = schema?.parameters?.properties ?? schema?.parameters
        if (schema?.name === exec.name && parameters?.timeoutMs?.type === 'number' && parameters?.command?.type === 'string') {
          const shell = lookup(ctx,exec,'shell')
          const spec = shell?.resolve?.({command:args.command,
            ...(typeof args.workdir === 'string' ? {workdir:args.workdir} : {}),
            ...(args.timeoutMs === undefined ? {} : {timeoutMs:args.timeoutMs}),
          })
          if (validMs(spec?.timeoutMs)) limits.push(spec.timeoutMs)
        }
      }
    }
  } catch {
    // An unavailable provider must never affect dispatch or invent a deadline.
  }
  return limits.length ? Math.min(...limits) : undefined
}

export function mountToolDeadline(ctx) {
  const sessions = new Map()
  const remove = ctx.on('tools/execute', async (exec,next) => {
    const sessionId = exec.agent?.session?.id
    if (exec.signal?.aborted || !validId(sessionId) || !validId(exec.callId)) return next()
    const timeoutMs = resolveToolTimeout(ctx,exec)
    if (timeoutMs === undefined) return next()
    let calls = sessions.get(sessionId)
    if (!calls) sessions.set(sessionId,calls = new Map())
    const row = {callId:exec.callId,startedAt:Date.now(),timeoutMs}
    calls.set(row.callId,row)
    try { return await next() }
    finally {
      if (calls.get(row.callId) === row) calls.delete(row.callId)
      if (!calls.size && sessions.get(sessionId) === calls) sessions.delete(sessionId)
    }
  }, {global:true})
  const removeRoute = ctx.connection.fetch.register({
    path:route, methods:['GET'], requestBody:'buffered',
    fetch(request) {
      const sessionId = new URL(request.url).searchParams.get('session')
      const headers = {'Cache-Control':'no-store'}
      if (!validId(sessionId)) return Response.json([], {status:400,headers})
      return Response.json([...sessions.get(sessionId)?.values() ?? []], {headers})
    },
  })
  return () => {
    sessions.clear()
    remove()
    return removeRoute()
  }
}
