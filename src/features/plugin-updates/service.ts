/** Narrow the public DSH Remote replies used by the update tab. */
export type Registry = string | null
export type LocalizedTitle = string | Readonly<Record<string, string>>
export interface Bundle {
  name: string; title?: LocalizedTitle; icon?: string; version?: string; source?: string; installed: boolean; enabled: boolean
  official: boolean; update?: 'registry' | 'git'
}
interface Version {
  version: string; bundle: boolean; deprecated: boolean; incompatible: boolean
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
interface Fn { (...args: unknown[]): Promise<unknown> }
type Mode = 'remote' | 'host'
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
function object(value: unknown): Record<string, unknown> {
  const result = record(value)
  if (!result) throw Error('invalid-response')
  return result
}
function string(value: unknown): string {
  if (typeof value !== 'string' || !value) throw Error('invalid-response')
  return value
}
function optionalString(value: unknown): string | undefined { return value === undefined ? undefined : string(value) }
function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw Error('invalid-response')
  return value
}
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw Error('invalid-response')
  return value
}
function list<T>(value: unknown, decode: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw Error('invalid-response')
  return value.map(decode)
}
function fn(target: unknown, name: string, mode: Mode): Fn {
  const method = object(target)[name]
  if (typeof method !== 'function') throw Error('unavailable')
  return async (...args) => {
    const raw = await Reflect.apply(method,target,args)
    if (mode === 'host') return raw
    const answer = object(raw)
    if (answer.ok !== true) throw Error('remote-refused')
    return answer.value
  }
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
function bundle(raw: unknown): Bundle {
  const item = object(raw)
  const meta=record(item.meta)
  return { name: string(item.name), title:title(meta?.title),icon:localIcon(meta?.icon),
    version:optionalString(item.version), source:optionalString(item.source),
    installed: boolean(item.installed), enabled: boolean(item.enabled), official: boolean(item.official),
    update: item.update === 'git' || item.update === 'registry' ? item.update : undefined }
}
function listing(raw: unknown): Versions {
  const item = object(raw)
  if (item.status !== 'listed') throw Error('registry-refused')
  return { installed: string(item.installed), registry: item.registry === null ? null : string(item.registry),
    omitted: count(item.omitted), versions: list(item.versions, raw => {
      const version = object(raw)
      return { version: string(version.version), bundle: boolean(version.bundle),
        deprecated: version.deprecated !== undefined, incompatible: version.incompatible !== undefined }
    }) }
}
function change(raw: unknown): Change {
  const item = object(raw)
  const {application} = item
  if (application !== 'applied' && application !== 'restart-required' && application !== 'overridden' &&
      application !== 'failed' && application !== 'cancelled') throw Error('invalid-response')
  const code = record(item.error)?.code
  const failure = code === 'incompatible-version' || code === 'unsupported-platform' ? 'compatibility'
    : code === 'invalid-spec' || code === 'unexpected-package' || code === 'not-bundle' ? 'source'
    : code === 'bundle-in-use' || code === 'stop-profile' ? 'in-use'
    : code ? 'operation' : undefined
  return { application, failure, changed: boolean(item.changed),
    pendingBuilds: Array.isArray(item.pendingBuilds) && item.pendingBuilds.length > 0 }
}
function update(raw: unknown): Update {
  const item = object(raw)
  if (typeof item.from !== 'string' || (item.step !== 'check' && item.step !== 'remove' && item.step !== 'install'))
    throw Error('invalid-response')
  return { from: item.from, to: string(item.to), step: item.step, result: change(item.result),
    restore: item.restore === undefined ? undefined : change(item.restore) }
}
export function bindManager(raw: unknown, mode: Mode = 'remote'): Manager {
  const bundles = fn(raw, 'listBundles',mode), versions = fn(raw, 'listVersions',mode), apply = fn(raw, 'updateBundle',mode)
  let useOptions: boolean | undefined
  return {
    bundles: async () => {
      if (useOptions !== undefined) return list(await bundles(...(useOptions ? [{}] : [])), bundle)
      // RC.5 has a zero-argument RPC. RC.4's strict boundary expects the
      // empty options record from its own UI. Only this idempotent read probes.
      try {
        const result = list(await bundles(), bundle)
        useOptions = false
        return result
      } catch {
        const result = list(await bundles({}), bundle)
        useOptions = true
        return result
      }
    },
    versions: async name => listing(await versions(name, {})),
    update: async (item, requestId) => update(await apply(item.name, item.to, {
      requestId, ...(item.kind === 'git' ? {spec: item.spec} : {registry: item.registry}),
    })),
  }
}
export function bindMarket(raw: unknown, mode: Mode = 'remote'): Market {
  const indexes = fn(raw, 'listIndexes',mode), search = fn(raw, 'search',mode)
  return {
    indexes: async () => list(await indexes(), raw => ({url: string(object(raw).url)})),
    page: async (url, {force, offset, fetchedAt}) => {
      const answer = object(await search(url, { sort: {kind: 'index'}, limit: 100, offset,
        ...(force ? {refresh: true} : {}), ...(fetchedAt !== undefined ? {fetchedAt} : {}) }))
      return { fetchedAt: count(answer.fetchedAt),
        nextOffset: answer.nextOffset === null ? null : count(answer.nextOffset),
        entries: list(answer.entries, raw => {
          const item = object(raw)
          return { name: string(item.name), installed: optionalString(object(item.installation).installedVersion),
            versions: list(item.versions, raw => {
              const version = object(raw)
              return { version: string(version.version), spec: string(object(version.install).spec),
                update: boolean(version.update), compatible: boolean(object(version.compatibility).compatible) }
            }) }
        }) }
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
