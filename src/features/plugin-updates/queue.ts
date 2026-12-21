/** Run confirmed targets through the official Remote, strictly one at a time. */
import {makePlan, sameBundle, PlanCache, type Mode, type Plan} from './plan.js'
import type {Candidate, Failure, Manager, Market, Step} from './service.js'

export type Status = 'queued' | 'starting' | Step | 'applied' | 'restart' | 'stale'
  | 'failed' | 'restored' | 'restore-failed' | 'approval' | 'cancelled' | 'unknown' | 'not-run'
export interface Job { item: Candidate; status: Status; oldVersionRestored?: boolean; version?: string; failure?: Failure }
export interface State {
  readonly phase: 'idle' | 'refreshing' | 'ready' | 'running' | 'done' | 'error'
  readonly marketAvailable: boolean
  readonly plan?: Plan
  readonly checking?: {completed:number; total:number}
  readonly stale?: boolean
  readonly jobs: readonly Job[]
  readonly stop?: boolean
  readonly message?: 'refresh' | 'busy' | 'stopped' | 'changed' | 'attention'
}
type Guard = (run: () => Promise<void>) => Promise<boolean>
const success = (application: string) => application === 'applied' || application === 'restart-required'

export class Queue {
  private snapshot: State = {phase: 'idle', marketAvailable: false, jobs: []}
  private readonly listeners = new Set<() => void>()
  private market?: Market
  private generation = 0
  private alive = true
  private active?: {id: string; index: number}
  constructor(private manager: Manager, private guard: Guard, private requestId: () => string,
    private cache = new PlanCache()) {}
  get = (): State => this.snapshot
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  private patch(change: Partial<State>): void {
    if (!this.alive) return
    this.snapshot = {...this.snapshot, ...change}
    for (const listener of this.listeners) listener()
  }
  private job(index: number, status: Status, extra: Partial<Job> = {}): void {
    this.patch({jobs: this.snapshot.jobs.map((job, i) => i === index ? {...job, status, ...extra} : job)})
  }
  setMarket(market: Market | undefined): void {
    if (this.market === market) return
    this.market = market
    this.patch({marketAvailable: !!market})
    this.invalidate()
  }
  invalidate(stopActive = true): void {
    if (this.snapshot.phase === 'running' && !stopActive) return
    this.generation++
    this.patch({stale: this.snapshot.plan !== undefined,
      ...(this.snapshot.phase === 'running' ? {stop: true, message: 'changed'} : {})})
  }
  dispose(): void {
    this.alive = false
    this.generation++
    this.listeners.clear()
  }
  progress(id: string, step: Step): void {
    if (this.active?.id === id) this.job(this.active.index, step)
  }
  async refresh(mode: Mode = 'cached'): Promise<void> {
    if (!this.alive || this.snapshot.phase === 'running' || this.snapshot.phase === 'refreshing') return
    const generation = ++this.generation
    this.patch({phase: 'refreshing', checking: undefined, jobs: [], stale: false, stop: false, message: undefined})
    try {
      const plan = await makePlan(this.manager, this.market, this.cache, mode, (completed,total) => {
        if (generation === this.generation) this.patch({checking:{completed,total}})
      })
      if (generation !== this.generation) this.patch({phase: 'error', message: 'changed', stale: true})
      else this.patch({phase: 'ready', plan})
    } catch { this.patch({phase: 'error', message: 'refresh'}) }
  }
  stop(): void {
    if (this.snapshot.phase === 'running') this.patch({stop: true, message: 'stopped'})
  }
  async start(plan: Plan, selected?: readonly number[]): Promise<void> {
    if (!this.alive || this.snapshot.phase !== 'ready' || this.snapshot.stale || this.snapshot.plan !== plan) return
    const all = plan.rows.flatMap(row => row.candidate ? [row.candidate] : [])
    if (selected?.some(i => !Number.isSafeInteger(i) || i < 0 || i >= all.length) ||
        (selected && new Set(selected).size !== selected.length)) return
    const candidates = selected ? selected.map(index => all[index]) : all
    if (candidates.length === 0) return
    this.patch({phase: 'running', stop: false, message: undefined,
      jobs: candidates.map(item => ({item, status: 'queued'}))})
    try {
      const acquired = await this.guard(async () => {
        for (const [i, item] of candidates.entries()) {
          if (!this.alive || this.snapshot.stop) break
          if (!await this.one(item, i)) break
        }
      })
      if (!acquired) this.patch({message: 'busy'})
    } catch { this.patch({message: 'attention'}) }
    finally {
      this.active = undefined
      this.patch({phase: 'done', stale: true, jobs: this.snapshot.jobs.map(job =>
        job.status === 'queued' ? {...job, status: 'not-run'} : job)})
    }
  }
  private async one(item: Candidate, index: number): Promise<boolean> {
    this.job(index, 'starting')
    const read = async () => (await this.manager.bundles()).find(bundle => bundle.name === item.name)
    try {
      const prior = await read()
      if (!sameBundle(prior, item)) { this.job(index, 'stale',{version:prior?.version}); return true }
      if (!this.alive || this.snapshot.stop) { this.job(index, 'not-run'); return false }
      const id = this.requestId()
      this.active = {id, index}
      const update = await this.manager.update(item, id)
      this.active = undefined
      if (!this.alive) return false
      const {result, restore, from, to, step} = update
      const current = await read()
      this.job(index,this.snapshot.jobs[index].status,{
        version:current?.installed ? current.version : undefined,
        failure:restore?.failure ?? result.failure,
      })
      if (to !== item.to || (from !== item.from && !(step === 'check' && !result.changed)))
        return this.halt(index, 'unknown')
      if (result.application === 'applied' || result.application === 'restart-required') {
        if (current?.installed && current.version === item.to && current.enabled === item.enabled) {
          this.job(index, result.application === 'applied' ? 'applied' : 'restart')
          return true
        }
        return this.halt(index, 'unknown')
      }
      if (result.application === 'overridden') return this.halt(index, 'unknown')
      const intact = sameBundle(current, item)
      if (restore && (!success(restore.application) || !intact)) return this.halt(index, 'restore-failed')
      if (result.pendingBuilds) return this.halt(index, 'approval', !!restore && intact)
      if (result.application === 'cancelled') return this.halt(index, intact ? 'cancelled' : 'unknown', !!restore && intact)
      if (!intact || (step === 'remove' && result.changed)) return this.halt(index, 'unknown')
      this.job(index, restore ? 'restored' : 'failed')
      return true
    } catch {
      this.active = undefined
      return this.halt(index, 'unknown')
    }
  }
  private halt(index: number, status: Status, oldVersionRestored = false): false {
    this.job(index, status, {oldVersionRestored})
    this.patch({message: 'attention'})
    return false
  }
}
