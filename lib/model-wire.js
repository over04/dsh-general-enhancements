// Generated from TypeScript by npm run build.
import { AsyncLocalStorage } from "node:async_hooks";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { mountTokenCounter } from "./token-counter.js";
function isRecord(value) {
  return typeof value === "object" && value !== null;
}
function isWireRequest(value) {
  return isRecord(value) && typeof value.method === "string" && typeof value.path === "string" && typeof value.origin === "string";
}
const routePath = "/api/dsh-general-enhancements/model-wire";
const requestPath = /\/(?:messages|responses|chat\/completions|[^/?]+:streamGenerateContent)(?:\?|$)/;
const keyOf = (session, turn, step) => JSON.stringify([session, turn, step]);
function header(headers, name) {
  if (!Array.isArray(headers)) return "";
  for (let i = 0; i + 1 < headers.length; i += 2)
    if (String(headers[i]).toLowerCase() === name) return String(headers[i + 1]);
  return "";
}
export function observeModelResponses(resolve, publish, now = Date.now) {
  const inflight = /* @__PURE__ */ new WeakMap();
  function finish(input) {
    if (!isRecord(input) || !isRecord(input.request)) return;
    const request = input.request;
    const item = inflight.get(request);
    inflight.delete(request);
    if (item?.bytes && item.first !== void 0) publish(item, true, now() - item.first);
  }
  const listeners = [
    ["undici:request:create", (input) => {
      if (!isRecord(input) || !isWireRequest(input.request)) return;
      const { request } = input;
      if (request.method !== "POST" || !requestPath.test(request.path)) return;
      const key = resolve(request);
      if (key !== void 0) inflight.set(request, { key, bytes: 0, created: now() });
    }],
    ["undici:request:bodyChunkReceived", (input) => {
      if (!isRecord(input) || !isRecord(input.request) || !ArrayBuffer.isView(input.chunk)) return;
      const item = inflight.get(input.request);
      if (!item || !input.chunk.byteLength) return;
      item.bytes += input.chunk.byteLength;
      item.first ??= now();
      publish(item, false, now() - item.first);
    }],
    ["undici:request:trailers", finish],
    ["undici:request:error", finish]
  ];
  const safe = listeners.map(([name, listener]) => [
    name,
    (input) => {
      try {
        listener(input);
      } catch {
      }
    }
  ]);
  for (const [name, listener] of safe) subscribe(name, listener);
  return () => {
    for (const [name, listener] of safe) unsubscribe(name, listener);
  };
}
export function mountModelWire(ctx) {
  const tokenCounter = mountTokenCounter(ctx);
  const active = /* @__PURE__ */ new Map();
  const totals = /* @__PURE__ */ new Map();
  const agentScope = new AsyncLocalStorage();
  const providerScope = new AsyncLocalStorage();
  let nextId = 1;
  const stop = observeModelResponses((request) => {
    if (header(request.headers, "x-deepseek-harness-compact") === "1") return;
    const native = header(request.headers, "x-deepseek-harness-session-id");
    if (native) {
      const requestAgent = agentScope.getStore();
      if (requestAgent?.session === native && active.get(native)?.attempt === requestAgent.attempt)
        return requestAgent.key;
      return;
    }
    const provider = providerScope.getStore();
    if (provider && provider.origin === new URL(request.origin).origin && active.get(provider.session)?.key === provider.key) return provider.key;
  }, (item, ended, elapsed) => {
    item.id ??= nextId++;
    let exchanges = totals.get(item.key);
    if (!exchanges) {
      totals.set(item.key, exchanges = /* @__PURE__ */ new Map());
      const oldest2 = totals.keys().next().value;
      if (totals.size > 1024 && oldest2 !== void 0) totals.delete(oldest2);
    }
    exchanges.set(item.id, { id: item.id, bytes: item.bytes, ended, elapsed });
    const oldest = exchanges.keys().next().value;
    if (exchanges.size > 32 && oldest !== void 0) exchanges.delete(oldest);
  });
  const agent = ctx.on("agent/assistant-stream", ({ agent: agent2, frame }) => {
    const session = String(agent2.session.id);
    if (frame.type === "start") {
      const current = { session, key: keyOf(session, frame.turn, frame.step), attempt: frame.attemptId };
      active.set(session, current);
      agentScope.enterWith(current);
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
    providerScope.enterWith(current && origin ? { session, key: current.key, origin } : void 0);
    return next();
  }, { global: true });
  const disposeRoute = ctx.connection.fetch.register({
    path: routePath,
    methods: ["GET"],
    requestBody: "buffered",
    async fetch(request) {
      const params = new URL(request.url).searchParams;
      const session = params.get("session");
      const turn = params.get("turn");
      const step = params.get("step");
      const valid = session && session.length <= 160 && /^\d{1,9}$/.test(turn ?? "") && /^\d{1,9}$/.test(step ?? "");
      const records = valid ? totals.get(keyOf(session, Number(turn), Number(step))) : void 0;
      const tokens = valid ? tokenCounter.get(session, Number(turn), Number(step)) : void 0;
      return Response.json({ samples: records ? [...records.values()] : [], tokens }, { headers: { "Cache-Control": "no-store" } });
    }
  });
  return () => {
    tokenCounter.dispose();
    stop();
    agent();
    dispose();
    headers();
    agentScope.disable();
    providerScope.disable();
    active.clear();
    totals.clear();
    return disposeRoute();
  };
}
