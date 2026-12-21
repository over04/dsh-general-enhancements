/** DSH Plugins page integration. Existing Discover and Installed tabs stay unchanged. */
import type * as React from 'react'
import {bindManager, bindMarket, readStep, record, type Candidate} from './service.js'
import type {Plan} from './plan.js'
import {Queue, type Status} from './queue.js'

type Dispose = () => void
interface EffectScope {effect(release: () => void | Dispose, label: string): void}
interface UpdateScope extends EffectScope {
  slots: UpdateSlots
  remote: {pluginManager: unknown; $on(event: string, callback: (arg: unknown) => void): Dispose}
  on(event: 'connection/reset', callback: () => void): Dispose
  inject(uses: ['remote.pluginMarket'], callback: (scope: EffectScope & {remote: {pluginMarket: unknown}}) => void): void
}
interface UpdateSlots {
  inject(slot: 'plugins.tab', activate: () => Dispose): Dispose | undefined
  register(options: {name: 'plugins.tab'; id: string; order: number; label: () => string}, render: (props: TabProps) => React.ReactNode): Dispose
}
export interface UpdateContext {
  inject(uses: ['slots', 'remote', 'remote.pluginManager'], callback: (scope: UpdateScope) => void): void
}
interface TabProps {openPackage(name: string): void}
export type UpdateReact = Pick<typeof React, 'createElement' | 'useState' | 'useSyncExternalStore'>
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {variant?: 'primary' | 'outline' | 'ghost'; size?: 'sm'}
interface ModalProps {open: boolean; title: string; closeLabel: string; onClose(): void; footer: React.ReactNode; children?: React.ReactNode}
interface TagProps {tone?: 'info' | 'neutral' | 'success' | 'warning'; children?: React.ReactNode}
interface Primitives {Button: React.ComponentType<ButtonProps>; Modal: React.ComponentType<ModalProps>; Tag: React.ComponentType<TagProps>}
function isComponent(value: unknown): boolean { return typeof value === 'function' || typeof record(value)?.$$typeof === 'symbol' }
function primitives(raw: unknown): Primitives | undefined {
  const value = record(raw)
  if (value && ['Button', 'Modal', 'Tag'].every(key => isComponent(value[key]))) return value as unknown as Primitives
}
const zh = {
  tab: '更新', title: '插件更新', refresh: '强制刷新缓存', refreshing: '刷新中…',
  description: '重新读取自定义索引并检查 npm 更新。HTTP 来源可能仍返回 CDN 缓存；已配置的 Git 索引会直接检查远端引用。',
  update: '更新全部', cancel: '取消', confirm: '确认更新', close: '关闭', index: '索引来源',
  noIndexes: '没有配置自定义索引。', marketOff: '未启用自定义插件索引；仍可检查 npm 插件。',
  marketFailed: '无法读取自定义索引列表；未把 Git 插件当成已是最新版。',
  sourceFailed: '读取失败', empty: '没有已安装的插件。', installList: '已安装插件', native: '打开原生插件详情',
  self: '通用增强本身请从插件详情更新', unsupported: '不支持批量更新', current: '无同来源的新版本',
  ineligible: '没有兼容且同发布通道的更新', unread: '无法确认可更新版本', conflict: '多个索引给出不同目标，未加入队列',
  initial: '先刷新，再确认要更新的版本。', confirmTitle: '确认批量更新',
  confirmText: '按下列顺序调用 DSH 的官方更新操作。只更新同来源、同通道的兼容版本。宿主会在适用时尝试恢复旧版本；不自动批准安装脚本。',
  stop: '当前项结束后停止', stopped: '停止后续项目，已开始的操作交给宿主完成。', stopPending: '正在等待当前项结束…',
  startAgain: '刷新后可开启新一批。', noLock: '当前浏览器环境无法安全锁定更新队列。请从本机或 HTTPS 打开 DSH。',
  stalePlan: '来源、连接或已安装插件发生变化，请重新刷新。',
  error: '无法检查插件更新，请重新刷新。', busy: '另一个窗口正在批量更新。', attention: '队列已暂停，请检查下方状态和原生插件详情。',
  queue: '更新队列', restoredOld: '旧版本已恢复', npmDefault: '当前 npm 注册表',
  queued: '排队中', starting: '核对已安装版本', checking: '宿主正在检查', removing: '宿主正在移除旧版本',
  installing: '宿主正在安装', restoring: '宿主正在恢复旧版本', applied: '已更新', restart: '已安装，待重启',
  stale: '安装状态已变化，跳过', failed: '更新失败，旧版仍在', restored: '更新失败，已恢复旧版',
  'restore-failed': '恢复失败，请检查', approval: '需要在原生插件界面处理脚本批准',
  cancelled: '已取消', unknown: '未能确认最终状态，请检查', 'not-run': '未执行',
}
const en: typeof zh = {
  tab: 'Updates', title: 'Plugin updates', refresh: 'Force refresh', refreshing: 'Refreshing…',
  description: 'Re-read custom indexes and check npm for updates. HTTP sources may still return a CDN copy; configured Git indexes check the remote ref.',
  update: 'Update all', cancel: 'Cancel', confirm: 'Confirm updates', close: 'Close', index: 'Index sources',
  noIndexes: 'No custom indexes configured.', marketOff: 'Custom plugin indexes are disabled. npm updates still work.',
  marketFailed: 'Could not read the custom indexes; Git updates could not be verified.',
  sourceFailed: 'Read failed', empty: 'No installed plugins.', installList: 'Installed plugins', native: 'Open native plugin details',
  self: 'Update this extension from its plugin details', unsupported: 'Not eligible for bulk updates', current: 'No newer version from this source',
  ineligible: 'No compatible update on the same release channel', unread: 'Could not verify available updates', conflict: 'Indexes disagree on the target; not queued',
  initial: 'Refresh first, then confirm the versions to update.', confirmTitle: 'Confirm bulk update',
  confirmText: 'DSH applies the updates in this order, using compatible versions from the same source and release channel. The Host attempts rollback when applicable; install scripts are never approved automatically.',
  stop: 'Stop after current update', stopped: 'Remaining updates will not start. The Host will finish the active update.', stopPending: 'Waiting for current update…',
  startAgain: 'Refresh before starting another batch.', noLock: 'This browser cannot safely lock the queue. Open DSH on localhost or HTTPS.',
  stalePlan: 'Sources, connection, or installed plugins changed. Refresh again.',
  error: 'Could not check for updates. Refresh to retry.', busy: 'Another window is running bulk updates.', attention: 'Queue stopped. Review the last result and the native plugin details.',
  queue: 'Update queue', restoredOld: 'Previous version restored', npmDefault: 'Current npm registry',
  queued: 'Queued', starting: 'Checking installed version', checking: 'Host is checking', removing: 'Host is removing old version',
  installing: 'Host is installing', restoring: 'Host is restoring old version', applied: 'Updated', restart: 'Installed, restart required',
  stale: 'Install state changed; skipped', failed: 'Update failed; previous version is still installed', restored: 'Update failed; previous version restored',
  'restore-failed': 'Rollback failed; review this plugin', approval: 'Review script approval in the native plugin UI',
  cancelled: 'Cancelled', unknown: 'Final state could not be confirmed', 'not-run': 'Not run',
}
const language = () => (document.documentElement.lang || navigator.language).startsWith('zh') ? zh : en
const styles = [
  '.dge-updates{display:grid;gap:14px;padding:16px;min-width:0;color:var(--dsw-alias-label-primary)}',
  '.dge-updates header,.dge-updates [data-toolbar]{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
  '.dge-updates h2,.dge-updates h3,.dge-updates p{margin:0}',
  '.dge-updates h2{font-size:16px}.dge-updates h3{font-size:13px}',
  '.dge-updates p,.dge-updates small,.dge-update-line small{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.45}',
  '.dge-updates ul,.dge-update-confirm{list-style:none;margin:0;padding:0}',
  '.dge-updates section{border:1px solid var(--dsw-alias-separator-secondary,#8883);border-radius:10px;padding:11px 12px;min-width:0}',
  '.dge-update-line{display:flex;justify-content:space-between;align-items:center;gap:7px 12px;flex-wrap:wrap;padding:8px 0;min-width:0}',
  '.dge-update-line:not(:last-child){border-bottom:1px solid var(--dsw-alias-separator-secondary,#8883)}',
  '.dge-update-line strong,.dge-update-line small{display:block;overflow-wrap:anywhere}',
  '.dge-update-line>div{min-width:0;flex:1 1 190px}.dge-update-line strong{font-size:13px;font-weight:550}',
  '.dge-update-confirm{max-height:50vh;overflow:auto}.dge-updates details summary{cursor:pointer;font-size:13px}',
  '@media(max-width:560px){.dge-updates{padding:12px;gap:11px}.dge-updates [data-toolbar]>button{flex:1 1 auto}.dge-updates [data-toolbar]{justify-content:stretch}}',
].join('\n')

