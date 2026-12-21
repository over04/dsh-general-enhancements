/** Browser-facing bulk-update receipts. They contain no install specs or secrets. */
import {localIcon, record, type Candidate, type Failure, type LocalizedTitle} from './service.js'
import type {State, Status} from './queue.js'

export const bulkProtocol = 4
export const bulkPath = '/api/dsh-general-enhancements/plugin-updates'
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
  key?: string; name: string; title?: LocalizedTitle; icon?:string; from: string; to: string; kind: 'registry' | 'git'; authority?: string
}
export interface Task {item: Item; status: Status; oldVersionRestored?: boolean; version?:string; failure?:Failure}
export interface Issue {name:string; title?:LocalizedTitle; icon?:string; version?:string; reason:'unread'|'conflict'|'source'|'limit'; previous?:string}
export interface View {
  phase: State['phase']; protocol?: typeof bulkProtocol; ticket?: string; items: Item[]; jobs: Task[]; stale: boolean; stop: boolean
  issues:Issue[]; checking?:State['checking']; expiresIn?:number; unread: boolean; message?: State['message']
}
export type Action = {action:'preview'; mode?:'force'|'failed'} | {action:'stop'; ticket:string}
  | {action:'start'; ticket:string; selected:number[]}
const maxSelection = 2048
export const maxActionBytes = 16_384
export function validSelection(value: unknown): value is number[] {
  return Array.isArray(value) && value.length <= maxSelection &&
    value.every((index,i) => Number.isSafeInteger(index) && index >= 0 && index < maxSelection &&
      (i === 0 || value[i-1] < index))
}
export const cleanView = (): View => ({phase:'idle',protocol:bulkProtocol,items:[],jobs:[],issues:[],stale:false,stop:false,unread:false})
export function validTab(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
}
export function validTicket(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
}
export function decodeAction(raw: unknown): Action | {action:'status'} | undefined {
  const value = record(raw)
  if (!value) return
  const length = Object.keys(value).length
  if (value.action === 'status' && length === 1) return {action:'status'}
  if (value.action === 'preview' && length === 1) return {action:'preview'}
  if (value.action === 'preview' && length === 2 && (value.mode === 'force' || value.mode === 'failed'))
    return {action:'preview',mode:value.mode}
  if (!validTicket(value.ticket)) return
  if (value.action === 'stop' && length === 2) return {action:'stop',ticket:value.ticket}
  if (value.action === 'start' && length === 3 && validSelection(value.selected) && value.selected.length)
    return {action:'start',ticket:value.ticket,selected:value.selected}
}
function itemOf(item: Candidate): Item {
  const address = item.kind === 'git' ? item.index : item.registry
  let authority: string | undefined
  try { if (address) authority = new URL(address).host || undefined } catch { /* Not a URL; report only kind. */ }
  return {key:item.key,name:item.name,title:item.title,from:item.from,to:item.to,kind:item.kind,authority}
}
export function viewOf(state: State, ticket: string | undefined): View {
  const p = state.plan
  const issues:Issue[] = []
  const items:Item[] = []
  if (p) {
    let artworkBudget = state.phase==='ready' ? 128*1024 : 0
    for (const row of p.rows) {
      let icon: string | undefined
      if ((row.candidate || row.reason==='unread' || row.reason==='conflict') && row.icon && row.icon.length<=artworkBudget) {
        icon=row.icon
        artworkBudget-=icon.length
      }
      if (row.candidate) items.push({...itemOf(row.candidate),icon})
      else if (row.reason==='unread'||row.reason==='conflict') issues.push({
        name:row.name,title:row.title,icon,version:row.version,reason:row.reason,previous:row.previous,
      })
    }
    for (const source of p.sources) {
      if (!source.failed) continue
      let name = ''
      try { name = new URL(source.url).host } catch { /* No raw URLs or credentials in replies. */ }
      issues.push({name,reason:'source'})
    }
    if (p.market==='failed' && !issues.length) issues.push({name:'',reason:'source'})
    if (items.length>maxSelection) issues.push({name:'',reason:'limit'})
  }
  return {phase:state.phase,protocol:bulkProtocol,ticket,stale:!!state.stale,stop:!!state.stop,message:state.message,
    items:items.slice(0,maxSelection),checking:state.phase==='refreshing'?state.checking:undefined,
    jobs:state.jobs.map(job => ({...job,item:itemOf(job.item)})),
    unread:issues.length>0,issues:issues.slice(0,maxSelection)}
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
  const title = decodeTitle(value.title)
  return { key:text(value.key,64),name,from,to,kind:value.kind,title,icon:localIcon(value.icon),authority:text(value.authority,255) }
}
function decodeTitle(value: unknown): LocalizedTitle | undefined {
  const names = record(value)
  return text(value,512) ?? (names ? Object.fromEntries(Object.entries(names).slice(0,64).flatMap(([key,label]) => {
    const checked = text(label,512)
    return checked ? [[key,checked] as const] : []
  })) : undefined)
}
export function decodeView(raw: unknown): View {
  const value = record(raw), phase = match(phases,value?.phase)
  if (!value || !phase || !Array.isArray(value.items) || !Array.isArray(value.jobs)) throw Error('invalid batch receipt')
  const items = value.items.map(decodeItem)
  const jobs = value.jobs.map(raw => {
    const job = record(raw), item = decodeItem(job?.item), status = match(statuses,job?.status)
    const failure = match<Failure>(['compatibility','source','in-use','operation'],job?.failure)
    return item && status ? {item,status,failure,version:text(job?.version,256),oldVersionRestored:job?.oldVersionRestored === true} : undefined
  })
  if (!items.every(item => item !== undefined) || !jobs.every(job => job !== undefined)) throw Error('invalid batch items')
  const issues:Issue[] = []
  if (Array.isArray(value.issues)) for (const rawIssue of value.issues.slice(0,maxSelection)) {
    const issue=record(rawIssue)
    const reason=match<Issue['reason']>(['unread','conflict','source','limit'],issue?.reason)
    if (reason) issues.push({reason,name:text(issue?.name,256) ?? '',title:decodeTitle(issue?.title),icon:localIcon(issue?.icon),
      version:text(issue?.version,256),previous:text(issue?.previous,256)})
  }
  const progress=record(value.checking)
  const {completed,total}=progress ?? {}
  const checking=typeof completed==='number' && typeof total==='number' && Number.isSafeInteger(completed) &&
    Number.isSafeInteger(total) && completed>=0 && total>=completed ? {completed,total} : undefined
  const expiresIn=typeof value.expiresIn==='number' && value.expiresIn>=0 && value.expiresIn<=900000 ? value.expiresIn : undefined
  return {phase,issues,checking,expiresIn,protocol:value.protocol === bulkProtocol ? bulkProtocol : undefined,ticket:validTicket(value.ticket) ? value.ticket : undefined,
    items,jobs,stale:value.stale === true,stop:value.stop === true,unread:value.unread === true,
    message:match(messages,value.message)}
}
