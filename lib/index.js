// Generated from TypeScript by npm run build.

// src/host/index.ts
import { mountToolInterrupt } from "./tool-interrupt.js";
import { mountToolDeadline } from "./tool-deadline.js";
import { mountModelWire } from "./model-wire.js";

// src/features/plugin-updates/host.ts
import { randomUUID as randomUUID2 } from "node:crypto";

// src/features/plugin-updates/service.ts
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function object(value) {
  const result = record(value);
  if (!result) throw Error("invalid-response");
  return result;
}
function string(value) {
  if (typeof value !== "string" || !value) throw Error("invalid-response");
  return value;
}
function optionalString(value) {
  return value === void 0 ? void 0 : string(value);
}
function boolean(value) {
  if (typeof value !== "boolean") throw Error("invalid-response");
  return value;
}
function count(value) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw Error("invalid-response");
  return value;
}
function list(value, decode) {
  if (!Array.isArray(value)) throw Error("invalid-response");
  return value.map(decode);
}
function fn(target, name2, mode) {
  const method = object(target)[name2];
  if (typeof method !== "function") throw Error("unavailable");
  return async (...args) => {
    const raw = await Reflect.apply(method, target, args);
    if (mode === "host") return raw;
    const answer = object(raw);
    if (answer.ok !== true) throw Error("remote-refused");
    return answer.value;
  };
}
function title(value) {
  if (typeof value === "string") return value.trim() || void 0;
  const translations = Object.entries(record(value) ?? {}).flatMap(([locale, text]) => typeof text === "string" && text.trim() ? [[locale.toLowerCase(), text]] : []);
  return translations.length ? Object.fromEntries(translations) : void 0;
}
function bundle(raw) {
  const item = object(raw);
  return {
    name: string(item.name),
    title: title(record(item.meta)?.title),
    version: optionalString(item.version),
    source: optionalString(item.source),
    installed: boolean(item.installed),
    enabled: boolean(item.enabled),
    official: boolean(item.official),
    update: item.update === "git" || item.update === "registry" ? item.update : void 0
  };
}
function listing(raw) {
  const item = object(raw);
  if (item.status !== "listed") throw Error("registry-refused");
  return {
    installed: string(item.installed),
    registry: item.registry === null ? null : string(item.registry),
    omitted: count(item.omitted),
    versions: list(item.versions, (raw2) => {
      const version = object(raw2);
      return {
        version: string(version.version),
        bundle: boolean(version.bundle),
        deprecated: version.deprecated !== void 0,
        incompatible: version.incompatible !== void 0
      };
    })
  };
}
function change(raw) {
  const item = object(raw);
  const { application } = item;
  if (application !== "applied" && application !== "restart-required" && application !== "overridden" && application !== "failed" && application !== "cancelled") throw Error("invalid-response");
  return {
    application,
    changed: boolean(item.changed),
    pendingBuilds: Array.isArray(item.pendingBuilds) && item.pendingBuilds.length > 0
  };
}
function update(raw) {
  const item = object(raw);
  if (typeof item.from !== "string" || item.step !== "check" && item.step !== "remove" && item.step !== "install")
    throw Error("invalid-response");
  return {
    from: item.from,
    to: string(item.to),
    step: item.step,
    result: change(item.result),
    restore: item.restore === void 0 ? void 0 : change(item.restore)
  };
}
function bindManager(raw, mode = "remote") {
  const bundles = fn(raw, "listBundles", mode), versions = fn(raw, "listVersions", mode), apply2 = fn(raw, "updateBundle", mode);
  let useOptions;
  return {
    bundles: async () => {
      if (useOptions !== void 0) return list(await bundles(...useOptions ? [{}] : []), bundle);
      try {
        const result = list(await bundles(), bundle);
        useOptions = false;
        return result;
      } catch {
        const result = list(await bundles({}), bundle);
        useOptions = true;
        return result;
      }
    },
    versions: async (name2) => listing(await versions(name2, {})),
    update: async (item, requestId) => update(await apply2(item.name, item.to, {
      requestId,
      ...item.kind === "git" ? { spec: item.spec } : { registry: item.registry }
    }))
  };
}
function bindMarket(raw, mode = "remote") {
  const indexes = fn(raw, "listIndexes", mode), search = fn(raw, "search", mode);
  return {
    indexes: async () => list(await indexes(), (raw2) => ({ url: string(object(raw2).url) })),
    page: async (url, { force, offset, fetchedAt }) => {
      const answer = object(await search(url, {
        sort: { kind: "index" },
        limit: 100,
        offset,
        ...force ? { refresh: true } : {},
        ...fetchedAt !== void 0 ? { fetchedAt } : {}
      }));
      return {
        fetchedAt: count(answer.fetchedAt),
        nextOffset: answer.nextOffset === null ? null : count(answer.nextOffset),
        entries: list(answer.entries, (raw2) => {
          const item = object(raw2);
          return {
            name: string(item.name),
            installed: optionalString(object(item.installation).installedVersion),
            versions: list(item.versions, (raw3) => {
              const version = object(raw3);
              return {
                version: string(version.version),
                spec: string(object(version.install).spec),
                update: boolean(version.update),
                compatible: boolean(object(version.compatibility).compatible)
              };
            })
          };
        })
      };
    }
  };
}
function readStep(raw) {
  const value = record(raw);
  const step = value?.step;
  if (typeof value?.requestId === "string" && (step === "checking" || step === "removing" || step === "installing" || step === "restoring"))
    return { requestId: value.requestId, step };
}

