// Generated from TypeScript by npm run build.

// src/features/model-metrics/tokenizer-worker.ts
import { parentPort } from "node:worker_threads";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
function isRecord(value) {
  return typeof value === "object" && value !== null;
}
function isTokenWorkerRequest(value) {
  return isRecord(value) && typeof value.id === "number" && (value.model === void 0 || typeof value.model === "string") && Array.isArray(value.blocks) && value.blocks.every((block) => isRecord(block) && (block.kind === "reasoning" || block.kind === "text" || block.kind === "tool") && typeof block.text === "string" && (block.call === void 0 || typeof block.call === "string") && (block.name === void 0 || typeof block.name === "string"));
}
var MATCH_FLOOR = 0.3;
var PROFILES = [
  { profile: "deepseek-v4", names: ["deepseek-v4.1", "deepseek-v4", "deepseek-flash"] },
  {
    profile: "o200k",
    names: ["gpt-4.1", "gpt-4.5", "gpt-4o", "gpt-5", "o1-preview", "o1-mini", "o1-pro", "o3-mini", "o3-pro", "o4-mini"],
    shortNames: ["o1", "o3", "o4"]
  },
  { profile: "cl100k", names: ["gpt-4-turbo", "gpt-4", "gpt-3.5-turbo"] }
];
function tokenizerProfile(raw, profiles = PROFILES) {
  const model = String(raw ?? "").split("/").at(-1)?.trim().toLowerCase().replace(/[_ ]+/g, "-");
  if (!model) return "fallback";
  let width = 0;
  let match;
  let tied = false;
  for (const row of profiles) {
    const expanded = row.names.filter((name) => model.includes(name)).map((name) => name.length);
    for (const name of row.shortNames ?? []) {
      if (model.split(/[^a-z0-9]+/).includes(name)) expanded.push(name.length);
    }
    const score = Math.max(0, ...expanded);
    if (score > width) {
      width = score;
      match = row.profile;
      tied = false;
    } else if (score !== 0 && score === width && row.profile !== match) tied = true;
  }
  return !tied && match !== void 0 && width / model.length >= MATCH_FLOOR ? match : "fallback";
}
var built = /* @__PURE__ */ new Map();
async function load(profile) {
  const key = profile === "fallback" ? "o200k" : profile;
  const existing = built.get(key);
  if (existing) return existing;
  const pending = (async () => {
    if (key === "deepseek-v4") {
      const { Tokenizer } = await import("@huggingface/tokenizers");
      const definition = JSON.parse(gunzipSync(await readFile(new URL("./tokenizers/deepseek-v4-text.json.gz", import.meta.url))).toString());
      const tokenizer2 = new Tokenizer(definition, {});
      return (text) => tokenizer2.encode(text, { add_special_tokens: false }).ids.length;
    }
    const [{ Tiktoken }, { default: data }] = await Promise.all([
      import("js-tiktoken/lite"),
      key === "cl100k" ? import("js-tiktoken/ranks/cl100k_base") : import("js-tiktoken/ranks/o200k_base")
    ]);
    const tokenizer = new Tiktoken(data);
    return (text) => tokenizer.encode(text, [], []).length;
  })();
  built.set(key, pending);
  return pending;
}
async function countOutputTokens(model, blocks) {
  let profile = tokenizerProfile(model);
  let encode;
  try {
    encode = await load(profile);
  } catch {
    profile = "fallback";
    encode = await load(profile);
  }
  const counts = { reasoning: 0, text: 0, tools: [] };
  for (const { kind, text, call, name } of blocks) {
    if (kind === "tool" && typeof call === "string" && (name || text)) {
      counts.tools.push({ call, count: (name ? encode(name) : 0) + (text ? encode(text) : 0) });
    } else if (text && (kind === "reasoning" || kind === "text")) counts[kind] += encode(text);
  }
  return { counts, profile };
}
if (parentPort) {
  const port = parentPort;
  port.on("message", async (request) => {
    if (!isTokenWorkerRequest(request)) return;
    const { id, model, blocks } = request;
    try {
      port.postMessage({ id, ...await countOutputTokens(model, blocks) });
    } catch {
      port.postMessage({ id });
    }
  });
}
export {
  countOutputTokens,
  tokenizerProfile
};
