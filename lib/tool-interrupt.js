// Generated from TypeScript by npm run build.

// src/features/tools/tool-interrupt.ts
import { randomUUID } from "node:crypto";
import { isSshService, makeSshInterrupt } from "./ssh-interrupt.js";
import { object, validId } from "./contracts.js";
var route = "/api/dsh-general-enhancements/tool-interrupt";
var isObject = (value) => value !== null && typeof value === "object";
var interrupted = {
  isError: true,
  content: [{ type: "text", text: "Tool call interrupted by the user." }],
  error: {
    message: "Tool call interrupted by the user.",
    info: { name: "ToolInterruptedError", code: "TOOL_INTERRUPTED_BY_USER" }
  }
};
function mountToolInterrupt(ctx) {
  const sessions = /* @__PURE__ */ new WeakMap();
  const live = /* @__PURE__ */ new Map();
  const interruptedBeforeDispatch = /* @__PURE__ */ new WeakSet();
  let ssh;
  ctx.inject(["dshSsh"], (scope) => {
    const service = scope.dshSsh;
    scope.effect(() => {
      if (!isSshService(service)) return;
      ssh = makeSshInterrupt(service);
      return () => {
        ssh = void 0;
      };
    }, "dsh-general:ssh-interrupt");
  });
  function batchFor(exec, create = false) {
    const session = exec.agent?.session;
    if (!isObject(session) || !validId(session.id)) return;
    const step = exec.toolStep ?? exec.toolSet;
    const admitted = isObject(step);
    const key = admitted ? step : exec.signal;
    if (!isObject(key)) return;
    let byStep = sessions.get(session);
    if (!byStep && create) sessions.set(session, byStep = /* @__PURE__ */ new WeakMap());
    let batch = byStep?.get(key);
    if (!batch && create && byStep) {
      batch = { id: randomUUID(), session: session.id, stopping: false, failed: false, stopRequest: null, entries: /* @__PURE__ */ new Map(), key, byStep, admitted };
      byStep.set(key, batch);
    }
    return batch;
  }
  const pre = ctx.on("tools/pre-execute", async (exec, next) => {
    const batch = batchFor(exec);
    const cancel = () => {
      interruptedBeforeDispatch.add(exec);
      return { kind: "cancel" };
    };
    if (batch?.stopping) return cancel();
    const decision = await next();
    return batchFor(exec)?.stopping ? cancel() : decision;
  }, { global: true });
  const post = ctx.on(
    "tools/post-execute",
    (exec, _result, next) => interruptedBeforeDispatch.has(exec) ? { kind: "block", feedback: interrupted.content, info: interrupted.error.info } : next(),
    { global: true }
  );
  const remove = ctx.on("tools/execute", async (exec, next) => {
    const call = exec.callId;
    if (!validId(call) || exec.signal.aborted) return next();
    const batch = batchFor(exec, true);
    if (!batch || batch.entries.has(call)) return next();
    if (batch.stopping) return interrupted;
    const parent = exec.signal;
    const controller = new AbortController();
    const entry = {
      root: validId(exec.rootCallId) ? exec.rootCallId : call,
      confirmed: false,
      remote: null,
      stopPromise: null,
      stop() {
        if (!entry.remote) {
          entry.confirmed = true;
          controller.abort(new DOMException(interrupted.error.message, "AbortError"));
          return Promise.resolve(true);
        }
        if (!entry.stopPromise) entry.stopPromise = entry.remote.stop().catch(() => false).then((ok) => {
          entry.confirmed = ok;
          if (!ok) entry.stopPromise = null;
          return ok;
        });
        return entry.stopPromise;
      }
    };
    batch.entries.set(call, entry);
    live.set(batch.id, batch);
    const cancelParent = () => {
      if (entry.remote) void entry.stop();
    };
    parent.addEventListener("abort", cancelParent, { once: true });
    exec.signal = AbortSignal.any([parent, controller.signal]);
    try {
      if (exec.name === "ssh_exec" && ssh) {
        entry.remote = await ssh.prepare(exec.arguments, exec.signal);
        if (entry.confirmed) return interrupted;
      }
      const result = entry.remote ? { isError: false, value: await entry.remote.run(), content: [] } : await next();
      if (entry.stopPromise) await entry.stopPromise;
      return entry.confirmed ? interrupted : result;
    } catch (error) {
      if (entry.stopPromise) await entry.stopPromise;
      if (entry.confirmed) return interrupted;
      throw error;
    } finally {
      parent.removeEventListener("abort", cancelParent);
      exec.signal = parent;
      batch.entries.delete(call);
      if (!batch.entries.size) {
        live.delete(batch.id);
        if (!batch.admitted) batch.byStep.delete(batch.key);
      }
      entry.remote?.dispose();
    }
  }, { global: true });
  const stopRoute = ctx.connection.fetch.register({
    path: route,
    methods: ["GET", "POST"],
    requestBody: "buffered",
    async fetch(request) {
      const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
      if (request.method === "GET") {
        const session = new URL(request.url).searchParams.get("session");
        if (!validId(session)) return json([], 400);
        return json([...live.values()].filter((batch2) => batch2.session === session).flatMap((batch2) => {
          const roots = new Set([...batch2.entries.values()].map((entry) => entry.root));
          return [...roots].map((call) => ({ call, batch: batch2.id, pending: batch2.stopping && !batch2.failed }));
        }));
      }
      if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) return json(null, 415);
      let body;
      try {
        body = await request.json();
      } catch {
        return json(null, 400);
      }
      if (!object(body) || !validId(body.session) || !validId(body?.batch)) return json(null, 400);
      const batch = live.get(body.batch);
      if (!batch || batch.session !== body.session) return json({ state: "finished" }, 409);
      if (!batch.stopRequest) {
        batch.stopping = true;
        batch.failed = false;
        const entries = [...batch.entries.values()].sort((a, b) => Number(b.remote !== null) - Number(a.remote !== null));
        batch.stopRequest = Promise.all(entries.map((entry) => entry.stop())).then((stopped) => {
          batch.failed = !stopped.every(Boolean);
          if (batch.failed) batch.stopRequest = null;
          return !batch.failed;
        });
      }
      return await batch.stopRequest ? json({ state: "stopping" }, 202) : json({ state: "not-stopped" }, 503);
    }
  });
  return () => {
    pre();
    post();
    remove();
    return stopRoute();
  };
}
export {
  interrupted,
  mountToolInterrupt
};