// src/features/plugin-updates/batch-protocol.ts
var bulkProtocol = 2;
var bulkPath = "/api/dsh-general-enhancements/plugin-updates";
var tabHeader = "x-dsh-general-bulk-tab";
var maxSelection = 2048;
var maxActionBytes = 16384;
function validSelection(value) {
  return Array.isArray(value) && value.length <= maxSelection && value.every((index, i) => Number.isSafeInteger(index) && index >= 0 && index < maxSelection && (i === 0 || value[i - 1] < index));
}
var cleanView = () => ({ phase: "idle", protocol: bulkProtocol, items: [], jobs: [], stale: false, stop: false, unread: false });
function validTab(value) {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
}
function validTicket(value) {
  return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}
function decodeAction(raw) {
  const value = record(raw);
  if (!value) return;
  const length = Object.keys(value).length;
  if (value.action === "preview" && length === 1) return { action: "preview" };
  if (!validTicket(value.ticket)) return;
  if (value.action === "stop" && length === 2) return { action: "stop", ticket: value.ticket };
  if (value.action === "start" && length === 3 && validSelection(value.selected) && value.selected.length)
    return { action: "start", ticket: value.ticket, selected: value.selected };
}
function itemOf(item) {
  const address = item.kind === "git" ? item.index : item.registry;
  let authority;
  try {
    if (address) authority = new URL(address).host || void 0;
  } catch {
  }
  return { name: item.name, title: item.title, from: item.from, to: item.to, kind: item.kind, authority };
}
function viewOf(state, ticket) {
  const p = state.plan;
  return {
    phase: state.phase,
    protocol: bulkProtocol,
    ticket,
    stale: !!state.stale,
    stop: !!state.stop,
    message: state.message,
    items: p?.rows.flatMap((row) => row.candidate ? [itemOf(row.candidate)] : []).slice(0, maxSelection) ?? [],
    jobs: state.jobs.map((job) => ({ item: itemOf(job.item), status: job.status, oldVersionRestored: job.oldVersionRestored })),
    unread: !!(p && (p.rows.filter((row) => row.candidate).length > maxSelection || p.market === "failed" || p.sources.some((source) => source.failed) || p.rows.some((row) => row.reason === "unread" || row.reason === "conflict")))
  };
}

