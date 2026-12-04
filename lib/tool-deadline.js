// Generated from TypeScript by npm run build.

// src/features/tools/tool-deadline.ts
import { object, validId } from "./contracts.js";
var route = "/api/dsh-general-enhancements/tool-deadline";
var positive = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;
var validMs = (value) => positive(value) && value <= 2147483647;
var shellTools = /* @__PURE__ */ new Set(["bash", "pwsh"]);
var jobToolPackage = "@deepseek-ai/dsh-tool-jobs";
var timeoutPolicyPackage = "@deepseek-ai/dsh-tool-call-timeout-policy";
function lookup(ctx, exec, name) {
  return exec.agent?.ctx?.get?.(name) ?? ctx.get?.(name);
}
function activePolicy(ctx) {
  const loader = ctx.get?.("loader");
  if (!object(loader) || typeof loader.entries !== "function") return false;
  const rows = loader.entries();
  if (!object(rows) && !Array.isArray(rows) || !(Symbol.iterator in rows)) return false;
  for (const row of rows) {
    if (object(row) && object(row.options) && row.options.name === timeoutPolicyPackage && object(row.fiber) && row.fiber.uid != null && !row.disabled) return true;
  }
  return false;
}
function jobWaitTimeout(ctx, exec, schema, args) {
  if (!object(args) || args.wait !== true || !validId(args.job_id) || args.timeout_ms !== void 0 && !positive(args.timeout_ms)) return;
  const properties = schema?.parameters?.properties;
  if (schema?.name !== "job_output" || properties?.job_id?.type !== "string" || properties?.wait?.type !== "boolean" || properties?.timeout_ms?.type !== "number" || properties?.timeout_ms?.description !== "Max wait in milliseconds with wait: true. Defaults to and is capped by configuration.") return;
  const jobs = lookup(ctx, exec, "jobs");
  if (!object(jobs) || typeof jobs.get !== "function") return;
  const job = jobs.get(args.job_id, exec.agent?.id);
  if (!object(job) || job.status !== "running" && job.status !== "stopping") return;
  let budget;
  for (const runtime of ctx.registry?.values?.() ?? []) {
    for (const fiber of runtime.fibers ?? []) {
      if (fiber.uid == null || fiber.entry?.options?.name !== jobToolPackage || fiber.entry.disabled) continue;
      const config = fiber.effectiveConfig;
      if (!object(config) || !validMs(config.waitTimeoutMs) || !validMs(config.maxWaitTimeoutMs)) return;
      const candidate = Math.min(args.timeout_ms ?? config.waitTimeoutMs, config.maxWaitTimeoutMs);
      if (budget !== void 0 && budget !== candidate) return;
      budget = candidate;
    }
  }
  return budget;
}
function resolveToolTimeout(ctx, exec) {
  let definition;
  try {
    definition = "definition" in exec ? exec.definition : ctx.tools.get(exec.name, exec.agent);
  } catch {
  }
  const limits = [];
  try {
    if (validMs(definition?.timeoutMs) && activePolicy(ctx)) limits.push(definition.timeoutMs);
  } catch {
  }
  try {
    const args = exec.arguments;
    if (exec.name === "job_output") {
      const jobBudget = jobWaitTimeout(ctx, exec, definition ?? exec.schema, args);
      if (validMs(jobBudget)) limits.push(jobBudget);
    } else if (object(args) && (args.timeoutMs === void 0 || positive(args.timeoutMs)) && args.sandbox_permissions === void 0 && args.justification === void 0) {
      if (exec.name === "run_code" && (exec.rootCallId == null || exec.rootCallId === exec.callId) && typeof args.code === "string") {
        const runtime = lookup(ctx, exec, "ptcRuntime");
        const cap = object(runtime) ? runtime.timeout : void 0;
        if (object(cap) && validMs(cap.defaultMs) && validMs(cap.maxMs)) limits.push(Math.min(args.timeoutMs ?? cap.defaultMs, cap.maxMs));
      } else if (shellTools.has(exec.name) && typeof args.command === "string" && args.run_in_background !== true) {
        const schema = definition ?? exec.schema;
        const parameters = schema?.parameters?.properties ?? schema?.parameters;
        if (schema?.name === exec.name && parameters?.timeoutMs?.type === "number" && parameters?.command?.type === "string") {
          const shell = lookup(ctx, exec, "shell");
          const spec = object(shell) && typeof shell.resolve === "function" ? shell.resolve({
            command: args.command,
            ...typeof args.workdir === "string" ? { workdir: args.workdir } : {},
            ...args.timeoutMs === void 0 ? {} : { timeoutMs: args.timeoutMs }
          }) : void 0;
          if (object(spec) && validMs(spec.timeoutMs)) limits.push(spec.timeoutMs);
        }
      }
    }
  } catch {
  }
  return limits.length ? Math.min(...limits) : void 0;
}
function mountToolDeadline(ctx) {
  const sessions = /* @__PURE__ */ new Map();
  const remove = ctx.on("tools/execute", async (exec, next) => {
    const sessionId = exec.agent?.session?.id;
    if (exec.signal?.aborted || !validId(sessionId) || !validId(exec.callId)) return next();
    const timeoutMs = resolveToolTimeout(ctx, exec);
    if (timeoutMs === void 0) return next();
    let calls = sessions.get(sessionId);
    if (!calls) sessions.set(sessionId, calls = /* @__PURE__ */ new Map());
    const row = { callId: exec.callId, startedAt: Date.now(), timeoutMs };
    calls.set(row.callId, row);
    try {
      return await next();
    } finally {
      if (calls.get(row.callId) === row) calls.delete(row.callId);
      if (!calls.size && sessions.get(sessionId) === calls) sessions.delete(sessionId);
    }
  }, { global: true });
  const removeRoute = ctx.connection.fetch.register({
    path: route,
    methods: ["GET"],
    requestBody: "buffered",
    fetch(request) {
      const sessionId = new URL(request.url).searchParams.get("session");
      const headers = { "Cache-Control": "no-store" };
      if (!validId(sessionId)) return Response.json([], { status: 400, headers });
      return Response.json([...sessions.get(sessionId)?.values() ?? []], { headers });
    }
  });
  return () => {
    sessions.clear();
    remove();
    return removeRoute();
  };
}
export {
  mountToolDeadline,
  resolveToolTimeout
};
