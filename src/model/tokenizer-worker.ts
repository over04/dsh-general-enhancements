import { parentPort } from 'node:worker_threads'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'

export type TokenizerProfile = 'deepseek-v4' | 'o200k' | 'cl100k' | 'fallback'
type NativeProfile = Exclude<TokenizerProfile, 'fallback'>

interface ProfileRule<Profile extends string> {
  readonly profile: Profile
  readonly names: readonly string[]
  readonly shortNames?: readonly string[]
}

export interface OutputBlock {
  kind: 'reasoning' | 'text' | 'tool'
  text: string
  call?: string | undefined
  name?: string | undefined
}

export interface OutputTokenCounts {
  reasoning: number
  text: number
  tools: { call: string; count: number }[]
}

export interface TokenWorkerRequest {
  id: number
  model: string | undefined
  blocks: OutputBlock[]
}
export type TokenWorkerReply = { id: number } | { id: number; counts: OutputTokenCounts; profile: TokenizerProfile }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isTokenWorkerRequest(value: unknown): value is TokenWorkerRequest {
  return isRecord(value) && typeof value.id === 'number' &&
    (value.model === undefined || typeof value.model === 'string') &&
    Array.isArray(value.blocks) && value.blocks.every((block: unknown) =>
      isRecord(block) && (block.kind === 'reasoning' || block.kind === 'text' || block.kind === 'tool') &&
      typeof block.text === 'string' && (block.call === undefined || typeof block.call === 'string') &&
      (block.name === undefined || typeof block.name === 'string'))
}

const MATCH_FLOOR = 0.30
const PROFILES: readonly ProfileRule<NativeProfile>[] = [
  {profile:'deepseek-v4', names:['deepseek-v4.1','deepseek-v4','deepseek-flash']},
  {profile:'o200k', names:['gpt-4.1','gpt-4.5','gpt-4o','gpt-5','o1-preview','o1-mini','o1-pro','o3-mini','o3-pro','o4-mini'],
    shortNames:['o1','o3','o4']},
  {profile:'cl100k', names:['gpt-4-turbo','gpt-4','gpt-3.5-turbo']},
]

export function tokenizerProfile(raw: unknown): TokenizerProfile
export function tokenizerProfile<Profile extends string>(raw: unknown, profiles: readonly ProfileRule<Profile>[]): Profile | 'fallback'
export function tokenizerProfile(raw: unknown, profiles: readonly ProfileRule<string>[] = PROFILES): string {
  const model = String(raw??'').split('/').at(-1)?.trim().toLowerCase().replace(/[_ ]+/g,'-')
  if (!model) return 'fallback'
  let width = 0
  let match: string | undefined
  let tied = false
  for (const row of profiles) {
    const expanded = row.names.filter(name=>model.includes(name)).map(name=>name.length)
    // Guard very short model IDs against matching inside unrelated words.
    for (const name of row.shortNames??[]) {
      if (model.split(/[^a-z0-9]+/).includes(name)) expanded.push(name.length)
    }
    const score = Math.max(0,...expanded)
    if (score > width) { width=score; match=row.profile; tied=false }
    else if (score!==0 && score===width && row.profile!==match) tied=true
  }
  // The denominator is fixed for every candidate, so comparing matched
  // lengths ranks the exact same candidates without floating-point ties.
  return !tied && match !== undefined && width/model.length >= MATCH_FLOOR ? match : 'fallback'
}

type Encoder = (text: string) => number
const built = new Map<NativeProfile, Promise<Encoder>>()
async function load(profile: TokenizerProfile): Promise<Encoder> {
  const key = profile==='fallback' ? 'o200k' : profile
  const existing = built.get(key)
  if (existing) return existing
  const pending = (async (): Promise<Encoder> => {
    if (key === 'deepseek-v4') {
      const { Tokenizer } = await import('@huggingface/tokenizers')
      const definition: unknown = JSON.parse(gunzipSync(await readFile(new URL('./tokenizers/deepseek-v4-text.json.gz',import.meta.url))).toString())
      const tokenizer = new Tokenizer(definition as ConstructorParameters<typeof Tokenizer>[0],{})
      return text=>tokenizer.encode(text,{add_special_tokens:false}).ids.length
    }
    const [{ Tiktoken },{ default: data }] = await Promise.all([
      import('js-tiktoken/lite'),
      key === 'cl100k' ? import('js-tiktoken/ranks/cl100k_base') : import('js-tiktoken/ranks/o200k_base'),
    ])
    const tokenizer = new Tiktoken(data)
    return text=>tokenizer.encode(text,[],[]).length
  })()
  built.set(key, pending)
  return pending
}

export async function countOutputTokens(model: unknown,blocks: readonly OutputBlock[]) {
  let profile = tokenizerProfile(model)
  let encode
  try { encode = await load(profile) }
  catch {
    profile='fallback'
    encode=await load(profile)
  }
  const counts: OutputTokenCounts = {reasoning:0,text:0,tools:[]}
  // Count whole fields, so wire chunk boundaries never become token boundaries.
  for (const {kind,text,call,name} of blocks) {
    if (kind==='tool' && typeof call==='string' && (name || text)) {
      counts.tools.push({call,count:(name ? encode(name) : 0)+(text ? encode(text) : 0)})
    } else if (text && (kind==='reasoning'||kind==='text')) counts[kind]+=encode(text)
  }
  return {counts,profile}
}

if (parentPort) {
  const port = parentPort
  port.on('message', async (request: unknown) => {
    if (!isTokenWorkerRequest(request)) return
    const { id, model, blocks } = request
    try { port.postMessage({ id, ...await countOutputTokens(model, blocks) } satisfies TokenWorkerReply) }
    catch { port.postMessage({ id } satisfies TokenWorkerReply) }
  })
}