// src/features/plugin-updates/plan.ts
var SELF = "dsh-general-enhancements";
function parse(version) {
  if (version.length > 256) return null;
  const match = /^([0-9]+)\.([0-9]+)\.([0-9]+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(version);
  return match && { core: match.slice(1, 4).map((n) => BigInt(n)), pre: match[4]?.split(".") };
}
function channel(pre) {
  return pre?.[0];
}
function compare(a, b) {
  if (!a || !b) return 0;
  for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i] > b.core[i] ? 1 : -1;
  if (!a.pre || !b.pre) return !a.pre && !b.pre ? 0 : !a.pre ? 1 : -1;
  for (let i = 0; i < Math.min(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i];
    if (x === y) continue;
    const xn = /^[0-9]+$/.test(x), yn = /^[0-9]+$/.test(y);
    if (xn && yn) return BigInt(x) === BigInt(y) ? 0 : BigInt(x) > BigInt(y) ? 1 : -1;
    return xn ? -1 : yn || x > y ? 1 : -1;
  }
  return Math.sign(a.pre.length - b.pre.length);
}
function onChannel(from, target) {
  const a = parse(from), b = parse(target);
  return !!a && !!b && compare(b, a) > 0 && channel(a.pre) === channel(b.pre);
}
function sameBundle(bundle2, item) {
  return !!bundle2?.installed && bundle2.version === item.from && bundle2.source === item.source && bundle2.update === item.kind && bundle2.enabled === item.enabled;
}
async function bounded(items, limit, work) {
  const result = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(items.length, limit) }, async () => {
    while (next < items.length) {
      const i = next++;
      result[i] = await work(items[i]);
    }
  }));
  return result;
}
async function loadIndex(market, url, names) {
  const initial = await market.page(url, { force: true, offset: 0 });
  const entries = /* @__PURE__ */ new Map();
  let page = initial;
  let offset = 0;
  for (let i = 0; i < 100; i++) {
    if (page.fetchedAt !== initial.fetchedAt) throw Error("index-changed");
    for (const entry of page.entries) {
      if (names.has(entry.name)) {
        if (entries.has(entry.name)) throw Error("duplicate-plugin");
        entries.set(entry.name, entry);
      }
    }
    const next = page.nextOffset;
    if (next === null || entries.size === names.size) return { at: initial.fetchedAt, entries };
    if (next <= offset) throw Error("invalid-pagination");
    offset = next;
    page = await market.page(url, { force: false, offset, fetchedAt: initial.fetchedAt });
  }
  throw Error("index-too-large");
}
async function makePlan(manager, market) {
  const bundles = (await manager.bundles()).filter((bundle2) => bundle2.installed);
  if (new Set(bundles.map((item) => item.name)).size !== bundles.length) throw Error("duplicate-bundle");
  const names = new Set(bundles.filter((bundle2) => bundle2.update === "git" && bundle2.name !== SELF).map((item) => item.name));
  let marketState = market ? "ready" : "off";
  const indexRead = market && market.indexes().then((list2) => bounded([...new Set(list2.map((index) => index.url))], 3, async (url) => {
    try {
      return { url, ...await loadIndex(market, url, names) };
    } catch {
      return { url };
    }
  })).catch(() => {
    marketState = "failed";
    return [];
  });
  const baseRow = (bundle2) => ({ name: bundle2.name, version: bundle2.version });
  const show = (bundle2, reason) => ({ ...baseRow(bundle2), reason });
  const baseCandidate = (bundle2, from, to) => ({
    name: bundle2.name,
    title: bundle2.title,
    from,
    to,
    enabled: bundle2.enabled,
    source: bundle2.source
  });
  const rows = await bounded(bundles, 3, async (bundle2) => {
    const from = bundle2.version;
    if (bundle2.name === SELF) return show(bundle2, "self");
    if (bundle2.official || !bundle2.update || !from || !parse(from)) return show(bundle2, "unsupported");
    if (bundle2.update === "registry") {
      try {
        const listing2 = await manager.versions(bundle2.name);
        if (listing2.installed !== from) return show(bundle2, "unread");
        const target = listing2.versions.find((version) => version.bundle && !version.deprecated && !version.incompatible && onChannel(from, version.version));
        if (!target) return show(bundle2, listing2.omitted ? "unread" : listing2.versions.length ? "ineligible" : "current");
        return { ...baseRow(bundle2), candidate: {
          ...baseCandidate(bundle2, from, target.version),
          kind: "registry",
          registry: listing2.registry
        } };
      } catch {
        return show(bundle2, "unread");
      }
    }
    const indexes = await indexRead;
    if (!indexes?.length || indexes.some((result) => !("entries" in result) || !result.entries)) return show(bundle2, "unread");
    const candidates = [];
    let ineligible = false;
    for (const result of indexes) {
      const entry = "entries" in result ? result.entries.get(bundle2.name) : void 0;
      if (!entry || !entry.versions.length) continue;
      if (entry.installed !== from) return show(bundle2, "unread");
      for (const version of entry.versions) {
        if (!version.update) continue;
        if (!version.compatible || !onChannel(from, version.version)) {
          ineligible = true;
          continue;
        }
        candidates.push({
          ...baseCandidate(bundle2, from, version.version),
          kind: "git",
          spec: version.spec,
          index: result.url
        });
      }
    }
    if (!candidates.length) return show(bundle2, ineligible ? "ineligible" : "current");
    candidates.sort((a, b) => compare(parse(b.to), parse(a.to)));
    const top = candidates[0];
    if (candidates.some((other) => compare(parse(top.to), parse(other.to)) === 0 && other.spec !== top.spec))
      return show(bundle2, "conflict");
    return { ...baseRow(bundle2), candidate: top };
  });
  const sources = (await indexRead ?? []).map((item) => !("at" in item) ? { url: item.url, failed: true } : { url: item.url, at: item.at });
  return { rows, sources, market: marketState, at: Date.now() };
}

