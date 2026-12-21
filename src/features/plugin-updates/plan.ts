/** Build a confirmation snapshot from installed bundles and fresh official listings. */
import {createHash} from 'node:crypto'
import type {Bundle, Candidate, LocalizedTitle, Manager, Market} from './service.js'
export const SELF = 'dsh-general-enhancements'

export type Skip = 'self' | 'unsupported' | 'current' | 'ineligible' | 'unread' | 'conflict'
export interface Row { name: string; title?: LocalizedTitle; icon?: string; version?: string; reason?: Skip; candidate?: Candidate; previous?: string }
export interface Source { url: string; at?: number; failed?: true }
export interface Plan { rows: Row[]; sources: Source[]; market: 'off' | 'ready' | 'failed'; at: number }

function parse(version: string) {
  if (version.length > 256) return null
  const match = /^([0-9]+)\.([0-9]+)\.([0-9]+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(version)
  return match && { core: match.slice(1, 4).map(n => BigInt(n)), pre: match[4]?.split('.') }
}
function channel(pre: string[] | undefined): string | undefined { return pre?.[0] }
function compare(a: ReturnType<typeof parse>, b: ReturnType<typeof parse>): number {
  if (!a || !b) return 0
  for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i] > b.core[i] ? 1 : -1
  if (!a.pre || !b.pre) return !a.pre && !b.pre ? 0 : !a.pre ? 1 : -1
  for (let i = 0; i < Math.min(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i]
    if (x === y) continue
    const xn = /^[0-9]+$/.test(x), yn = /^[0-9]+$/.test(y)
    if (xn && yn) return BigInt(x) === BigInt(y) ? 0 : BigInt(x) > BigInt(y) ? 1 : -1
    return xn ? -1 : yn || x > y ? 1 : -1
  }
  return Math.sign(a.pre.length - b.pre.length)
}
function onChannel(from: string, target: string): boolean {
  const a = parse(from), b = parse(target)
  return !!a && !!b && compare(b, a) > 0 && channel(a.pre) === channel(b.pre)
}
export function sameBundle(bundle: Bundle | undefined, item: Candidate): boolean {
  return !!bundle?.installed && bundle.version === item.from && bundle.source === item.source &&
    bundle.update === item.kind && bundle.enabled === item.enabled
}
async function bounded<A, B>(items: ReadonlyArray<A>, limit: number, work: (item: A) => Promise<B>): Promise<B[]> {
  const result: B[] = []
  let next = 0
  await Promise.all(Array.from({length: Math.min(items.length, limit)}, async () => {
    while (next < items.length) {
      const i = next++
      result[i] = await work(items[i])
    }
  }))
  return result
}
async function loadIndex(market: Market, url: string, names: Set<string>, force: boolean) {
  const initial = await market.page(url, {force, offset: 0})
  const entries = new Map<string, Awaited<ReturnType<Market['page']>>['entries'][number]>()
  let page = initial
  let offset = 0
  // Follow the public snapshot contract and fail closed if the document is
  // replaced during paging. Bound browser work for a very large remote index.
  for (let i = 0; i < 100; i++) {
    if (page.fetchedAt !== initial.fetchedAt) throw Error('index-changed')
    for (const entry of page.entries) {
      if (names.has(entry.name)) {
        if (entries.has(entry.name)) throw Error('duplicate-plugin')
        entries.set(entry.name, entry)
      }
    }
    const next = page.nextOffset
    if (next === null || entries.size === names.size) return {at: initial.fetchedAt, entries}
    if (next <= offset) throw Error('invalid-pagination')
    offset = next
    page = await market.page(url, {force: false, offset, fetchedAt: initial.fetchedAt})
  }
  throw Error('index-too-large')
}
export type Mode = 'cached' | 'force' | 'failed'
type Read<T> = {value?: T; failed: boolean}
interface Entry<T> {
  last?: Read<T>
  at: number
  active?: Promise<Read<T>>
  forcing?: boolean
}

// Entries belong to one Host profile. Never share tickets, selections, or
// install callbacks between windows. Discarded reads only update their own slot.
class Sources<T> {
  private entries = new Map<string,Entry<T>>()
  clear() { this.entries.clear() }
  async read(key: string, mode: Mode, load: (force: boolean) => Promise<T>): Promise<Read<T>> {
    let slot = this.entries.get(key)
    if (!slot) {
      if (this.entries.size >= 2048) this.entries.delete(this.entries.keys().next().value!)
      this.entries.set(key,slot={at:0})
    }
    if (slot.active) {
      if (mode !== 'force' || slot.forcing) return slot.active
      await slot.active
      return this.read(key,mode,load)
    }
    const force = mode === 'force' || mode === 'failed' && !!slot.last?.failed
    if (!force && slot.last && Date.now()-slot.at < 10*60_000) return slot.last
    slot.forcing = force
    const current = slot
    const task = async (): Promise<Read<T>> => {
      try { return {value: await load(force),failed:false} }
      catch { return {value:current.last?.value,failed:true} }
    }
    slot.active = task().then(result => {
      current.last = result
      current.at = Date.now()
      current.active = undefined
      return result
    })
    return slot.active
  }
}

