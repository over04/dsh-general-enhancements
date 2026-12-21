/** Browser-facing bulk-update receipts. They contain no install specs or secrets. */
import {record, type Candidate, type LocalizedTitle} from './service.js'
import type {State, Status} from './queue.js'

export const bulkProtocol = 2
export const bulkPath = '/api/dsh-general-enhancements/plugin-updates'
export const tabHeader = 'x-dsh-general-bulk-tab'
export const tabKey = 'dsh-general-enhancements.bulk-tab'
export const draftKey = 'dsh-general-enhancements.bulk-draft'
export const dialogKey = 'dsh-general-enhancements.bulk-dialog'
export const phases = ['idle','refreshing','ready','running','done','error'] as const
const messages = ['refresh','busy','stopped','changed','attention'] as const
export const badRequests = ['tab','body','action','selection'] as const
export type BadRequest = typeof badRequests[number]
const statuses = ['queued','starting','checking','removing','installing','restoring','applied','restart','stale',
  'failed','restored','restore-failed','approval','cancelled','unknown','not-run'] as const satisfies readonly Status[]

export interface Item {
  name: string; title?: LocalizedTitle; from: string; to: string; kind: 'registry' | 'git'; authority?: string
}
export interface Task {item: Item; status: Status; oldVersionRestored?: boolean}
export interface View {
  phase: State['phase']; protocol?: typeof bulkProtocol; ticket?: string; items: Item[]; jobs: Task[]; stale: boolean; stop: boolean
  unread: boolean; message?: State['message']
}
export type Action = {action:'preview'} | {action:'stop'; ticket:string}
  | {action:'start'; ticket:string; selected:number[]}
const maxSelection = 2048
export const maxActionBytes = 16_384
export function validSelection(value: unknown): value is number[] {
  return Array.isArray(value) && value.length <= maxSelection &&
    value.every((index,i) => Number.isSafeInteger(index) && index >= 0 && index < maxSelection &&
      (i === 0 || value[i-1] < index))
}
export const cleanView = (): View => ({phase:'idle',protocol:bulkProtocol,items:[],jobs:[],stale:false,stop:false,unread:false})
export function validTab(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
}
export function validTicket(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
}
export function decodeAction(raw: unknown): Action | undefined {
  const value = record(raw)
  if (!value) return
  const length = Object.keys(value).length
  if (value.action === 'preview' && length === 1) return {action:'preview'}
  if (!validTicket(value.ticket)) return
  if (value.action === 'stop' && length === 2) return {action:'stop',ticket:value.ticket}
  if (value.action === 'start' && length === 3 && validSelection(value.selected) && value.selected.length)
    return {action:'start',ticket:value.ticket,selected:value.selected}
}
function itemOf(item: Candidate): Item {
  const address = item.kind === 'git' ? item.index : item.registry
  let authority: string | undefined
  try { if (address) authority = new URL(address).host || undefined } catch { /* Not a URL; report only kind. */ }
  return {name:item.name,title:item.title,from:item.from,to:item.to,kind:item.kind,authority}
}
export function viewOf(state: State, ticket: string | undefined): View {
  const p = state.plan
  return {phase:state.phase,protocol:bulkProtocol,ticket,stale:!!state.stale,stop:!!state.stop,message:state.message,
    items:p?.rows.flatMap(row => row.candidate ? [itemOf(row.candidate)] : []).slice(0,maxSelection) ?? [],
    jobs:state.jobs.map(job => ({item:itemOf(job.item),status:job.status,oldVersionRestored:job.oldVersionRestored})),
    unread:!!(p && (p.rows.filter(row => row.candidate).length > maxSelection || p.market === 'failed' || p.sources.some(source => source.failed) ||
      p.rows.some(row => row.reason === 'unread' || row.reason === 'conflict')))}
}
function match<K extends string>(choices: readonly K[], value: unknown): K | undefined {
  return choices.find(choice => choice === value)
}
export function decodeBadRequest(raw: unknown): BadRequest | undefined {
  const value = record(raw)
  return value?.protocol === bulkProtocol ? match(badRequests,value.error) : undefined
}
function text(value: unknown, limit: number): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= limit ? value : undefined
}
function decodeItem(raw: unknown): Item | undefined {
  const value = record(raw), name = text(value?.name,256), from = text(value?.from,256), to = text(value?.to,256)
  if (!name || !from || !to || !value || (value.kind !== 'registry' && value.kind !== 'git')) return
  const names = record(value.title)
  const title = text(value.title,512) ?? (names ? Object.fromEntries(Object.entries(names).slice(0,64).flatMap(([key,label]) => {
    const checked = text(label,512)
    return checked ? [[key,checked] as const] : []
  })) : undefined)
  return { name,from,to,kind:value.kind,title,authority:text(value.authority,255) }
}
export function decodeView(raw: unknown): View {
  const value = record(raw), phase = match(phases,value?.phase)
  if (!value || !phase || !Array.isArray(value.items) || !Array.isArray(value.jobs)) throw Error('invalid batch receipt')
  const items = value.items.map(decodeItem)
  const jobs = value.jobs.map(raw => {
    const job = record(raw), item = decodeItem(job?.item), status = match(statuses,job?.status)
    return item && status ? {item,status,oldVersionRestored:job?.oldVersionRestored === true} : undefined
  })
  if (!items.every(item => item !== undefined) || !jobs.every(job => job !== undefined)) throw Error('invalid batch items')
  return {phase,protocol:value.protocol === bulkProtocol ? bulkProtocol : undefined,ticket:validTicket(value.ticket) ? value.ticket : undefined,
    items,jobs,stale:value.stale === true,stop:value.stop === true,unread:value.unread === true,
    message:match(messages,value.message)}
}