// src/features/plugin-updates/queue.ts
var success = (application) => application === "applied" || application === "restart-required";
var Queue = class {
  constructor(manager, guard, requestId) {
    this.manager = manager;
    this.guard = guard;
    this.requestId = requestId;
  }
  snapshot = { phase: "idle", marketAvailable: false, jobs: [] };
  listeners = /* @__PURE__ */ new Set();
  market;
  generation = 0;
  alive = true;
  active;
  get = () => this.snapshot;
  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  patch(change2) {
    if (!this.alive) return;
    this.snapshot = { ...this.snapshot, ...change2 };
    for (const listener of this.listeners) listener();
  }
  job(index, status, extra = {}) {
    this.patch({ jobs: this.snapshot.jobs.map((job, i) => i === index ? { ...job, status, ...extra } : job) });
  }
  setMarket(market) {
    if (this.market === market) return;
    this.market = market;
    this.patch({ marketAvailable: !!market });
    this.invalidate();
  }
  invalidate(stopActive = true) {
    if (this.snapshot.phase === "running" && !stopActive) return;
    this.generation++;
    this.patch({
      stale: this.snapshot.plan !== void 0,
      ...this.snapshot.phase === "running" ? { stop: true, message: "changed" } : {}
    });
  }
  dispose() {
    this.alive = false;
    this.generation++;
    this.listeners.clear();
  }
  progress(id, step) {
    if (this.active?.id === id) this.job(this.active.index, step);
  }
  async refresh() {
    if (!this.alive || this.snapshot.phase === "running" || this.snapshot.phase === "refreshing") return;
    const generation = ++this.generation;
    this.patch({ phase: "refreshing", plan: void 0, jobs: [], stale: false, stop: false, message: void 0 });
    try {
      const plan = await makePlan(this.manager, this.market);
      if (generation !== this.generation) this.patch({ phase: "error", message: "changed", stale: true });
      else this.patch({ phase: "ready", plan });
    } catch {
      this.patch({ phase: "error", message: "refresh" });
    }
  }
  stop() {
    if (this.snapshot.phase === "running") this.patch({ stop: true, message: "stopped" });
  }
  async start(plan, selected) {
    if (!this.alive || this.snapshot.phase !== "ready" || this.snapshot.stale || this.snapshot.plan !== plan) return;
    const all = plan.rows.flatMap((row) => row.candidate ? [row.candidate] : []);
    if (selected?.some((i) => !Number.isSafeInteger(i) || i < 0 || i >= all.length) || selected && new Set(selected).size !== selected.length) return;
    const candidates = selected ? selected.map((index) => all[index]) : all;
    if (candidates.length === 0) return;
    this.patch({
      phase: "running",
      stop: false,
      message: void 0,
      jobs: candidates.map((item) => ({ item, status: "queued" }))
    });
    try {
      const acquired = await this.guard(async () => {
        for (const [i, item] of candidates.entries()) {
          if (!this.alive || this.snapshot.stop) break;
          if (!await this.one(item, i)) break;
        }
      });
      if (!acquired) this.patch({ message: "busy" });
    } catch {
      this.patch({ message: "attention" });
    } finally {
      this.active = void 0;
      this.patch({ phase: "done", stale: true, jobs: this.snapshot.jobs.map((job) => job.status === "queued" ? { ...job, status: "not-run" } : job) });
    }
  }
  async one(item, index) {
    this.job(index, "starting");
    const read = async () => (await this.manager.bundles()).find((bundle2) => bundle2.name === item.name);
    try {
      if (!sameBundle(await read(), item)) {
        this.job(index, "stale");
        return true;
      }
      if (!this.alive || this.snapshot.stop) {
        this.job(index, "not-run");
        return false;
      }
      const id = this.requestId();
      this.active = { id, index };
      const update2 = await this.manager.update(item, id);
      this.active = void 0;
      if (!this.alive) return false;
      const { result, restore, from, to, step } = update2;
      const current = await read();
      if (to !== item.to || from !== item.from && !(step === "check" && !result.changed))
        return this.halt(index, "unknown");
      if (result.application === "applied" || result.application === "restart-required") {
        if (current?.installed && current.version === item.to && current.enabled === item.enabled) {
          this.job(index, result.application === "applied" ? "applied" : "restart");
          return true;
        }
        return this.halt(index, "unknown");
      }
      if (result.application === "overridden") return this.halt(index, "unknown");
      const intact = sameBundle(current, item);
      if (restore && (!success(restore.application) || !intact)) return this.halt(index, "restore-failed");
      if (result.pendingBuilds) return this.halt(index, "approval", !!restore && intact);
      if (result.application === "cancelled") return this.halt(index, intact ? "cancelled" : "unknown", !!restore && intact);
      if (!intact || step === "remove" && result.changed) return this.halt(index, "unknown");
      this.job(index, restore ? "restored" : "failed");
      return true;
    } catch {
      this.active = void 0;
      return this.halt(index, "unknown");
    }
  }
  halt(index, status, oldVersionRestored = false) {
    this.job(index, status, { oldVersionRestored });
    this.patch({ message: "attention" });
    return false;
  }
};

