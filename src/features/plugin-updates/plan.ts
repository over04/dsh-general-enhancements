/** Build a confirmation snapshot from installed bundles and fresh official listings. */
import type {Bundle, Candidate, Manager, Market} from './service.js'
export const SELF = 'dsh-general-enhancements'

export type Skip = 'self' | 'unsupported' | 'current' | 'ineligible' | 'unread' | 'conflict'
export interface Row { name: string; version?: string; reason?: Skip; candidate?: Candidate }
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
async function loadIndex(market: Market, url: string, names: Set<string>) {
  const initial = await market.page(url, {force: true, offset: 0})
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
export async function makePlan(manager: Manager, market: Market | undefined): Promise<Plan> {
  const bundles = (await manager.bundles()).filter(bundle => bundle.installed)
  if (new Set(bundles.map(item => item.name)).size !== bundles.length) throw Error('duplicate-bundle')
  const names = new Set(bundles.filter(bundle => bundle.update === 'git' && bundle.name !== SELF).map(item => item.name))
  let marketState: Plan['market'] = market ? 'ready' : 'off'
  const indexRead = market && market.indexes().then(list => bounded([...new Set(list.map(index => index.url))], 3, async url => {
    try { return {url, ...await loadIndex(market, url, names)} }
    catch { return {url} }
  })).catch(() => { marketState = 'failed'; return [] })
  const baseRow = (bundle: Bundle): Row => ({name: bundle.name, version: bundle.version})
  const show = (bundle: Bundle, reason: Skip): Row => ({...baseRow(bundle), reason})
  const baseCandidate = (bundle: Bundle, from: string, to: string) => ({
    name: bundle.name, title:bundle.title, from, to, enabled: bundle.enabled, source: bundle.source,
  })
  const rows = await bounded(bundles, 3, async (bundle): Promise<Row> => {
    const from = bundle.version
    if (bundle.name === SELF) return show(bundle, 'self')
    if (bundle.official || !bundle.update || !from || !parse(from)) return show(bundle, 'unsupported')
    if (bundle.update === 'registry') {
      try {
        const listing = await manager.versions(bundle.name)
        if (listing.installed !== from) return show(bundle, 'unread')
        const target = listing.versions.find(version => version.bundle && !version.deprecated &&
          !version.incompatible && onChannel(from, version.version))
        if (!target) return show(bundle, listing.omitted ? 'unread' : listing.versions.length ? 'ineligible' : 'current')
        return {...baseRow(bundle), candidate: {...baseCandidate(bundle, from, target.version),
          kind: 'registry', registry: listing.registry}}
      } catch { return show(bundle, 'unread') }
    }
    const indexes = await indexRead
    if (!indexes?.length || indexes.some(result => !('entries' in result) || !result.entries)) return show(bundle, 'unread')
    const candidates: Candidate[] = []
    let ineligible = false
    for (const result of indexes) {
      const entry = 'entries' in result ? result.entries.get(bundle.name) : undefined
      if (!entry || !entry.versions.length) continue
      if (entry.installed !== from) return show(bundle, 'unread')
      for (const version of entry.versions) {
        if (!version.update) continue
        if (!version.compatible || !onChannel(from, version.version)) { ineligible = true; continue }
        candidates.push({...baseCandidate(bundle, from, version.version),
          kind: 'git', spec: version.spec, index: result.url})
      }
    }
    if (!candidates.length) return show(bundle, ineligible ? 'ineligible' : 'current')
    candidates.sort((a, b) => compare(parse(b.to), parse(a.to)))
    const top = candidates[0]
    if (candidates.some(other => compare(parse(top.to), parse(other.to)) === 0 && other.spec !== top.spec))
      return show(bundle, 'conflict')
    return {...baseRow(bundle), candidate: top}
  })
  const sources: Source[] = (await indexRead ?? []).map(item =>
    !('at' in item) ? {url: item.url, failed: true} : {url: item.url, at: item.at})
  return {rows, sources, market: marketState, at: Date.now()}
}