function displaySource(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:' && url.protocol !== 'git+https:' && url.protocol !== 'git+http:') return fallback
    const path = url.protocol.startsWith('git+') ? url.searchParams.get('path') : null
    const ref = url.protocol.startsWith('git+') ? url.searchParams.get('ref') : null
    return url.host + (url.pathname === '/' ? '' : url.pathname) + (path ? '/' + path : '') + (ref ? ' @ ' + ref : '')
  } catch { return fallback }
}
const tones: Partial<Record<Status, TagProps['tone']>> = {
  applied: 'success', restored: 'warning', failed: 'warning', 'restore-failed': 'warning', unknown: 'warning',
  restart: 'info', approval: 'warning', checking: 'info', installing: 'info', restoring: 'info', removing: 'info', starting: 'info',
}

async function ownQueue(run: () => Promise<void>): Promise<boolean> {
  if (!navigator.locks || !globalThis.crypto?.randomUUID) return false
  return navigator.locks.request('dsh-general-enhancements:plugin-update', {ifAvailable: true}, async lock => {
    if (!lock) return false
    await run()
    return true
  })
}

function renderTab(queue: Queue, react: UpdateReact, {Button, Tag, Modal}: Primitives) {
  const {createElement: h, useState, useSyncExternalStore} = react
  return function UpdatesTab({openPackage}: TabProps): React.ReactNode {
    const t = language()
    const state = useSyncExternalStore(queue.subscribe, queue.get)
    const [confirmation, setConfirmation] = useState<Plan | undefined>(undefined)
    const {plan, phase, jobs} = state
    const running = phase === 'running', confirming = confirmation !== undefined && confirmation === plan &&
      phase === 'ready' && !state.stale
    const ready = phase === 'ready' && !state.stale
    const items = plan?.rows.flatMap(row => row.candidate ? [row.candidate] : []) ?? []
    const unqueued = plan?.rows.filter(row => row.reason) ?? []
    const unlocked = !!navigator.locks && typeof globalThis.crypto?.randomUUID === 'function'
    const origin = (item: Candidate) => displaySource(item.kind === 'git' ? item.index : item.registry,
      item.kind === 'git' ? t.index : t.npmDefault)
    const itemRow = (item: Candidate, status?: Status, oldVersionRestored?: boolean) => h('li',
      {className: 'dge-update-line', key: item.name, 'data-update-name': item.name, 'data-update-status': status},
      h('div', null, h('strong', null, item.name), h('small', null, item.from + ' → ' + item.to), h('small', null, origin(item))),
      status && h(Tag, {tone: tones[status]}, t[status]),
      oldVersionRestored && h('small', null, t.restoredOld),
      status && !['queued', 'starting', 'checking', 'removing', 'installing', 'restoring'].includes(status) &&
        h(Button, {variant:'ghost', size:'sm', onClick: () => openPackage(item.name)}, t.native))
    const message = phase === 'error' ? (state.message === 'changed' ? t.stalePlan : t.error)
      : state.message === 'busy' ? t.busy : state.message === 'changed' ? t.stalePlan
      : state.message === 'attention' ? t.attention : state.message === 'stopped' ? t.stopped
      : phase === 'done' ? t.startAgain : phase === 'idle' ? t.initial : ''
    return h('article', {className:'dge-updates', 'data-dsh-general-plugin-updates':'', 'aria-busy':phase === 'refreshing'},
      h('header', null, h('h2', null, t.title)),
      h('p', null, t.description),
      h('div', {'data-toolbar':''},
        h(Button, {variant:'outline', size:'sm', disabled: running || phase === 'refreshing', onClick: () => {
          setConfirmation(undefined); void queue.refresh()
        }}, phase === 'refreshing' ? t.refreshing : t.refresh),
        running
          ? h(Button, {variant:'outline', size:'sm', disabled:state.stop, onClick:() => queue.stop()}, state.stop ? t.stopPending : t.stop)
          : h(Button, {variant:'primary', size:'sm', disabled: !ready || !items.length || !unlocked,
            onClick: () => setConfirmation(plan)}, t.update + ' (' + (ready ? items.length : 0) + ')')),
      message && h('p', {role:'status'}, message),
      !unlocked && h('p', null, t.noLock),
      !state.marketAvailable && h('p', null, t.marketOff),
      plan && plan.market !== 'off' && h('section', null, h('details', {open:plan.market === 'failed' || plan.sources.some(x => x.failed)},
        h('summary', null, t.index + ' (' + plan.sources.length + ')'),
        plan.market === 'failed' ? h('p', null, t.marketFailed) :
        !plan.sources.length ? h('p', null, t.noIndexes) : h('ul', null, ...plan.sources.map(source => h('li',
          {className:'dge-update-line', key:source.url}, h('div', null, h('strong', null, displaySource(source.url, t.index))),
          source.at === undefined ? h(Tag, {tone:'warning'}, t.sourceFailed) :
            h('time', {dateTime:new Date(source.at).toISOString()}, new Date(source.at).toLocaleString())))))),
      jobs.length > 0 ? h('section', {'aria-label':t.queue},
        h('h3', null, t.queue + ' (' + jobs.filter(job => ['applied', 'restart'].includes(job.status)).length + ' / ' + jobs.length + ')'),
        h('ul', {'aria-live':'polite'}, ...jobs.map(job => itemRow(job.item, job.status, job.oldVersionRestored)))) :
        items.length > 0 && h('section', {'aria-label':t.installList}, h('ul', null, ...items.map(item => itemRow(item)))),
      plan && !plan.rows.length && h('p', null, t.empty),
      unqueued.length > 0 && h('section', null, h('details', {open: !items.length},
        h('summary', null, t.installList + ' (' + unqueued.length + ')'),
        h('ul', null, ...unqueued.map(row => h('li', {className:'dge-update-line', key:row.name},
          h('div', null, h('strong', null, row.name), h('small', null, [row.version, row.reason && t[row.reason]].filter(Boolean).join(' · '))),
          row.reason === 'self' && h(Button, {variant:'ghost', size:'sm', onClick:() => openPackage(row.name)}, t.native)))))),
      confirming && h(Modal, {open:true, title:t.confirmTitle, closeLabel:t.close, onClose:() => setConfirmation(undefined),
        footer: h('div', {style:{display:'flex',gap:8,flexWrap:'wrap'}},
          h(Button, {variant:'outline', onClick: () => setConfirmation(undefined)}, t.cancel),
          h(Button, {variant:'primary', autoFocus: true, onClick: () => {
            setConfirmation(undefined); void queue.start(confirmation)
          }}, t.confirm))},
        h('p', null, t.confirmText), h('ol', {className:'dge-update-confirm'}, ...items.map(item => itemRow(item)))),
    )
  }
}