// src/features/plugin-updates/discover-refresh.ts
import { randomUUID } from "node:crypto";
var freshKey = "__dsh_index_refresh";
function httpAddress(source) {
  if (typeof source !== "string") return;
  try {
    const url = new URL(source);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password && !url.hash) return url;
  } catch {
  }
}
function upstreamRefreshURL(source, nonce) {
  if (source.origin !== "https://raw.githubusercontent.com" || source.search || source.pathname.split("/").slice(1).filter(Boolean).length < 4) return source.href;
  const target = new URL(source);
  target.searchParams.set(freshKey, nonce);
  return target.href;
}
function githubBranch(source) {
  if (source.origin !== "https://raw.githubusercontent.com" || source.search) return;
  const [owner, repo, ...tail] = source.pathname.slice(1).split("/");
  if (!owner || !repo || !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(owner) || !/^[a-z0-9_.-]{1,100}$/i.test(repo)) return;
  const explicit = tail[0] === "refs" && tail[1] === "heads";
  const branch = explicit ? tail[2] : tail[0];
  const path = tail.slice(explicit ? 3 : 1);
  if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(branch) || !explicit && branch !== "main" && branch !== "master" || path.length === 0 || path.some((part) => !part)) return;
  return {
    endpoint: new URL("https://api.github.com/repos/" + owner + "/" + repo + "/git/ref/heads/" + encodeURIComponent(branch)),
    ref: "refs/heads/" + branch,
    pinned: (sha) => "https://raw.githubusercontent.com/" + owner + "/" + repo + "/" + sha + "/" + path.join("/")
  };
}
async function smallJSON(response) {
  if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "") || Number(response.headers.get("content-length") ?? 0) > 16384) {
    await response.body?.cancel();
    return void 0;
  }
  if (!response.body) return;
  const reader = response.body.getReader(), text = new TextDecoder();
  let bytes = 0, body = "";
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) return JSON.parse(body + text.decode());
      bytes += next.value.byteLength;
      if (bytes > 16384) {
        await reader.cancel();
        return;
      }
      body += text.decode(next.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}
