/** Narrow the DSH Host results used by the update dialog. */
export type Registry = string | null
export type LocalizedTitle = string | Readonly<Record<string, string>>
export interface Bundle {
  name: string; title?: LocalizedTitle; icon?: string; version?: string; source?: string; installed: boolean; enabled: boolean
  official: boolean; update?: 'registry' | 'git'
}
interface Version {
  version: string; bundle: boolean; deprecated?: string; incompatible?: unknown
}
interface Versions { installed: string; registry: Registry; versions: Version[]; omitted: number }
export interface Index { url: string }
interface MarketVersion { version: string; spec: string; compatible: boolean; update: boolean }
interface Page {
  fetchedAt: number; nextOffset: number | null
  entries: Array<{name: string; installed?: string; versions: MarketVersion[]}>
}
export type Step = 'checking' | 'removing' | 'installing' | 'restoring'
type Application = 'applied' | 'restart-required' | 'overridden' | 'failed' | 'cancelled'
export type Failure = 'compatibility' | 'source' | 'in-use' | 'operation'
interface Change { failure?: Failure; application: Application; changed: boolean; pendingBuilds: boolean }
interface Update {
  from: string; to: string; step: 'check' | 'remove' | 'install'; result: Change; restore?: Change
}
export interface Candidate {
  key?: string
  name: string; title?: LocalizedTitle; from: string; to: string; source?: string; enabled: boolean
  kind: 'registry' | 'git'; registry?: Registry; spec?: string; index?: string
}
interface HostOptions { force: boolean; offset: number; fetchedAt?: number }
export interface Manager {
  bundles(): Promise<Bundle[]>
  versions(name: string): Promise<Versions>
  update(candidate: Candidate, requestId: string): Promise<Update>
}
export interface Market {
  indexes(): Promise<Index[]>
  page(url: string, options: HostOptions): Promise<Page>
}
export function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}
function title(value: unknown): LocalizedTitle | undefined {
  if (typeof value === 'string') return value.trim() || undefined
  const translations = Object.entries(record(value) ?? {}).flatMap(([locale,text]) =>
    typeof text === 'string' && text.trim() ? [[locale.toLowerCase(),text] as const] : [])
  return translations.length ? Object.fromEntries(translations) : undefined
}
// Use small, local artwork from installed metadata only. Opening updates must
// not contact an image server or add large assets to status polling.
export function localIcon(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= 32768 &&
    /^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/i.test(value) ? value : undefined
}
// These are in-process DSH services. Only translate fields the dialog uses.
interface HostChange {
  application: Application; changed: boolean; pendingBuilds?: unknown[]; error?: {code: string}
}
interface HostBundle extends Bundle { meta?: {title?: unknown; icon?: unknown} }
export interface PluginManager {
  listBundles(): Promise<HostBundle[]>
  listVersions(name: string, options: object): Promise<(Versions & {status:'listed'}) | {status:'refused'}>
  updateBundle(name: string, version: string, options: object): Promise<{
    from: string; to: string; step: Update['step']; result: HostChange; restore?: HostChange
  }>
}
export interface PluginMarket {
  listIndexes(): Promise<Index[]>
  search(url: string, options: object): Promise<{
    fetchedAt: number; nextOffset: number | null
    entries: Array<{name: string; installation: {installedVersion?: string}; versions: Array<{
      version: string; install: {spec: string}; update: boolean; compatibility: {compatible: boolean}
    }>}>
  }>
}

function change({application,changed,error,pendingBuilds}: HostChange): Change {
  const code = error?.code
  const failure = code === 'incompatible-version' || code === 'unsupported-platform' ? 'compatibility'
    : code === 'invalid-spec' || code === 'unexpected-package' || code === 'not-bundle' ? 'source'
    : code === 'bundle-in-use' || code === 'stop-profile' ? 'in-use'
    : code ? 'operation' : undefined
  return {application,changed,failure,pendingBuilds:!!pendingBuilds?.length}
}
export function bindManager(manager: PluginManager): Manager {
  return {
    bundles: async () => (await manager.listBundles()).map(({meta,...bundle}) =>
      ({...bundle,title:title(meta?.title),icon:localIcon(meta?.icon)})),
    async versions(name) {
      const listing = await manager.listVersions(name,{})
      if (listing.status !== 'listed') throw Error('registry-refused')
      return listing
    },
    async update(item,requestId) {
      const {from,to,step,result,restore} = await manager.updateBundle(item.name,item.to,{
        requestId, ...(item.kind === 'git' ? {spec:item.spec} : {registry:item.registry}),
      })
      return {from,to,step,result:change(result),restore:restore && change(restore)}
    },
  }
}
export function bindMarket(market: PluginMarket): Market {
  return {
    indexes: () => market.listIndexes(),
    async page(url,{force,offset,fetchedAt}) {
      const answer = await market.search(url,{sort:{kind:'index'},limit:100,offset,
        ...(force ? {refresh:true} : {}), ...(fetchedAt !== undefined ? {fetchedAt} : {})})
      const entries = answer.entries.map(({name,installation,versions}) => ({
        name, installed:installation.installedVersion,
        versions:versions.map(({version,install,update,compatibility}) =>
          ({version,spec:install.spec,update,compatible:compatibility.compatible})),
      }))
      return {fetchedAt:answer.fetchedAt,nextOffset:answer.nextOffset,entries}
    },
  }
}
export function readStep(raw: unknown): {requestId: string; step: Step} | undefined {
  const value = record(raw)
  const step = value?.step
  if (typeof value?.requestId === 'string' &&
      (step === 'checking' || step === 'removing' || step === 'installing' || step === 'restoring'))
    return {requestId: value.requestId, step}
}
