import { parentPort } from 'node:worker_threads'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'

export function tokenizerProfile(raw) {
  const model = String(raw??'').split('/').at(-1).toLowerCase()
  if (model === 'deepseek-flash' || /^deepseek[-_. ]+v4(?:[.\-_ ]|$)/.test(model)) return 'deepseek-v4'
  if (/^(?:gpt-5(?:[.\-_]|$)|gpt-4\.[15](?:[.\-_]|$)|gpt-4o(?:[.\-_]|$)|o[134](?:[.\-_]|$))/.test(model)) return 'o200k'
  if (/^(?:gpt-4(?:[.\-_]|$)|gpt-3\.5-turbo(?:[.\-_]|$))/.test(model)) return 'cl100k'
  return 'fallback'
}

const built = new Map()
async function load(profile) {
  const key = profile==='fallback' ? 'o200k' : profile
  if (!built.has(key)) built.set(key,(async()=>{
    if (key === 'deepseek-v4') {
      const { Tokenizer } = await import('@huggingface/tokenizers')
      const definition = JSON.parse(gunzipSync(await readFile(new URL('./tokenizers/deepseek-v4-text.json.gz',import.meta.url))).toString())
      const tokenizer = new Tokenizer(definition,{})
      return text=>tokenizer.encode(text,{add_special_tokens:false}).ids.length
    }
    const [{ Tiktoken },{ default: data }] = await Promise.all([
      import('js-tiktoken/lite'),
      key === 'cl100k' ? import('js-tiktoken/ranks/cl100k_base') : import('js-tiktoken/ranks/o200k_base'),
    ])
    const tokenizer = new Tiktoken(data)
    return text=>tokenizer.encode(text,[],[]).length
  })())
  return built.get(key)
}

export async function countOutputTokens(model,blocks) {
  let profile = tokenizerProfile(model)
  let encode
  try { encode = await load(profile) }
  catch {
    profile='fallback'
    encode=await load(profile)
  }
  const counts={reasoning:0,text:0}
  // Count complete content blocks. Network chunk boundaries are not token boundaries.
  for (const {kind,text} of blocks) if (text && (kind==='reasoning'||kind==='text')) counts[kind]+=encode(text)
  return {counts,profile}
}

parentPort?.on('message',async ({id,model,blocks}) => {
  try { parentPort.postMessage({id,...await countOutputTokens(model,blocks)}) }
  catch { parentPort.postMessage({id}) }
})