async function freshIndexURL(source, fetcher, lifetime) {
  const branch = githubBranch(source);
  if (branch) {
    try {
      const signal = AbortSignal.any([lifetime, AbortSignal.timeout(2500)]);
      const response = await fetcher(branch.endpoint, {
        signal,
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        headers: { accept: "application/json", "cache-control": "no-cache", pragma: "no-cache" }
      });
      const answer = record(await smallJSON(response));
      const object2 = record(answer?.object);
      if (answer?.ref === branch.ref && object2?.type === "commit" && typeof object2.sha === "string" && /^[0-9a-f]{40}$/.test(object2.sha)) return branch.pinned(object2.sha);
    } catch {
    }
  }
  return upstreamRefreshURL(source, randomUUID());
}
function revalidateDuring(url, read) {
  const prior = globalThis.fetch;
  if (typeof prior !== "function") return read();
  const fresh = (input, init) => {
    if (input !== url.href || init?.redirect !== "error" || !init.signal || init.method !== void 0 && init.method !== "GET") return prior(input, init);
    const headers = new Headers(init.headers);
    if (headers.get("accept") !== "application/json") return prior(input, init);
    headers.set("cache-control", "no-cache");
    headers.set("pragma", "no-cache");
    return freshIndexURL(url, prior, init.signal).then((address) => prior(address, { ...init, headers }));
  };
  try {
    globalThis.fetch = fresh;
  } catch {
    return read();
  }
  try {
    return read();
  } finally {
    if (globalThis.fetch === fresh) globalThis.fetch = prior;
  }
}
function enableDiscoverRevalidation(service) {
  const market = record(service);
  const original = market?.document;
  if (!market || typeof original !== "function" || typeof market.search !== "function" || typeof market.fetchIndex !== "function" || !(market.pending instanceof Map)) return () => {
  };
  const old = Object.getOwnPropertyDescriptor(market, "document");
  const pending = market.pending;
  let active = true;
  const read = async function(url, refresh, fetchedAt) {
    const address = active && refresh === true ? httpAddress(url) : void 0;
    if (!address || address.href !== url) return original.call(this, url, refresh, fetchedAt);
    const inFlight = pending.get(url);
    if (inFlight) await inFlight.catch(() => {
    });
    return active ? revalidateDuring(address, () => original.call(this, url, refresh, fetchedAt)) : original.call(this, url, refresh, fetchedAt);
  };
  try {
    Object.defineProperty(market, "document", { configurable: true, writable: true, value: read });
  } catch {
    return () => {
    };
  }
  return () => {
    active = false;
    if (Object.getOwnPropertyDescriptor(market, "document")?.value !== read) return;
    if (old) Object.defineProperty(market, "document", old);
    else Reflect.deleteProperty(market, "document");
  };
}