export function mountPluginUpdates(ctx: UpdateContext, loadReact: () => UpdateReact, loadPrimitives: () => unknown): void {
  ctx.inject(['slots', 'remote', 'remote.pluginManager'], scope => {
    let ui: Primitives | undefined
    let queue: Queue
    let react: UpdateReact
    try {
      ui = primitives(loadPrimitives())
      if (!ui) return
      react = loadReact()
      queue = new Queue(bindManager(scope.remote.pluginManager), ownQueue, () => globalThis.crypto.randomUUID())
    } catch { return }
    const Tab = renderTab(queue, react, ui)
    scope.effect(() => {
      const style = document.createElement('style')
      style.textContent = styles
      document.head.append(style)
      const removers = [
        scope.slots.inject('plugins.tab', () => scope.slots.register(
          {name:'plugins.tab', id:'dsh-general-plugin-updates', order:20, label: () => language().tab}, Tab)),
        scope.remote.$on('plugin-manager/update-state', raw => {
          const event = readStep(raw)
          if (event) queue.progress(event.requestId, event.step)
        }),
        scope.remote.$on('plugin-manager/changed', () => queue.invalidate(false)),
        scope.on('connection/reset', () => queue.invalidate()),
      ]
      return () => {
        queue.dispose()
        for (const release of removers.reverse()) release?.()
        style.remove()
      }
    }, 'dsh-general-plugin-updates')
    scope.inject(['remote.pluginMarket'], market => {
      market.effect(() => {
        try { queue.setMarket(bindMarket(market.remote.pluginMarket)) }
        catch { return }
        const release = scope.remote.$on('plugin-market/changed', () => queue.invalidate())
        return () => { release(); queue.setMarket(undefined) }
      }, 'dsh-general-plugin-updates-market')
    })
  })
}
