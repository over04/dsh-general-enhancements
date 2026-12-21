// Generated from TypeScript by npm run build.

// src/shared/metrics.ts
var modelWirePath = "/api/dsh-general-enhancements/model-wire";

// src/features/model-metrics/model-wire.ts
import { AsyncLocalStorage } from "node:async_hooks";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { object, validId } from "./contracts.js";
import { keyOf, mountTokenCounter } from "./token-counter.js";
var openAIPath = /\/(?:responses|chat\/completions)\/?$/;
var otherPath = /\/(?:messages|[^/]+:streamGenerateContent)\/?$/;
var affinityHeaders = /* @__PURE__ */ new Set(["x-client-request-id", "session-id", "session_id", "x-session-id", "x-session-affinity"]);
function header(headers, name) {
  if (!Array.isArray(headers)) return "";
  for (let i = 0; i + 1 < headers.length; i += 2)
    if (String(headers[i]).toLowerCase() === name) return String(headers[i + 1]);
  return "";
}
function openAISession(headers) {
  if (!Array.isArray(headers)) return;
  let session;
  for (let i = 0; i + 1 < headers.length; i += 2) {
    if (!affinityHeaders.has(String(headers[i]).toLowerCase())) continue;
    const value = String(headers[i + 1]);
    if (!value) continue;
    if (session && value !== session) return;
    session = value;
  }
  return session;
}
function observeModelResponses(resolve, publish) {
  const inflight = /* @__PURE__ */ new WeakMap();
  function chunk(input, direction) {
    const item = inflight.get(input.request);
    if (!item) return;
    const part = input.chunk;
    const size = typeof part === "string" ? Buffer.byteLength(part) : ArrayBuffer.isView(part) ? part.byteLength : 0;
    if (size === 0) return;
    item[direction] += size;
    publish(item, false);
  }
  function finish(input) {
    const item = inflight.get(input.request);
    if (!item) return;
    inflight.delete(input.request);
    item.uploadEnded = true;
    if (item.sent || item.bytes) publish(item, true);
  }
  const listeners = [
    ["undici:request:create", (input) => {
      const request = input.request;
      if (request.method !== "POST" || typeof request.path !== "string") return;
      const target = new URL(request.path.startsWith("/") ? String(request.origin) + request.path : request.path);
      if (target.protocol !== "https:" && target.protocol !== "http:") return;
      if (!openAIPath.test(target.pathname) && !otherPath.test(target.pathname)) return;
      const owner = resolve(request, target);
      if (owner) inflight.set(request, { owner, bytes: 0, sent: 0, uploadEnded: false });
    }],
    ["undici:request:bodyChunkSent", (input) => chunk(input, "sent")],
    ["undici:request:bodySent", (input) => {
      const item = inflight.get(input.request);
      if (!item || item.uploadEnded) return;
      item.uploadEnded = true;
      if (item.sent) publish(item, false);
    }],
    ["undici:request:bodyChunkReceived", (input) => chunk(input, "bytes")],
    ["undici:request:trailers", finish],
    ["undici:request:error", finish]
  ];
  const safe = listeners.map(([name, listener]) => [
    name,
    (input) => {
      try {
        if (object(input) && object(input.request)) listener(input);
      } catch {
      }
    }
  ]);
  for (const [name, listener] of safe) subscribe(name, listener);
  return () => {
    for (const [name, listener] of safe) unsubscribe(name, listener);
  };
}
function mountModelWire(ctx) {
  const tokenCounter = mountTokenCounter(ctx);
  const active = /* @__PURE__ */ new Map();
  const totals = /* @__PURE__ */ new Map();
  const agentScope = new AsyncLocalStorage();
  const dispatchScope = new AsyncLocalStorage();
  let nextId = 1;
  const stop = observeModelResponses((request, target) => {
    if (header(request.headers, "x-deepseek-harness-compact") === "1") return;
    const dispatch = dispatchScope.getStore();
    if (dispatch === null) return;
    const native = header(request.headers, "x-deepseek-harness-session-id");
    const scoped = dispatch?.owner ?? agentScope.getStore();
    if (scoped) {
      if (active.get(scoped.session) !== scoped || dispatch && dispatch.session !== scoped.session) return;
      if (native) return native === scoped.session ? scoped : void 0;
      if (scoped.providerOrigin) return scoped.providerOrigin === target.origin ? scoped : void 0;
      return dispatch && openAIPath.test(target.pathname) ? scoped : void 0;
    }
    if (native || !openAIPath.test(target.pathname)) return;
    const session = openAISession(request.headers);
    if (dispatch && dispatch.session !== session) return;
    const current = session && active.get(session);
    if (current && current.providerOrigin === target.origin) return current;
  }, (item, ended) => {
    item.id ??= nextId++;
    let exchanges = totals.get(item.owner.key);
    if (!exchanges) {
      totals.set(item.owner.key, exchanges = /* @__PURE__ */ new Map());
      const oldest2 = totals.keys().next().value;
      if (totals.size > 1024 && oldest2 !== void 0) totals.delete(oldest2);
    }
    exchanges.set(item.id, {
      id: item.id,
      attempt: String(item.owner.attempt),
      bytes: item.bytes,
      sent: item.sent,
      uploadEnded: item.uploadEnded,
      ended
    });
    const oldest = exchanges.keys().next().value;
    if (exchanges.size > 32 && oldest !== void 0) exchanges.delete(oldest);
  });
  const stream = ctx.on("llm/stream", (request, next) => {
    const session = String(request.sessionId ?? "");
    dispatchScope.enterWith(session && request.purpose === void 0 ? { session } : null);
    return next();
  }, { global: true });
  const agent = ctx.on("agent/assistant-stream", ({ agent: agent2, frame }) => {
    const session = String(agent2.session.id);
    if (frame.type === "start") {
      const current = { session, key: keyOf(session, frame.turn, frame.step), attempt: frame.attemptId };
      active.set(session, current);
      agentScope.enterWith(current);
      const pending = dispatchScope.getStore();
      if (pending?.session === session && !pending.owner) pending.owner = current;
      else dispatchScope.enterWith(void 0);
    }
    if (frame.type === "end" && active.get(session)?.attempt === frame.attemptId) active.delete(session);
  }, { global: true });
  const dispose = ctx.on("agent/disposed", ({ agent: agent2 }) => active.delete(String(agent2.session.id)), { global: true });
  const headers = ctx.on("llm-pi-ai/request-headers", (request, _headers, next) => {
    const session = String(request.sessionId ?? "");
    const current = request.purpose === void 0 ? active.get(session) : void 0;
    let origin;
    try {
      origin = new URL(request.baseURL).origin;
    } catch {
    }
    if (current && origin) current.providerOrigin = origin;
    dispatchScope.enterWith(current && origin ? { session, owner: current } : null);
    return next();
  }, { global: true });
  const disposeRoute = ctx.connection.fetch.register({
    path: modelWirePath,
    methods: ["GET"],
    requestBody: "buffered",
    async fetch(request) {
      const params = new URL(request.url).searchParams;
      const session = params.get("session");
      const turn = params.get("turn");
      const step = params.get("step");
      const valid = validId(session) && /^\d{1,9}$/.test(turn ?? "") && /^\d{1,9}$/.test(step ?? "");
      const records = valid ? totals.get(keyOf(session, Number(turn), Number(step))) : void 0;
      const tokens = valid ? tokenCounter.get(session, Number(turn), Number(step)) : void 0;
      return Response.json({ samples: records ? [...records.values()] : [], tokens }, { headers: { "Cache-Control": "no-store" } });
    }
  });
  return () => {
    tokenCounter.dispose();
    stop();
    stream();
    agent();
    dispose();
    headers();
    agentScope.disable();
    dispatchScope.disable();
    active.clear();
    totals.clear();
    return disposeRoute();
  };
}
export {
  mountModelWire,
  observeModelResponses
};