// src/features/plugin-updates/host.ts
var keep = 24 * 60 * 6e4;
var previewAge = 15 * 6e4;
var cap = 24;
var json = (value, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
var bad = (error) => json({ protocol: bulkProtocol, error }, 400);
function browserPost(request) {
  const site = request.headers.get("sec-fetch-site"), origin = request.headers.get("origin");
  if (site && site !== "same-origin") return false;
  if (!origin) return site === "same-origin";
  try {
    const page = new URL(origin);
    return page.origin === origin && (page.protocol === "http:" || page.protocol === "https:") && (site === "same-origin" || page.host === request.headers.get("host"));
  } catch {
    return false;
  }
}
function makeRuns(manager, now = Date.now) {
  const runs = /* @__PURE__ */ new Map();
  let market;
  let busy = false;
  let alive = true;
  const snapshot = (run) => json(viewOf(run.queue.get(), run.ticket));
  async function guard(action) {
    if (busy || !alive) return false;
    busy = true;
    try {
      await action();
      return true;
    } finally {
      busy = false;
    }
  }
  function trim() {
    const inactive = [...runs].filter(([, run]) => {
      const { phase } = run.queue.get();
      return phase !== "running" && phase !== "refreshing";
    }).sort(([, a], [, b]) => a.lastSeen - b.lastSeen);
    for (const [id, run] of inactive) {
      if (run.lastSeen < now() - keep) {
        run.queue.dispose();
        runs.delete(id);
      }
    }
    if (runs.size >= cap) {
      const oldest = inactive.find(([id]) => runs.has(id));
      if (oldest) {
        oldest[1].queue.dispose();
        runs.delete(oldest[0]);
      }
    }
  }
  async function fetch(request) {
    if (!alive) return json(null, 503);
    const id = request.headers.get(tabHeader);
    if (!validTab(id)) return bad("tab");
    if (request.method === "GET") {
      const run2 = runs.get(id);
      if (!run2) return json(cleanView());
      run2.lastSeen = now();
      return snapshot(run2);
    }
    if (request.method !== "POST") return json(null, 405);
    if (!browserPost(request)) return json(null, 403);
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) return json(null, 415);
    if (Number(request.headers.get("content-length") ?? "0") > maxActionBytes) return json(null, 413);
    let raw;
    try {
      const body = await request.text();
      if (Buffer.byteLength(body) > maxActionBytes) return json(null, 413);
      raw = JSON.parse(body);
    } catch {
      return bad("body");
    }
    if (!alive || request.signal.aborted) return json(null, 503);
    const action = decodeAction(raw);
    if (!action) return bad("action");
    let run = runs.get(id);
    if (action.action === "preview") {
      if (!run) {
        trim();
        if (runs.size >= cap) return json(null, 429);
        const queue = new Queue(manager, guard, randomUUID2);
        queue.setMarket(market);
        run = { queue, lastSeen: now() };
        runs.set(id, run);
      }
      run.lastSeen = now();
      const { phase } = run.queue.get();
      if (phase !== "running" && phase !== "refreshing") {
        run.ticket = randomUUID2();
        run.started = void 0;
        void run.queue.refresh();
      }
      return snapshot(run);
    }
    if (!run) return json(cleanView(), 409);
    run.lastSeen = now();
    if (action.ticket !== run.ticket) return json(viewOf(run.queue.get(), run.ticket), 409);
    if (action.action === "stop") {
      run.queue.stop();
      return snapshot(run);
    }
    if (run.started === action.ticket) return snapshot(run);
    const s = run.queue.get();
    if (s.phase !== "ready" || s.stale || !s.plan || !s.plan.rows.some((row) => row.candidate)) {
      return json(viewOf(s, run.ticket), 409);
    }
    if (s.plan.at < now() - previewAge) {
      run.queue.invalidate();
      return json(viewOf(run.queue.get(), run.ticket), 409);
    }
    const candidates = s.plan.rows.flatMap((row) => row.candidate ? [row.candidate] : []);
    if (action.selected.some((index) => index >= candidates.length)) return bad("selection");
    run.started = action.ticket;
    void run.queue.start(s.plan, action.selected);
    return snapshot(run);
  }
  return {
    fetch,
    setMarket(next) {
      market = next;
      for (const { queue } of runs.values()) queue.setMarket(market);
    },
    progress(raw) {
      const event = readStep(raw);
      if (event) for (const { queue } of runs.values()) queue.progress(event.requestId, event.step);
    },
    change(stopActive) {
      for (const { queue } of runs.values()) queue.invalidate(stopActive);
    },
    dispose() {
      alive = false;
      for (const { queue } of runs.values()) queue.dispose();
      runs.clear();
    }
  };
}
function mountBulkUpdatesHost(ctx) {
  ctx.inject(["connection", "pluginManager"], (scope) => {
    const runs = makeRuns(bindManager(scope.pluginManager, "host"));
    scope.effect(() => {
      const release = scope.connection.fetch.register({
        path: bulkPath,
        methods: ["GET", "POST"],
        requestBody: "buffered",
        fetch: runs.fetch
      });
      const progress = scope.on("plugin-manager/update-state", runs.progress);
      const change2 = scope.on("plugin-manager/changed", () => runs.change(false));
      return () => {
        runs.dispose();
        progress();
        change2();
        return release();
      };
    }, "dsh-general-bulk-update-queue");
    scope.inject(["pluginMarket"], (market) => {
      market.effect(() => {
        const restore = enableDiscoverRevalidation(market.pluginMarket);
        runs.setMarket(bindMarket(market.pluginMarket, "host"));
        const change2 = scope.on("plugin-market/changed", () => runs.change(true));
        return () => {
          change2();
          restore();
          runs.setMarket(void 0);
        };
      }, "dsh-general-bulk-update-indexes");
    });
  });
}

// src/host/index.ts
var name = "dsh-general-enhancements";
function apply(ctx) {
  mountBulkUpdatesHost(ctx);
  ctx.inject(["connection", "tools"], (scope) => {
    scope.effect(() => mountToolDeadline(scope), "dsh-general-tool-deadline");
    scope.effect(() => mountToolInterrupt(scope), "dsh-general-tool-interrupt");
  });
  ctx.inject(["connection"], (scope) => {
    scope.effect(() => mountModelWire(scope), "dsh-general-model-wire");
  });
}
export {
  apply,
  name
};
