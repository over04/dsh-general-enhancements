/** Refresh a configured Discover index without replacing DSH's search, parser, or source. */
import {AsyncLocalStorage} from 'node:async_hooks'
import {randomUUID} from 'node:crypto'
import {record} from './service.js'

const freshKey = '__dsh_index_refresh'
type ReadDocument = (this: unknown, url: string, refresh: boolean, fetchedAt?: number) => Promise<unknown>
type Fetch = typeof globalThis.fetch

function httpAddress(source: unknown): URL | undefined {
  if (typeof source !== 'string') return
  try {
    const url = new URL(source)
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password && !url.hash) return url
  } catch { /* Let the native service reject malformed or unsupported URLs. */ }
}
export function upstreamRefreshURL(source: URL, nonce: string): string {
  // Raw GitHub ignores this query for content, but caches each address
  // separately. Never rewrite an existing query (which may be signed) or a
  // third-party URL. Native DSH still uses source for its cache and parsing.
  if (source.origin !== 'https://raw.githubusercontent.com' || source.search ||
      source.pathname.split('/').slice(1).filter(Boolean).length < 4) return source.href
  const target = new URL(source)
  target.searchParams.set(freshKey,nonce)
  return target.href
}
function githubBranch(source: URL): {endpoint:URL; ref:string; pinned(sha:string):string} | undefined {
  if (source.origin !== 'https://raw.githubusercontent.com' || source.search) return
  const [owner,repo,...tail] = source.pathname.slice(1).split('/')
  if (!owner || !repo || !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(owner) || !/^[a-z0-9_.-]{1,100}$/i.test(repo)) return
  // Accept explicit single-segment branches or the ordinary default-branch
  // shorthand. Never guess where a multi-segment branch ends and a path begins.
  const explicit = tail[0] === 'refs' && tail[1] === 'heads'
  const branch = explicit ? tail[2] : tail[0]
  const path = tail.slice(explicit ? 3 : 1)
  if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(branch) ||
      (!explicit && branch !== 'main' && branch !== 'master') || path.length === 0 || path.some(part => !part)) return
  return {
    endpoint:new URL('https://api.github.com/repos/'+owner+'/'+repo+'/git/ref/heads/'+encodeURIComponent(branch)),
    ref:'refs/heads/'+branch,
    pinned:sha => 'https://raw.githubusercontent.com/'+owner+'/'+repo+'/'+sha+'/'+path.join('/'),
  }
}
async function smallJSON(response: Response): Promise<unknown> {
  if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') ||
      Number(response.headers.get('content-length') ?? 0) > 16_384) {
    await response.body?.cancel()
    return undefined
  }
  if (!response.body) return
  const reader = response.body.getReader(), text = new TextDecoder()
  let bytes = 0, body = ''
  try {
    while (true) {
      const next = await reader.read()
      if (next.done) return JSON.parse(body + text.decode())
      bytes += next.value.byteLength
      if (bytes > 16_384) { await reader.cancel(); return }
      body += text.decode(next.value,{stream:true})
    }
  } finally { reader.releaseLock() }
}
async function freshIndexURL(source: URL, fetcher: Fetch, lifetime: AbortSignal): Promise<string> {
  const branch = githubBranch(source)
  if (branch) {
    try {
      const signal = AbortSignal.any([lifetime,AbortSignal.timeout(2500)])
      const response = await fetcher(branch.endpoint,{signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{accept:'application/json','cache-control':'no-cache',pragma:'no-cache'}})
      const answer = record(await smallJSON(response))
      const object = record(answer?.object)
      if (answer?.ref === branch.ref && object?.type === 'commit' &&
          typeof object.sha === 'string' && /^[0-9a-f]{40}$/.test(object.sha)) return branch.pinned(object.sha)
    } catch { /* A transient/rate-limited API must not break native refresh. */ }
  }
  return upstreamRefreshURL(source,randomUUID())
}
function revalidateDuring<T>(url: URL, read: () => T): T {
  const prior = globalThis.fetch
  if (typeof prior !== 'function') return read()
  const fresh: Fetch = (input,init) => {
    // Only the exact credential-free configured index request of the native
    // reader. Preserve the original host, method, signal and redirect rule.
    if (input !== url.href || init?.redirect !== 'error' || !init.signal ||
        (init.method !== undefined && init.method !== 'GET')) return prior(input,init)
    const headers = new Headers(init.headers)
    if (headers.get('accept') !== 'application/json') return prior(input,init)
    headers.set('cache-control','no-cache')
    headers.set('pragma','no-cache')
    return freshIndexURL(url,prior,init.signal).then(address => prior(address,{...init,headers}))
  }
  // Legacy 0.2 has no separate HTTP reader. Its fetch starts in the same synchronous
  // call stack as document(). Restore before any promise settles, including
  // on errors. Do not install a persistent global fetch wrapper.
  try { globalThis.fetch = fresh } catch { return read() }
  try { return read() } finally { if (globalThis.fetch === fresh) globalThis.fetch = prior }
}

