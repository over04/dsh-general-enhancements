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
function localIcon(value) {
  return typeof value === "string" && value.length <= 32768 && /^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/i.test(value) ? value : void 0;
}
function bundle(raw) {
  const item = object(raw);
  const meta = record(item.meta);
  return {
    name: string(item.name),
    title: title(meta?.title),
    icon: localIcon(meta?.icon),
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
  const code = record(item.error)?.code;
  const failure = code === "incompatible-version" || code === "unsupported-platform" ? "compatibility" : code === "invalid-spec" || code === "unexpected-package" || code === "not-bundle" ? "source" : code === "bundle-in-use" || code === "stop-profile" ? "in-use" : code ? "operation" : void 0;
  return {
    application,
    failure,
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
var bulkProtocol = 4;
var bulkPath = "/api/dsh-general-enhancements/plugin-updates";
var maxSelection = 2048;
var maxActionBytes = 16384;
function validSelection(value) {
  return Array.isArray(value) && value.length <= maxSelection && value.every((index, i) => Number.isSafeInteger(index) && index >= 0 && index < maxSelection && (i === 0 || value[i - 1] < index));
}
var cleanView = () => ({ phase: "idle", protocol: bulkProtocol, items: [], jobs: [], issues: [], stale: false, stop: false, unread: false });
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
  if (value.action === "status" && length === 1) return { action: "status" };
  if (value.action === "preview" && length === 1) return { action: "preview" };
  if (value.action === "preview" && length === 2 && (value.mode === "force" || value.mode === "failed"))
    return { action: "preview", mode: value.mode };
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
  return { key: item.key, name: item.name, title: item.title, from: item.from, to: item.to, kind: item.kind, authority };
}
function viewOf(state, ticket) {
  const p = state.plan;
  const issues = [];
  const items = [];
  if (p) {
    let artworkBudget = state.phase === "ready" ? 128 * 1024 : 0;
    for (const row of p.rows) {
      let icon;
      if ((row.candidate || row.reason === "unread" || row.reason === "conflict") && row.icon && row.icon.length <= artworkBudget) {
        icon = row.icon;
        artworkBudget -= icon.length;
      }
      if (row.candidate) items.push({ ...itemOf(row.candidate), icon });
      else if (row.reason === "unread" || row.reason === "conflict") issues.push({
        name: row.name,
        title: row.title,
        icon,
        version: row.version,
        reason: row.reason,
        previous: row.previous
      });
    }
    for (const source of p.sources) {
      if (!source.failed) continue;
      let name2 = "";
      try {
        name2 = new URL(source.url).host;
      } catch {
      }
      issues.push({ name: name2, reason: "source" });
    }
    if (p.market === "failed" && !issues.length) issues.push({ name: "", reason: "source" });
    if (items.length > maxSelection) issues.push({ name: "", reason: "limit" });
  }
  return {
    phase: state.phase,
    protocol: bulkProtocol,
    ticket,
    stale: !!state.stale,
    stop: !!state.stop,
    message: state.message,
    items: items.slice(0, maxSelection),
    checking: state.phase === "refreshing" ? state.checking : void 0,
    jobs: state.jobs.map((job) => ({ ...job, item: itemOf(job.item) })),
    unread: issues.length > 0,
    issues: issues.slice(0, maxSelection)
  };
}

// src/features/plugin-updates/plan.ts
import { createHash } from "node:crypto";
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
async function loadIndex(market, url, names, force) {
  const initial = await market.page(url, { force, offset: 0 });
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
var Sources = class {
  entries = /* @__PURE__ */ new Map();
  clear() {
    this.entries.clear();
  }
  async read(key, mode, load) {
    let slot = this.entries.get(key);
    if (!slot) {
      if (this.entries.size >= 2048) this.entries.delete(this.entries.keys().next().value);
      this.entries.set(key, slot = { at: 0 });
    }
    if (slot.active) {
      if (mode !== "force" || slot.forcing) return slot.active;
      await slot.active;
      return this.read(key, mode, load);
    }
    const force = mode === "force" || mode === "failed" && !!slot.last?.failed;
    if (!force && slot.last && Date.now() - slot.at < 10 * 6e4) return slot.last;
    slot.forcing = force;
    const current = slot;
    const task = async () => {
      try {
        return { value: await load(force), failed: false };
      } catch {
        return { value: current.last?.value, failed: true };
      }
    };
    slot.active = task().then((result) => {
      current.last = result;
      current.at = Date.now();
      current.active = void 0;
      return result;
    });
    return slot.active;
  }
};
var PlanCache = class {
  npm = new Sources();
  git = new Sources();
  clear() {
    this.npm.clear();
    this.git.clear();
  }
};
function identity(parts) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
function candidate(item) {
  return { ...item, key: identity([item.name, item.kind, item.source, item.from, item.to, item.enabled, item.registry, item.index, item.spec]) };
}
async function makePlan(manager, market, cache = new PlanCache(), mode = "force", progress) {
  const bundles = (await manager.bundles()).filter((bundle2) => bundle2.installed);
  if (new Set(bundles.map((item) => item.name)).size !== bundles.length) throw Error("duplicate-bundle");
  const rows = bundles.map(({ name: name2, title: title2, icon, version }) => ({ name: name2, title: title2, icon, version }));
  const git = [], npm = [];
  const byName = new Map(rows.map((row) => [row.name, row]));
  for (const [i, b] of bundles.entries()) {
    if (b.name === SELF) rows[i].reason = "self";
    else if (b.official || !b.update || !b.version || !parse(b.version)) rows[i].reason = "unsupported";
    else (b.update === "git" ? git : npm).push(b);
  }
  const base = (b, to) => ({
    name: b.name,
    title: b.title,
    from: b.version,
    to,
    enabled: b.enabled,
    source: b.source
  });
  const fingerprint = (b) => [b.name, b.version, b.source, b.enabled];
  const names = new Set(git.map((b) => b.name));
  let marketState = market ? "ready" : "off";
  const urls = market && names.size ? await market.indexes().then((list2) => [...new Set(list2.map((i) => i.url))]).catch(() => {
    marketState = "failed";
    return [];
  }) : [];
  const total = urls.length + npm.length;
  let completed = 0;
  const advance = () => progress?.(++completed, total);
  progress?.(0, total);
  const inventory = identity(git.map(fingerprint));
  const indexRead = bounded(urls, 3, async (url) => {
    const result = await cache.git.read(identity([url, inventory]), mode, (force) => loadIndex(market, url, names, force));
    advance();
    return { url, ...result };
  });
  const registryRead = bounded(npm, 3, async (b) => {
    const row = byName.get(b.name);
    const result = await cache.npm.read(identity(fingerprint(b)), mode, async () => {
      const listing3 = await manager.versions(b.name);
      if (listing3.installed !== b.version) throw Error("changed");
      return listing3;
    });
    const listing2 = result.value;
    const target = listing2?.versions.find((v) => v.bundle && !v.deprecated && !v.incompatible && onChannel(b.version, v.version));
    if (!listing2 || result.failed) {
      row.reason = "unread";
      row.previous = target?.version;
    } else if (!target) row.reason = listing2.omitted ? "unread" : listing2.versions.length ? "ineligible" : "current";
    else row.candidate = candidate({ ...base(b, target.version), kind: "registry", registry: listing2.registry });
    advance();
  });
  const [indexes] = await Promise.all([indexRead, registryRead]);
  for (const b of git) {
    const row = byName.get(b.name);
    const options = [];
    const unverified = [];
    let ineligible = false, mismatch = false;
    for (const { url, value, failed } of indexes) {
      const entry = value?.entries.get(b.name);
      if (!entry?.versions.length) continue;
      if (entry.installed !== b.version) {
        mismatch = true;
        continue;
      }
      for (const version of entry.versions) {
        if (!version.update) continue;
        if (!version.compatible || !onChannel(b.version, version.version)) {
          ineligible = true;
          continue;
        }
        if (failed) {
          unverified.push(version);
          if (!row.previous || compare(parse(version.version), parse(row.previous)) > 0) row.previous = version.version;
          continue;
        }
        options.push({ ...base(b, version.version), kind: "git", spec: version.spec, index: url });
      }
    }
    options.sort((a, b2) => compare(parse(b2.to), parse(a.to)));
    const top = options[0];
    if (mismatch) row.reason = "unread";
    else if (!top) row.reason = !indexes.length || indexes.some((r) => r.failed) ? "unread" : ineligible ? "ineligible" : "current";
    else if (options.some((o) => compare(parse(top.to), parse(o.to)) === 0 && o.spec !== top.spec) || unverified.some((o) => compare(parse(top.to), parse(o.version)) === 0 && o.spec !== top.spec)) row.reason = "conflict";
    else row.candidate = candidate(top);
  }
  const sources = indexes.map(({ url, value, failed }) => failed ? { url, failed: true } : { url, at: value?.at });
  return { rows, sources, market: marketState, at: Date.now() };
}

// src/features/plugin-updates/queue.ts
var success = (application) => application === "applied" || application === "restart-required";
var Queue = class {
  constructor(manager, guard, requestId, cache = new PlanCache()) {
    this.manager = manager;
    this.guard = guard;
    this.requestId = requestId;
    this.cache = cache;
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
  async refresh(mode = "cached") {
    if (!this.alive || this.snapshot.phase === "running" || this.snapshot.phase === "refreshing") return;
    const generation = ++this.generation;
    this.patch({ phase: "refreshing", checking: void 0, jobs: [], stale: false, stop: false, message: void 0 });
    try {
      const plan = await makePlan(this.manager, this.market, this.cache, mode, (completed, total) => {
        if (generation === this.generation) this.patch({ checking: { completed, total } });
      });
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
      const prior = await read();
      if (!sameBundle(prior, item)) {
        this.job(index, "stale", { version: prior?.version });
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
      this.job(index, this.snapshot.jobs[index].status, {
        version: current?.installed ? current.version : void 0,
        failure: restore?.failure ?? result.failure
      });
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
import { AsyncLocalStorage } from "node:async_hooks";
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
function installReader(market, force) {
  const original = market.fetchIndexBody, consume = market.readBody;
  if (typeof original !== "function" || typeof consume !== "function") return;
  const old = Object.getOwnPropertyDescriptor(market, "fetchIndexBody");
  const body = async function(url, signal, failed) {
    if (force.getStore() !== url) return Reflect.apply(original, this, [url, signal, failed]);
    let response;
    try {
      const address = await freshIndexURL(new URL(url), fetch, signal);
      response = await fetch(address, { signal, redirect: "error", headers: {
        accept: "application/json",
        "cache-control": "no-cache",
        pragma: "no-cache"
      } });
    } catch (err) {
      throw failed("Index request failed", err);
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw failed("HTTP " + response.status);
    }
    return Reflect.apply(consume, this, [response, failed]);
  };
  try {
    Object.defineProperty(market, "fetchIndexBody", { configurable: true, writable: true, value: body });
  } catch {
    return;
  }
  return () => {
    if (Object.getOwnPropertyDescriptor(market, "fetchIndexBody")?.value !== body) return;
    if (old) Object.defineProperty(market, "fetchIndexBody", old);
    else Reflect.deleteProperty(market, "fetchIndexBody");
  };
}
var batchRead = new AsyncLocalStorage();
function readingPlan(read) {
  return batchRead.run(true, read);
}
function enableDiscoverRevalidation(service, onRefresh) {
  const market = record(service);
  const original = market?.document;
  if (!market || typeof original !== "function" || typeof market.search !== "function" || typeof market.fetchIndex !== "function" || !(market.pending instanceof Map)) return () => {
  };
  const force = new AsyncLocalStorage();
  const restoreReader = installReader(market, force);
  const old = Object.getOwnPropertyDescriptor(market, "document");
  const pending = market.pending;
  let active = true;
  const read = async function(url, refresh, fetchedAt) {
    const address = active && refresh === true ? httpAddress(url) : void 0;
    const native = () => original.call(this, url, refresh, fetchedAt);
    if (!active || refresh !== true) return native();
    const external = !batchRead.getStore();
    if (!address || address.href !== url) {
      const result2 = await native();
      if (active && external) onRefresh?.();
      return result2;
    }
    const inFlight = pending.get(url);
    if (inFlight) await inFlight.catch(() => {
    });
    if (!active) return native();
    const result = await (restoreReader ? force.run(url, native) : revalidateDuring(address, native));
    if (active && external) onRefresh?.();
    return result;
  };
  try {
    Object.defineProperty(market, "document", { configurable: true, writable: true, value: read });
  } catch {
    restoreReader?.();
    return () => {
    };
  }
  return () => {
    active = false;
    restoreReader?.();
    force.disable();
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
  const cache = new PlanCache();
  let market;
  let busy = false;
  let alive = true;
  function snapshot(run) {
    const state = run.queue.get();
    if (state.phase === "ready" && state.plan && state.plan.at < now() - previewAge && !state.stale) run.queue.invalidate();
    const view = viewOf(run.queue.get(), run.ticket);
    if (state.phase === "ready" && state.plan && !view.stale) view.expiresIn = Math.max(0, state.plan.at + previewAge - now());
    return json(view);
  }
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
  async function fetch2(request) {
    if (!alive) return json(null, 503);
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
    const { tab: id, ...payload } = record(raw) ?? {};
    if (!validTab(id)) return bad("tab");
    const action = decodeAction(payload);
    if (!action) return bad("action");
    let run = runs.get(id);
    if (action.action === "status") {
      if (!run) return json(cleanView());
      run.lastSeen = now();
      return snapshot(run);
    }
    if (action.action === "preview") {
      if (!run) {
        trim();
        if (runs.size >= cap) return json(null, 429);
        const queue = new Queue(manager, guard, randomUUID2, cache);
        queue.setMarket(market);
        run = { queue, lastSeen: now() };
        runs.set(id, run);
      }
      run.lastSeen = now();
      const { phase } = run.queue.get();
      if (phase !== "running" && phase !== "refreshing") {
        run.ticket = randomUUID2();
        run.started = void 0;
        void run.queue.refresh(action.mode);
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
    fetch: fetch2,
    setMarket(next) {
      cache.clear();
      market = next;
      for (const { queue } of runs.values()) queue.setMarket(market);
    },
    indexChanged() {
      cache.git.clear();
      for (const { queue } of runs.values()) if (queue.get().phase === "ready" && queue.get().plan?.sources.length) queue.invalidate();
    },
    progress(raw) {
      const event = readStep(raw);
      if (event) for (const { queue } of runs.values()) queue.progress(event.requestId, event.step);
    },
    change(stopActive) {
      cache.clear();
      for (const { queue } of runs.values()) queue.invalidate(stopActive);
    },
    dispose() {
      alive = false;
      cache.clear();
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
        methods: ["POST"],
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
        const restore = enableDiscoverRevalidation(market.pluginMarket, runs.indexChanged);
        const source = bindMarket(market.pluginMarket, "host");
        runs.setMarket({ ...source, page: (url, opts) => readingPlan(() => source.page(url, opts)) });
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
