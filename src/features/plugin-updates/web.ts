/** Native Installed entry and a dialog that reconnects to the Host queue. */
import type * as React from 'react'
import {record} from './service.js'
import type {Status} from './queue.js'
import {dialogKey, type Item, type Task} from './batch-protocol.js'
import {BulkClient, getStored, setStored} from './browser.js'
import {watchInstalled} from './installed.js'

type Dispose = () => void
export type Portal = (children: React.ReactNode, container: Element) => React.ReactPortal
interface EffectScope {effect(release: () => void | Dispose, label: string): void}
interface UpdateSlots {
  inject(slot: 'shell.overlay', activate: () => Dispose): Dispose | undefined
  register(options: {name: 'shell.overlay'; id: string}, render: () => React.ReactNode): Dispose
}
export interface UpdateContext {
  inject(uses: ['slots'], callback: (scope: EffectScope & {slots: UpdateSlots}) => void): void
  inject(uses: ['pluginNavigation'], callback: (scope: EffectScope & {pluginNavigation: {openList(): void}}) => void): void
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
type Icon = React.ComponentType<{size?: number; 'aria-hidden'?: boolean}>
interface Primitives {
  Button: React.ComponentType<ButtonProps>; Modal: React.ComponentType<ModalProps>; Tag: React.ComponentType<TagProps>
  Tooltip: React.ComponentType<TooltipProps>; IconDownloadOutlineRegular: Icon; IconChevronRightOutlineRegular: Icon
}
function isComponent(value: unknown): boolean {
  return typeof value === 'function' || typeof record(value)?.$$typeof === 'symbol'
}
function primitives(raw: unknown): Primitives | undefined {
  const value = record(raw)
  if (value && ['Button','Modal','Tag','Tooltip','IconDownloadOutlineRegular','IconChevronRightOutlineRegular']
    .every(key => isComponent(value[key]))) return value as unknown as Primitives
}
const zh = {
  action: '全部更新', title: '更新插件', result: '更新结果', checkingVersions: '正在检查更新…',
  available: '暂无可更新的插件', unread: '部分来源无法检查', retry: '重试',
  changed: '更新列表已变更，请重新检查。', error: '无法检查更新。', busy: '另一个窗口正在更新。',
  cancel: '取消', update: '更新', done: '完成', close: '关闭', stop: '停止队列', stopping: '等待当前项完成…',
  connecting: '正在恢复更新进度…', disconnected: '连接已中断，正在重新连接。',
  missing: '宿主未保留这次队列。没有自动重试，请重新检查。', unavailable: '无法连接批量更新服务。',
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
  connecting: 'Restoring update progress…', disconnected: 'Connection lost. Reconnecting…',
  missing: 'The Host no longer has this queue. Nothing was retried.', unavailable: 'Bulk update service is unavailable.',
  source: 'Source', registry: 'npm', index: 'Git index', restoredOld: 'Previous version restored',
  queued: 'Queued', starting: 'Checking', checking: 'Checking', removing: 'Removing old version',
  installing: 'Installing', restoring: 'Rolling back', applied: 'Updated', restart: 'Restart required',
  stale: 'Skipped', failed: 'Failed; old version still installed', restored: 'Rolled back', 'restore-failed': 'Rollback failed',
  approval: 'Build approval required', cancelled: 'Cancelled', unknown: 'Result unverified', 'not-run': 'Not run',
}
const language = () => (document.documentElement.lang || navigator.language).startsWith('zh') ? zh : en
const css = [
  '[data-dsh-general-installed-updates]{display:inline-flex;flex:none}',
  '.dge-bulk-list{list-style:none;margin:0;padding:0;max-block-size: min(48vh,380px);overflow:auto}',
  '.dge-bulk-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 12px;padding:10px 0;min-width:0}',
  '.dge-bulk-row + .dge-bulk-row{border-top:1px solid var(--dsw-alias-border-neutral,#80808033)}',
  '.dge-bulk-row > div{flex:1 1 130px;min-width:0}',
  '.dge-bulk-label{display:block;margin-bottom:3px;font-size:13px;font-weight:500;overflow-wrap:anywhere}',
  '.dge-bulk-meta{display:flex;align-items:center;flex-wrap:wrap;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
  '.dge-bulk-meta [data-old]{text-decoration:line-through;text-decoration-color:var(--dsw-alias-label-tertiary)}',
  '.dge-bulk-state{margin:0;font-size:13px;color:var(--dsw-alias-label-secondary)}',
  '.dge-bulk-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}',
  '@media(max-width:570px){[data-dsh-general-installed-updates] .dge-bulk-text{display:none}}',
].join('\n')
const tones: Partial<Record<Status, TagProps['tone']>> = {
  applied:'success', restart:'info', starting:'info', checking:'info', removing:'info', installing:'info', restoring:'info',
  failed:'warning', restored:'warning', 'restore-failed':'warning', approval:'warning', unknown:'warning',
}
interface SurfaceState {anchor: HTMLElement | null; visible: boolean}
class Surface {
  private state: SurfaceState = {anchor:null, visible:false}
  private readonly listeners = new Set<() => void>()
  constructor(private client: BulkClient) {
    this.state = {anchor:null,visible:getStored(dialogKey) === 'open'}
  }
  restore = () => this.client.monitor(this.state.visible,this.state.visible)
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
    setStored(dialogKey,'open')
    this.patch({visible:true})
    this.client.monitor(true)
    const {phase} = this.client.get().view
    if (phase !== 'running' && phase !== 'refreshing') this.client.preview()
  }
  hide = () => {
    const state = this.client.get()
    if (state.view.phase === 'running' || state.write === 'start') return
    setStored(dialogKey,null)
    this.client.monitor(false)
    this.patch({visible:false})
  }
}
function displayTitle(item: Item): string {
  const {title} = item
  if (typeof title === 'string') return title
  const locale = (document.documentElement.lang || navigator.language).toLowerCase()
  return title?.[locale] ?? title?.[locale.split('-')[0]] ?? title?.en ?? item.name
}
function origin(item: Item, t: typeof zh): string {
  const label = item.kind === 'git' ? t.index : t.registry
  return item.authority ? label + ' · ' + item.authority : label
}
function controls(client: BulkClient, surface: Surface, react: UpdateReact, portal: Portal, ui: Primitives) {
  const {createElement:h, Fragment, useSyncExternalStore} = react
  const {Button, Modal, Tag, Tooltip, IconDownloadOutlineRegular: Download, IconChevronRightOutlineRegular: Right} = ui
  function Overlay() {
    const t = language()
    const {anchor, visible} = useSyncExternalStore(surface.subscribe, surface.get)
    const {view,pending,write,problem} = useSyncExternalStore(client.subscribe,client.get)
    const {phase,jobs,stop,items} = view
    const running = phase === 'running', done = phase === 'done', ready = phase === 'ready' && !view.stale
    const warning = problem === 'connection' ? t.disconnected : problem === 'service' ? t.unavailable
      : problem === 'missing' ? t.missing : view.message === 'busy' ? t.busy
      : phase === 'error' || (phase === 'ready' && view.stale)
        ? view.message === 'changed' || view.stale ? t.changed : t.error
        : ready && view.unread ? t.unread : undefined
    const toolbar = anchor && portal(h(Tooltip,{label:t.action,side:'bottom',portal:true,delayMs:500,focusDelayMs:500},
      h(Button,{variant:'outline',size:'sm',icon:h(Download,{size:14}),
        'aria-label':t.action,'aria-haspopup':'dialog','data-dsh-general-update-all':'',onClick:surface.show},
      h('span',{className:'dge-bulk-text'},t.action))),anchor)
    if (!visible) return toolbar
    const row = (item: Item, job?: Task) => {
      const source = origin(item,t)
      return h('li', {key:item.name, className:'dge-bulk-row', 'data-update-name':item.name, 'data-update-status':job?.status},
        h('div', null, h('span', {className:'dge-bulk-label',title:item.name}, displayTitle(item)),
          h('span',{className:'dge-bulk-meta',title:t.source + ': ' + source}, h('span',{'data-old':''},item.from),
            h(Right,{size:12,'aria-hidden':true}), h('span',null,item.to))),
        job ? h('span',{title:job.oldVersionRestored ? t.restoredOld : undefined},h(Tag,{tone:tones[job.status]},t[job.status]))
          : h(Tag,{tone:'neutral'},source))
    }
    const footer = running
      ? h(Button,{variant:'outline',disabled:stop || pending,onClick:client.stop},stop ? t.stopping : t.stop)
      : done ? h(Button,{variant:'primary',onClick:surface.hide},t.done)
        : h('div',{className:'dge-bulk-actions'},h(Button,{variant:'outline',disabled:write === 'start',onClick:surface.hide},t.cancel),
          ready && items.length > 0 && !problem
            ? h(Button,{variant:'primary',disabled:pending,onClick:client.start},t.update + ' (' + items.length + ')')
            : (phase === 'error' || view.stale || problem === 'missing' || problem === 'service') &&
              h(Button,{variant:'primary',disabled:pending,onClick:client.preview},t.retry))
    const status = (text: string) => h('p',{className:'dge-bulk-state',role:'status'},text)
    return h(Fragment,null, toolbar,
      h(Modal,{open:true,title:done ? t.result : t.title,closeLabel:t.close,onClose:surface.hide,footer},
        h('div',{'data-dsh-general-bulk-dialog':'', 'aria-busy':phase === 'refreshing' || pending},
          warning && status(warning),
          phase === 'refreshing' ? status(t.checkingVersions)
            : pending && phase === 'idle' ? status(t.connecting)
            : jobs.length ? h('ul',{className:'dge-bulk-list','aria-live':'polite'},...jobs.map(job => row(job.item,job)))
            : ready && items.length ? h('ul',{className:'dge-bulk-list'},...items.map(item => row(item)))
            : ready && !warning ? status(t.available) : null)))
  }
  return Overlay
}

export function mountPluginUpdates(ctx: UpdateContext, loadReact: () => UpdateReact,
  loadPortal: () => Portal, loadPrimitives: () => unknown): void {
  if (getStored(dialogKey) === 'open') ctx.inject(['pluginNavigation'], scope => {
    scope.effect(() => { scope.pluginNavigation.openList() },'dsh-general-reopen-installed-updates')
  })
  ctx.inject(['slots'], scope => {
    let client: BulkClient, surface: Surface, Overlay: ReturnType<typeof controls>
    try {
      const ui = primitives(loadPrimitives())
      if (!ui) return
      client = new BulkClient()
      surface = new Surface(client)
      Overlay = controls(client,surface,loadReact(),loadPortal(),ui)
    } catch { return }
    scope.effect(() => {
      const sheet = document.createElement('style')
      sheet.textContent = css
      document.head.append(sheet)
      const release = scope.slots.inject('shell.overlay', () => scope.slots.register(
        {name:'shell.overlay',id:'dsh-general-bulk-updates'},Overlay))
      const unmount = watchInstalled(document,surface.anchor)
      surface.restore()
      return () => { unmount(); release?.(); client.dispose(); sheet.remove() }
    },'dsh-general-plugin-updates')
  })
}