// RC.4 separates transport from native parsing and size checks. Scope the
// override to this service and the async call chain of a forced HTTP read.
type Failure = (message:string, cause?:unknown)=>Error
function installReader(market:Record<string,unknown>, force:AsyncLocalStorage<string>): (()=>void)|undefined {
  const original=market.fetchIndexBody, consume=market.readBody
  if (typeof original!=='function'||typeof consume!=='function') return
  const old=Object.getOwnPropertyDescriptor(market,'fetchIndexBody')
  const body=async function(this:unknown,url:string,signal:AbortSignal,failed:Failure) {
    if (force.getStore()!==url) return Reflect.apply(original,this,[url,signal,failed])
    let response: Response
    try {
      const address=await freshIndexURL(new URL(url),fetch,signal)
      response=await fetch(address,{signal,redirect:'error',headers:{accept:'application/json',
        'cache-control':'no-cache',pragma:'no-cache'}})
    } catch (err) { throw failed('Index request failed',err) }
    if (!response.ok) {
      await response.body?.cancel()
      throw failed('HTTP '+response.status)
    }
    return Reflect.apply(consume,this,[response,failed])
  }
  try { Object.defineProperty(market,'fetchIndexBody',{configurable:true,writable:true,value:body}) }
  catch { return }
  return () => {
    if (Object.getOwnPropertyDescriptor(market,'fetchIndexBody')?.value!==body) return
    if (old) Object.defineProperty(market,'fetchIndexBody',old)
    else Reflect.deleteProperty(market,'fetchIndexBody')
  }
}

const batchRead=new AsyncLocalStorage<boolean>()
export function readingPlan<T>(read:()=>T):T { return batchRead.run(true,read) }

export function enableDiscoverRevalidation(service: unknown,onRefresh?:()=>void): () => void {
  const market = record(service)
  const original = market?.document as ReadDocument | undefined
  if (!market || typeof original !== 'function' || typeof market.search !== 'function' ||
      typeof market.fetchIndex !== 'function' || !(market.pending instanceof Map)) return () => {}
  const force = new AsyncLocalStorage<string>()
  const restoreReader = installReader(market,force)
  const old = Object.getOwnPropertyDescriptor(market,'document')
  const pending = market.pending as Map<string,Promise<unknown>>
  let active = true
  const read: ReadDocument = async function(url,refresh,fetchedAt) {
    const address = active && refresh === true ? httpAddress(url) : undefined
    const native=()=>original.call(this,url,refresh,fetchedAt)
    if (!active || refresh!==true) return native()
    const external=!batchRead.getStore()
    if (!address || address.href!==url) {
      const result=await native()
      if (active && external) onRefresh?.()
      return result
    }
    // A separate normal read may already be in flight for the same URL.
    // Do not count its potentially cached response as a forced refresh.
    const inFlight = pending.get(url)
    if (inFlight) await inFlight.catch(() => {})
    if (!active) return native()
    const result=await (restoreReader ? force.run(url,native) : revalidateDuring(address,native))
    if (active && external) onRefresh?.()
    return result
  }
  try {
    Object.defineProperty(market,'document',{configurable:true,writable:true,value:read})
  } catch { restoreReader?.(); return () => {} }
  return () => {
    active = false
    restoreReader?.()
    force.disable()
    if (Object.getOwnPropertyDescriptor(market,'document')?.value !== read) return
    if (old) Object.defineProperty(market,'document',old)
    else Reflect.deleteProperty(market,'document')
  }
}
