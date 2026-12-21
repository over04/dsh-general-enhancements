/** Compact native controls; Discover keeps its own Refresh and its own list. */
import type * as React from 'react'
import {bindManager, bindMarket, readStep, record, type Candidate} from './service.js'
import {Queue, type Job, type Status} from './queue.js'
import {watchDiscover} from './discover.js'

type Dispose = () => void
export type Portal = (children: React.ReactNode, container: Element) => React.ReactPortal
interface EffectScope {effect(release: () => void | Dispose, label: string): void}
interface AddActionsProps {onDismiss(): void}
interface UpdateSlots {
  inject(slot: 'shell.overlay' | 'plugins.add.actions', activate: () => Dispose): Dispose | undefined
  register(options: {name: 'shell.overlay'; id: string}, render: () => React.ReactNode): Dispose
  register(options: {name: 'plugins.add.actions'; id: string; order?: number}, render: (props: AddActionsProps) => React.ReactNode): Dispose
}
interface UpdateScope extends EffectScope {
  slots: UpdateSlots
  remote: {pluginManager: unknown; $on(event: string, callback: (arg: unknown) => void): Dispose}
  on(event: 'connection/reset', callback: () => void): Dispose
  inject(uses: ['remote.pluginMarket'], callback: (scope: EffectScope & {remote: {pluginMarket: unknown}}) => void): void
}
export interface UpdateContext {
  inject(uses: ['slots', 'remote', 'remote.pluginManager'], callback: (scope: UpdateScope) => void): void
}
export type UpdateReact = Pick<typeof React, 'createElement' | 'Fragment' | 'useSyncExternalStore'>
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline' | 'ghost'; size?: 'sm'; icon?: React.ReactNode; 'data-dsh-general-update-all'?: string
}
interface ModalProps {
  open: boolean; title: string; closeLabel: string; onClose(): void; footer: React.ReactNode; children?: React.ReactNode
}
interface TagProps {tone?: 'info' | 'neutral' | 'success' | 'warning'; children?: React.ReactNode}
interface TooltipProps {label: string; side?: 'bottom'; portal?: boolean; delayMs?: number; focusDelayMs?: number; children?: React.ReactNode}
interface MenuItemProps {icon?: React.ReactNode; onSelect(): void; children?: React.ReactNode}
type Icon = React.ComponentType<{size?: number; 'aria-hidden'?: boolean}>
interface Primitives {
  Button: React.ComponentType<ButtonProps>; Modal: React.ComponentType<ModalProps>; Tag: React.ComponentType<TagProps>
  Tooltip: React.ComponentType<TooltipProps>; MenuItemButton: React.ComponentType<MenuItemProps>; IconDownloadOutlineRegular: Icon; IconChevronRightOutlineRegular: Icon
}
function isComponent(value: unknown): boolean {
  return typeof value === 'function' || typeof record(value)?.$$typeof === 'symbol'
}
function primitives(raw: unknown): Primitives | undefined {
  const value = record(raw)
  if (value && ['Button','Modal','Tag','Tooltip','MenuItemButton','IconDownloadOutlineRegular','IconChevronRightOutlineRegular']
    .every(key => isComponent(value[key]))) return value as unknown as Primitives
}
const zh = {
  action: '全部更新', title: '更新插件', result: '更新结果', checkingVersions: '正在检查更新…',
  available: '暂无可更新的插件', unread: '部分来源无法检查', retry: '重试',
  changed: '更新列表已变更，请重新检查。', error: '无法检查更新。', busy: '另一个窗口正在更新。',
  cancel: '取消', update: '更新', done: '完成', close: '关闭', stop: '停止队列', stopping: '等待当前项完成…',
  helpLock: '请通过本机地址或 HTTPS 打开 DSH 再批量更新。',
  source: '来源', registry: 'npm', index: 'Git 索引', restoredOld: '已恢复旧版',
  queued: '排队中', starting: '正在检查', checking: '正在检查', removing: '正在移除旧版',
  installing: '正在安装', restoring: '正在回退', applied: '已更新', restart: '待重启',
  stale: '已跳过', failed: '更新失败，旧版仍在', restored: '已回退', 'restore-failed': '回退失败',
  approval: '待批准构建脚本', cancelled: '已取消', unknown: '未能确认结果', 'not-run': '未执行',
}
const en: typeof zh = {
  action: 'Update all', title: 'Update plugins', result: 'Update results', checkingVersions: 'Checking for updates…',
  available: 'No updates available', unread: 'Could not check some sources', retry: 'Retry',
  changed: 'The list changed. Check again.', error: 'Could not check for updates.', busy: 'Another window is updating plugins.',
  cancel: 'Cancel', update: 'Update', done: 'Done', close: 'Close', stop: 'Stop queue', stopping: 'Finishing current update…',
  helpLock: 'Open DSH on localhost or HTTPS to update plugins in bulk.',
  source: 'Source', registry: 'npm', index: 'Git index', restoredOld: 'Previous version restored',
  queued: 'Queued', starting: 'Checking', checking: 'Checking', removing: 'Removing old version',
  installing: 'Installing', restoring: 'Rolling back', applied: 'Updated', restart: 'Restart required',
  stale: 'Skipped', failed: 'Failed; old version still installed', restored: 'Rolled back', 'restore-failed': 'Rollback failed',
  approval: 'Build approval required', cancelled: 'Cancelled', unknown: 'Result unverified', 'not-run': 'Not run',
}
const language = () => (document.documentElement.lang || navigator.language).startsWith('zh') ? zh : en
const css = [
  '[data-dsh-general-discover-updates]{display:inline-flex;flex:none}',
  '.dge-bulk-list{list-style:none;margin:0;padding:0;max-block-size: min(48vh,380px);overflow:auto}',
  '.dge-bulk-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 12px;padding:10px 0;min-width:0}',
  '.dge-bulk-row + .dge-bulk-row{border-top:1px solid var(--dsw-alias-border-neutral,#80808033)}',
  '.dge-bulk-row > div{flex:1 1 130px;min-width:0}',
  '.dge-bulk-label{display:block;margin-bottom:3px;font-size:13px;font-weight:500;overflow-wrap:anywhere}',
  '.dge-bulk-meta{display:flex;align-items:center;flex-wrap:wrap;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
  '.dge-bulk-meta [data-old]{text-decoration:line-through;text-decoration-color:var(--dsw-alias-label-tertiary)}',
  '.dge-bulk-state{margin:0;font-size:13px;color:var(--dsw-alias-label-secondary)}',
  '.dge-bulk-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}',
  '@media(max-width:360px){[data-dsh-general-discover-updates] button > .dge-bulk-text{display:none}}',
].join('\n')
const tones: Partial<Record<Status, TagProps['tone']>> = {
  applied:'success', restart:'info', starting:'info', checking:'info', removing:'info', installing:'info', restoring:'info',
  failed:'warning', restored:'warning', 'restore-failed':'warning', approval:'warning', unknown:'warning',
}
interface SurfaceState {anchor: HTMLElement | null; visible: boolean}
class Surface {
  private state: SurfaceState = {anchor:null, visible:false}
  private readonly listeners = new Set<() => void>()
  private readResult = false
  constructor(private queue: Queue) {}
  get = () => this.state
  subscribe = (listener: () => void): Dispose => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  private patch(update: Partial<SurfaceState>) {
    this.state = {...this.state, ...update}
    for (const listener of this.listeners) listener()
  }
  anchor = (anchor: HTMLElement | null) => this.patch({anchor})
  show = () => {
    this.patch({visible:true})
    const {phase} = this.queue.get()
    if (phase !== 'running' && phase !== 'refreshing' && (phase !== 'done' || this.readResult)) {
      this.readResult = false
      void this.queue.refresh()
    }
  }
  hide = () => {
    const {phase} = this.queue.get()
    if (phase === 'running') return
    if (phase === 'done') this.readResult = true
    this.patch({visible:false})
  }
}
function displayTitle(item: Candidate): string {
  const {title} = item
  if (typeof title === 'string') return title
  const locale = (document.documentElement.lang || navigator.language).toLowerCase()
  return title?.[locale] ?? title?.[locale.split('-')[0]] ?? title?.en ?? item.name
}
function origin(item: Candidate, t: typeof zh): string {
  const label = item.kind === 'git' ? t.index : t.registry
  const address = item.kind === 'git' ? item.index : item.registry
  if (!address) return label
  try {
    const url = new URL(address)
    // Users see the hostname only, never embedded credentials or URL queries.
    return url.host ? label + ' · ' + url.host : label
  } catch { return label }
}
async function ownQueue(run: () => Promise<void>): Promise<boolean> {
  if (!navigator.locks || !globalThis.crypto?.randomUUID) return false
  return navigator.locks.request('dsh-general-enhancements:plugin-update', {ifAvailable:true}, async lock => {
    if (!lock) return false
    await run()
    return true
  })
}
function controls(queue: Queue, surface: Surface, react: UpdateReact, portal: Portal, ui: Primitives) {
  const {createElement:h, Fragment, useSyncExternalStore} = react
  const {Button, Modal, Tag, Tooltip, MenuItemButton, IconDownloadOutlineRegular: Download, IconChevronRightOutlineRegular: Right} = ui
  function InstalledMenu({onDismiss}: AddActionsProps) {
    return h(MenuItemButton, {icon:h(Download,{size:14}), onSelect:() => {onDismiss(); surface.show()}}, language().action)
  }
  function Overlay() {
    const t = language()
    const {anchor, visible} = useSyncExternalStore(surface.subscribe, surface.get)
    const state = useSyncExternalStore(queue.subscribe, queue.get)
    const {plan, phase, jobs, stop} = state
    const running = phase === 'running', done = phase === 'done', ready = phase === 'ready' && !state.stale
    const items = plan?.rows.flatMap(row => row.candidate ? [row.candidate] : []) ?? []
    const unlocked = !!navigator.locks && typeof globalThis.crypto?.randomUUID === 'function'
    const warning = state.message === 'busy' ? t.busy : phase === 'error' || (phase === 'ready' && state.stale)
      ? state.message === 'changed' || state.stale ? t.changed : t.error
      : !unlocked ? t.helpLock
      : state.phase === 'ready' && (plan?.market === 'failed' || plan?.sources.some(source => source.failed) ||
        plan?.rows.some(row => row.reason === 'unread' || row.reason === 'conflict')) ? t.unread : undefined
    const toolbar = anchor && portal(h(Tooltip,{label:t.action,side:'bottom',portal:true,delayMs:500,focusDelayMs:500},
      h(Button,{variant:'ghost',size:'sm',icon:h(Download,{size:14}),
        'aria-label':t.action,'aria-haspopup':'dialog','data-dsh-general-update-all':'',onClick:surface.show},
      h('span',{className:'dge-bulk-text'},t.action))),anchor)
    if (!visible) return toolbar
    const row = (item: Candidate, job?: Job) => {
      const source = origin(item,t)
      return h('li', {key:item.name, className:'dge-bulk-row', 'data-update-name':item.name, 'data-update-status':job?.status},
        h('div', null, h('span', {className:'dge-bulk-label',title:item.name}, displayTitle(item)),
          h('span',{className:'dge-bulk-meta',title:t.source + ': ' + source}, h('span',{'data-old':''},item.from),
            h(Right,{size:12,'aria-hidden':true}), h('span',null,item.to))),
        job ? h('span',{title:job.oldVersionRestored ? t.restoredOld : undefined},h(Tag,{tone:tones[job.status]},t[job.status]))
          : h(Tag,{tone:'neutral'},source))
    }
    const footer = running
      ? h(Button,{variant:'outline',disabled:stop,onClick:() => queue.stop()},stop ? t.stopping : t.stop)
      : done ? h(Button,{variant:'primary',onClick:surface.hide},t.done)
        : h('div',{className:'dge-bulk-actions'},h(Button,{variant:'outline',onClick:surface.hide},t.cancel),
          ready && items.length > 0 && unlocked
            ? h(Button,{variant:'primary',onClick:() => { if (plan) void queue.start(plan) }},t.update + ' (' + items.length + ')')
            : (phase === 'error' || state.stale) &&
              h(Button,{variant:'primary',onClick:() => void queue.refresh()},t.retry))
    const status = (text: string) => h('p',{className:'dge-bulk-state',role:'status'},text)
    return h(Fragment,null, toolbar,
      h(Modal,{open:true,title:done ? t.result : t.title,closeLabel:t.close,onClose:surface.hide,footer},
        h('div',{'data-dsh-general-bulk-dialog':'', 'aria-busy':phase === 'refreshing'},
          warning && status(warning),
          phase === 'refreshing' ? status(t.checkingVersions)
            : jobs.length ? h('ul',{className:'dge-bulk-list','aria-live':'polite'},...jobs.map(job => row(job.item,job)))
            : ready && items.length ? h('ul',{className:'dge-bulk-list'},...items.map(item => row(item)))
            : ready && !warning ? status(t.available) : null)))
  }
  return {Overlay,InstalledMenu}
}

