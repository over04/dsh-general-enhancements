/** Native Installed entry and a dialog that reconnects to the Host queue. */
import type * as React from 'react'
import {language, type zh} from './labels.js'
import {css} from './styles.js'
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
  inject(uses: ['pluginNavigation'], callback: (scope: EffectScope & {pluginNavigation: {openList(): void; openBundle?(name:string):void}}) => void): void
}
export type UpdateReact = Pick<typeof React, 'createElement' | 'Fragment' | 'useSyncExternalStore'>
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline' | 'ghost'; size?: 'sm'; icon?: React.ReactNode; 'data-dsh-general-update-all'?: string
}
interface ModalProps {
  className?:string; contentClassName?:string; open: boolean; title: string; closeLabel: string; onClose(): void; footer: React.ReactNode; children?: React.ReactNode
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
  restore = () => this.client.monitor(this.state.visible,!!getStored(dialogKey))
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
    const resume = getStored(dialogKey)==='background'
    setStored(dialogKey,'open')
    this.patch({visible:true})
    this.client.monitor(true)
    const {view,tracking,pending,problem}=this.client.get()
    if (pending) return
    if (resume || tracking || view.phase==='running' || view.phase==='refreshing' || problem==='timeout' || problem==='connection') {
      this.client.monitor(true,true)
    } else this.client.preview()
  }
  hide = () => this.close(false)
  finish = () => this.close(true)
  private close(acknowledge: boolean) {
    const {view,tracking,write,problem}=this.client.get()
    const keep = (view.phase==='done' && !acknowledge) || tracking || view.phase==='running' || view.phase==='refreshing' || write==='preview' ||
      problem==='connection' || problem==='timeout'
    setStored(dialogKey,keep?'background':null)
    if (view.phase==='done' && !keep) this.client.forgetSelection()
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
function settled(job: Task): boolean {
  return !['queued','starting','checking','removing','installing','restoring'].includes(job.status)
}
function controls(client: BulkClient, surface: Surface, react: UpdateReact, portal: Portal, ui: Primitives,
  detail: (name:string)=>void, hasDetail: ()=>boolean) {
  const {createElement:h, Fragment, useSyncExternalStore} = react
  const {Button, Modal, Tag, Tooltip, IconDownloadOutlineRegular: Download, IconChevronRightOutlineRegular: Right} = ui
  function Overlay() {
    const t = language()
    const {anchor,visible} = useSyncExternalStore(surface.subscribe,surface.get)
    const {view,selected,pending,write,problem,issue,tracking} = useSyncExternalStore(client.subscribe,client.get)
    const {phase,jobs,stop,items} = view
    const running=phase==='running', done=phase==='done'
    const checking=phase==='refreshing'||write==='preview'
    const ready=phase==='ready' && !view.stale && !checking && !tracking && !problem
    const transient=problem==='connection'||problem==='timeout'
    const warning=transient?t.reconnect:problem==='request'?(issue==='tab'?t.tab:t.request)
      :problem?t[problem]:view.message==='busy'?t.busy
      :!done&&!running&&!checking&&view.stale?t.changed:phase==='error'?t.error:undefined
    const active=jobs.findIndex(job=>['starting','checking','removing','installing','restoring'].includes(job.status))
    const current=active>=0?active+1:jobs.filter(j=>j.status!=='queued').length
    const progress=jobs.length?t.running+' '+current+'/'+jobs.length:t.running
    const entry=running||tracking?progress:done&&getStored(dialogKey)==='background'?t.result:checking?t.refreshing:t.entry
    const toolbar=anchor&&portal(h(Tooltip,{label:t.title,side:'bottom',portal:true,delayMs:500,focusDelayMs:500},
      h(Button,{variant:'outline',size:'sm',icon:h(Download,{size:14}),
        'aria-label':entry,'aria-haspopup':'dialog','data-dsh-general-update-all':'',onClick:surface.show},
        h('span',null,entry))),anchor)
    if (!visible) return toolbar
    const checked=new Set(selected)
    function checkbox(value:boolean,mixed:boolean,onChange:(next:boolean)=>void) {
      return h('input',{type:'checkbox',checked:value,disabled:pending||!ready,
        ref:(input:HTMLInputElement|null)=>{if(input)input.indeterminate=mixed},
        onChange:(e:React.ChangeEvent<HTMLInputElement>)=>onChange(e.target.checked)})
    }
    function content(item:Item, job?:Task) {
      const final=job && settled(job)
      return h('div',{className:'dge-updates-main'},
        h('span',{className:'dge-updates-name'},displayTitle(item)),
        final ? job.version && h('span',{className:'dge-updates-version'},t.active+' '+job.version)
          : h('span',{className:'dge-updates-version'},item.from,h(Right,{size:13,'aria-hidden':true}),h('b',null,item.to)),
        job?.failure && h('small',null,t[job.failure]),
        job?.oldVersionRestored && h('small',null,t.restored))
    }
    const option=(item:Item,index:number)=>h('li',{key:item.name,className:'dge-updates-row','data-update-name':item.name},
      h('label',{className:'dge-updates-check'},checkbox(checked.has(index),false,next=>client.select(index,next)),content(item)))
    const receipt=(job:Task)=>h('li',{key:job.item.name,className:'dge-updates-row dge-updates-job',
      'data-update-name':job.item.name,'data-update-status':job.status},
      content(job.item,job),h(Tag,{tone:tones[job.status]},t[job.status]),
      done && hasDetail() && ['approval','failed','unknown','restore-failed','restored','restart'].includes(job.status)
        && h(Button,{variant:'ghost',size:'sm',className:'dge-detail',onClick:()=>detail(job.item.name)},t.details))
    const status=(text:string,problem=false)=>h('p',{className:'dge-updates-state'+(problem?' dge-updates-problem':''),
      role:problem?'alert':'status'},text)
    const button=(label:string,action:()=>void,disabled=false,variant:ButtonProps['variant']='outline')=>
      h(Button,{variant,disabled,onClick:action},label)
    const count=checked.size
    const retry=button(transient?t.reconnectNow:t.retry,client.retry,pending)
    const close=button(t.close,surface.hide)
    const canStop=running&&jobs.some((job,i)=>job.status==='queued'&&i>active)&&active>=0
    const completed=jobs.filter(j=>j.status==='applied').length
    const restart=jobs.filter(j=>j.status==='restart').length
    const incomplete=jobs.length-completed-restart
    const skipped=jobs.filter(j=>j.status==='not-run').length
    const summary=[
      completed && t.applied+' '+completed, restart && t.restart+' '+restart,
      incomplete>skipped && t.attention+' '+(incomplete-skipped),
      skipped && t['not-run']+' '+skipped,
      view.message==='stopped'?t.stopped:view.message==='changed'?t.changed:'',
    ].filter(Boolean).join(' · ')
    const footer=h('div',{className:'dge-updates-actions'},running||tracking
      ? h(Fragment,null,warning&&retry,
          (canStop||stop)&&button(stop?t.stopping:t.stop,client.stop,stop||pending),
          button(t.background,surface.hide,false,'primary'))
      :done?h(Fragment,null,incomplete>0&&button(t.again,()=>client.preview('force'),pending),
          button(t.done,surface.finish,false,'primary'))
      :warning?h(Fragment,null,close,retry)
      :checking||pending&&phase==='idle'?button(t.background,surface.hide)
      :ready&&items.length?h(Fragment,null,
          h('label',{className:'dge-updates-check'},checkbox(count===items.length,count>0&&count<items.length,client.selectAll),t.selectAll),
          button(t.update+(count?' ('+count+')':''),client.start,!count||pending,'primary'))
      :close)
    const failures=ready&&view.unread&&h('div',null,status(t.unread,true),
      ...view.issues.map((failure,i)=>h('div',{key:i,className:'dge-updates-state'},
        [failure.name,failure.previous,failure.reason==='unread'?t.verify:t[failure.reason]].filter(Boolean).join(' · '))),
      button(t.retryFailed,client.retry,pending))
    const check=view.checking
    const caption=check&&check.total?t.connecting+' '+check.completed+'/'+check.total:t.connecting
    const refresh=!done&&!tracking&&!warning&&(ready||checking)&&h(Button,{className:'dge-force',size:'sm',
      variant:'ghost',disabled:pending||checking,onClick:()=>client.preview('force')},checking&&check?.total?t.refreshing+' '+check.completed+'/'+check.total:checking?t.refreshing:t.refresh)
    return h(Fragment,null,toolbar,
      h(Modal,{open:true,title:done?t.result:t.title,closeLabel:t.close,className:'dge-updates-modal',
        contentClassName:'dge-updates-body',onClose:surface.hide,footer},
        h('div',{'data-dsh-general-bulk-dialog':'','aria-busy':checking||pending},refresh,
          warning&&status(warning,!transient),
          !warning&&running&&h('div',{className:'dge-updates-progress',role:'status'},
            progress,active>=0?' · '+displayTitle(jobs[active].item):null,
            h('progress',{max:jobs.length,value:jobs.filter(settled).length})),
          !warning&&done&&jobs.length>1&&status(summary),
          !warning&&checking&&!items.length&&status(caption),
          !warning&&(phase==='idle'&&!checking||tracking&&!running)&&status(t.connecting),
          jobs.length?h('ul',{className:'dge-updates-list'},...jobs.map(receipt))
            :items.length&&!tracking?h('ul',{className:'dge-updates-list'},...items.map(option))
            :ready&&!view.unread?status(t.available):null,
          failures)))
  }
  return Overlay
}

export function mountPluginUpdates(ctx: UpdateContext, loadReact: () => UpdateReact,
  loadPortal: () => Portal, loadPrimitives: () => unknown): void {
  let openBundle: ((name:string)=>void)|undefined
  ctx.inject(['pluginNavigation'], scope => {
    scope.effect(() => {
      if (getStored(dialogKey)==='open') scope.pluginNavigation.openList()
      if (scope.pluginNavigation.openBundle) openBundle=name=>scope.pluginNavigation.openBundle?.(name)
      return () => {openBundle=undefined}
    },'dsh-general-reopen-installed-updates')
  })
  ctx.inject(['slots'], scope => {
    let client: BulkClient, surface: Surface, Overlay: ReturnType<typeof controls>
    try {
      const ui = primitives(loadPrimitives())
      if (!ui) return
      client = new BulkClient()
      surface = new Surface(client)
      Overlay = controls(client,surface,loadReact(),loadPortal(),ui,name=>{
        surface.hide()
        openBundle?.(name)
      },()=>!!openBundle)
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