export class PlanCache {
  readonly npm = new Sources<Awaited<ReturnType<Manager['versions']>>>()
  readonly git = new Sources<Awaited<ReturnType<typeof loadIndex>>>()
  clear() { this.npm.clear(); this.git.clear() }
}

function identity(parts: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex')
}
function candidate(item: Candidate): Candidate {
  // The browser needs a stable identity across receipts, never a raw source or spec.
  return {...item, key:identity([item.name,item.kind,item.source,item.from,item.to,item.enabled,item.registry,item.index,item.spec])}
}

export async function makePlan(manager: Manager, market: Market | undefined, cache = new PlanCache(),
  mode: Mode = 'force', progress?: (completed: number,total: number) => void): Promise<Plan> {
  const bundles = (await manager.bundles()).filter(bundle => bundle.installed)
  if (new Set(bundles.map(item => item.name)).size !== bundles.length) throw Error('duplicate-bundle')
  const rows: Row[] = bundles.map(({name,title,icon,version}) => ({name,title,icon,version}))
  const git: Bundle[] = [], npm: Bundle[] = []
  const byName = new Map(rows.map(row => [row.name,row]))
  for (const [i,b] of bundles.entries()) {
    if (b.name === SELF) rows[i].reason = 'self'
    else if (b.official || !b.update || !b.version || !parse(b.version)) rows[i].reason = 'unsupported'
    else (b.update === 'git' ? git : npm).push(b)
  }
  const base = (b: Bundle, to: string) => ({
    name:b.name,title:b.title,from:b.version!,to,enabled:b.enabled,source:b.source,
  })
  const fingerprint = (b: Bundle) => [b.name,b.version,b.source,b.enabled]
  const names = new Set(git.map(b => b.name))
  let marketState: Plan['market'] = market ? 'ready' : 'off'
  const urls = market && names.size ? await market.indexes().then(list => [...new Set(list.map(i=>i.url))])
    .catch(() => {marketState='failed';return [] as string[]}) : []
  const total = urls.length + npm.length
  let completed = 0
  const advance = () => progress?.(++completed,total)
  progress?.(0,total)
  const inventory = identity(git.map(fingerprint))
  const indexRead = bounded(urls,3,async url => {
    const result = await cache.git.read(identity([url,inventory]),mode,force => loadIndex(market!,url,names,force))
    advance()
    return {url,...result}
  })
  const registryRead = bounded(npm,3,async b => {
    const row = byName.get(b.name)!
    const result = await cache.npm.read(identity(fingerprint(b)),mode,async () => {
      const listing = await manager.versions(b.name)
      if (listing.installed !== b.version) throw Error('changed')
      return listing
    })
    const listing = result.value
    const target = listing?.versions.find(v => v.bundle && !v.deprecated && !v.incompatible && onChannel(b.version!,v.version))
    if (!listing || result.failed) { row.reason='unread'; row.previous=target?.version }
    else if (!target) row.reason = listing.omitted ? 'unread' : listing.versions.length ? 'ineligible' : 'current'
    else row.candidate = candidate({...base(b,target.version),kind:'registry',registry:listing.registry})
    advance()
  })
  const [indexes] = await Promise.all([indexRead,registryRead])
  for (const b of git) {
    const row = byName.get(b.name)!
    const options: Candidate[] = []
    const unverified: {version:string;spec:string}[]=[]
    let ineligible = false, mismatch = false
    for (const {url,value,failed} of indexes) {
      const entry = value?.entries.get(b.name)
      if (!entry?.versions.length) continue
      if (entry.installed !== b.version) { mismatch = true; continue }
      for (const version of entry.versions) {
        if (!version.update) continue
        if (!version.compatible || !onChannel(b.version!,version.version)) { ineligible=true; continue }
        if (failed) {
          unverified.push(version)
          if (!row.previous || compare(parse(version.version),parse(row.previous))>0) row.previous=version.version
          continue
        }
        options.push({...base(b,version.version),kind:'git',spec:version.spec,index:url})
      }
    }
    options.sort((a,b) => compare(parse(b.to),parse(a.to)))
    const top = options[0]
    if (mismatch) row.reason = 'unread'
    else if (!top) row.reason = !indexes.length || indexes.some(r=>r.failed) ? 'unread' : ineligible ? 'ineligible' : 'current'
    else if (options.some(o=>compare(parse(top.to),parse(o.to))===0 && o.spec!==top.spec) ||
      unverified.some(o=>compare(parse(top.to),parse(o.version))===0 && o.spec!==top.spec)) row.reason='conflict'
    else row.candidate = candidate(top)
  }
  const sources: Source[] = indexes.map(({url,value,failed}) =>
    failed ? {url,failed:true} : {url,at:value?.at})
  return {rows,sources,market:marketState,at:Date.now()}
}