export function mountPluginUpdates(ctx: UpdateContext, loadReact: () => UpdateReact,
  loadPortal: () => Portal, loadPrimitives: () => unknown): void {
  ctx.inject(['slots','remote','remote.pluginManager'], scope => {
    let queue: Queue, surface: Surface, view: ReturnType<typeof controls>
    try {
      const ui = primitives(loadPrimitives())
      if (!ui) return
      queue = new Queue(bindManager(scope.remote.pluginManager),ownQueue,() => globalThis.crypto.randomUUID())
      surface = new Surface(queue)
      view = controls(queue,surface,loadReact(),loadPortal(),ui)
    } catch { return }
    scope.effect(() => {
      const sheet = document.createElement('style')
      sheet.textContent = css
      document.head.append(sheet)
      const releases = [
        scope.slots.inject('shell.overlay', () => scope.slots.register(
          {name:'shell.overlay',id:'dsh-general-bulk-updates'},view.Overlay)),
        scope.slots.inject('plugins.add.actions', () => scope.slots.register(
          {name:'plugins.add.actions',id:'dsh-general-bulk-updates',order:20},view.InstalledMenu)),
        watchDiscover(document,surface.anchor,() => queue.invalidate(false)),
        scope.remote.$on('plugin-manager/update-state', raw => {
          const event = readStep(raw)
          if (event) queue.progress(event.requestId,event.step)
        }),
        scope.remote.$on('plugin-manager/changed', () => queue.invalidate(false)),
        scope.on('connection/reset', () => queue.invalidate()),
      ]
      return () => {
        queue.dispose()
        for (const release of releases.reverse()) release?.()
        sheet.remove()
      }
    },'dsh-general-plugin-updates')
    scope.inject(['remote.pluginMarket'], market => {
      market.effect(() => {
        try { queue.setMarket(bindMarket(market.remote.pluginMarket)) }
        catch { return }
        const release = scope.remote.$on('plugin-market/changed',() => queue.invalidate())
        return () => { release(); queue.setMarket(undefined) }
      },'dsh-general-plugin-updates-market')
    })
  })
}
