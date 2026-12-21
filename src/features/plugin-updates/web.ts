/** Native Installed entry and a dialog that reconnects to the Host queue. */
import type * as React from 'react'
import {language, type zh} from './labels.js'
import {css} from './styles.js'
import {upToDate} from './artwork.js'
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
  className: string; headless: true; open: boolean; title: string; onClose(): void; children?: React.ReactNode
}
interface TagProps {tone?: 'info' | 'neutral' | 'success' | 'warning'; children?: React.ReactNode}
interface TooltipProps {label: string; side?: 'bottom'; portal?: boolean; delayMs?: number; focusDelayMs?: number; children?: React.ReactNode}
type Icon = React.ComponentType<{size?: number; 'aria-hidden'?: boolean}>
interface Primitives {
  Button: React.ComponentType<ButtonProps>; Modal: React.ComponentType<ModalProps>; Tag: React.ComponentType<TagProps>
  Tooltip: React.ComponentType<TooltipProps>; IconDownloadOutlineRegular: Icon; IconChevronRightOutlineRegular: Icon
  IconRefreshOutlineRegular: Icon; IconCloseOutlineRegular: Icon; IconWarningOutlineRegular: Icon
  IconPluginPinwheelOutlineRegular: Icon; IconClockOutlineRegular: Icon; IconCheckCircleOutlineRegular: Icon; IconLoadingOutlineRegular: Icon
}
function isComponent(value: unknown): boolean {
  return typeof value === 'function' || typeof record(value)?.$$typeof === 'symbol'
}
function primitives(raw: unknown): Primitives | undefined {
  const value = record(raw)
  if (value && ['Button','Modal','Tag','Tooltip','IconDownloadOutlineRegular','IconChevronRightOutlineRegular',
    'IconRefreshOutlineRegular','IconCloseOutlineRegular','IconWarningOutlineRegular',
    'IconPluginPinwheelOutlineRegular','IconClockOutlineRegular','IconCheckCircleOutlineRegular','IconLoadingOutlineRegular']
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
function displayTitle(item: Pick<Item,'name'|'title'>): string {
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
  const {Button, Modal, Tag, Tooltip, IconDownloadOutlineRegular: Download, IconChevronRightOutlineRegular: Right,
    IconRefreshOutlineRegular: Refresh, IconCloseOutlineRegular: Close, IconWarningOutlineRegular: Alert,
    IconPluginPinwheelOutlineRegular: Plugin, IconClockOutlineRegular: Clock, IconCheckCircleOutlineRegular: Check,
    IconLoadingOutlineRegular: Loading} = ui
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
    const finished=jobs.filter(settled).length
    const current=active>=0?active+1:finished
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
    function artwork(item:Pick<Item,'icon'>) {
      return h('span',{className:'dge-updates-glyph','aria-hidden':true},
        h(Plugin,{size:18}),
        item.icon&&h('img',{src:item.icon,alt:'',key:item.icon,onError:e=>{e.currentTarget.hidden=true}}))
    }
    function content(item:Item, job?:Task) {
      const final=job && settled(job)
      return h('div',{className:'dge-updates-main'},
        h('span',{className:'dge-updates-name',title:item.name},displayTitle(item)),
        final ? job.version && h('span',{className:'dge-updates-version'},t.active+' '+job.version)
          : h('span',{className:'dge-updates-version'},item.from,h(Right,{size:13,'aria-hidden':true}),h('b',null,item.to)),
        job?.failure && h('small',null,t[job.failure]),
        job?.oldVersionRestored && h('small',null,t.restored))
    }
    const option=(item:Item,index:number)=>h('li',{key:item.name,className:'dge-updates-row','data-update-name':item.name},
      h('label',{className:'dge-updates-check'},checkbox(checked.has(index),false,next=>client.select(index,next)),artwork(item),content(item)))
    function taskIcon(job:Task) {
      const waiting=job.status==='queued'||job.status==='not-run'
      const icon=waiting?Clock:!settled(job)?Loading:job.status==='applied'?Check:job.status==='restart'?Refresh:Alert
      return h('span',{className:'dge-task-icon','data-tone':tones[job.status]??'muted','aria-hidden':true},
        h(icon,{size:19}))
    }
    const receipt=(job:Task)=>h('li',{key:job.item.name,className:'dge-updates-row dge-updates-job',
      'data-update-name':job.item.name,'data-update-status':job.status},
      taskIcon(job),content(job.item,job),h(Tag,{tone:tones[job.status]??'neutral'},t[job.status]),
      done && hasDetail() && ['approval','failed','unknown','restore-failed','restored','restart'].includes(job.status)
        && h(Button,{variant:'ghost',size:'sm',className:'dge-detail',onClick:()=>detail(job.item.name)},t.details))
    const button=(label:string,action:()=>void,disabled=false,variant:ButtonProps['variant']='outline')=>
      h(Button,{variant,disabled,onClick:action},label)
    const count=checked.size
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
    // Closing the modal always leaves the Host queue alone. Only show actions
    // here that change the selection, queue, or acknowledgement state.
    const actions=running||tracking
      ? (canStop||stop)&&button(stop?t.stopping:t.stop,client.stop,stop||pending)
      :done?h(Fragment,null,incomplete>0&&button(t.again,()=>client.preview('force'),pending),
          button(t.done,surface.finish,false,'primary'))
      :ready&&items.length>0&&h(Fragment,null,
          h('label',{className:'dge-updates-check'},checkbox(count===items.length,count>0&&count<items.length,client.selectAll),t.selectAll),
          button(t.update+(count?' ('+count+')':''),client.start,!count||pending,'primary'))
    const notice=(text:string,description?:string,retry?:string)=>h('div',{className:'dge-updates-notice'},
      h(Alert,{size:20,'aria-hidden':true}),
      h('div',{role:'alert'},h('strong',null,text),description&&h('span',null,description)),
      retry&&h(Button,{size:'sm',variant:'primary',onClick:client.retry,disabled:pending},retry))
    function failures() {
      if (!ready || !view.unread) return
      const plugins=view.issues.filter(row=>row.reason==='unread'||row.reason==='conflict')
      const sources=[...new Set(view.issues.filter(row=>row.reason==='source'&&row.name).map(row=>row.name))]
      const limit=view.issues.some(row=>row.reason==='limit')
      const conflict=plugins.some(row=>row.reason==='conflict')
      const heading=plugins.length||!limit?t.unread(plugins.length):t.limit
      return h('section',{className:'dge-updates-issues'},
        notice(heading,sources.length?t.unavailable(sources.join(', ')):undefined,
          limit&&!plugins.length&&!sources.length?undefined:conflict?t.again:t.retry),
        limit&&plugins.length>0&&h('p',null,t.limit),
        plugins.length>0&&h('ul',{className:'dge-updates-list','aria-label':heading},
          ...plugins.map(row=>h('li',{key:row.name,className:'dge-updates-row dge-updates-issue'},
            artwork(row),
            h('div',{className:'dge-updates-main'},
              h('span',{className:'dge-updates-name',title:row.name},displayTitle(row)),
              row.version&&h('span',{className:'dge-updates-version'},t.installed+' '+row.version),
              row.previous&&h('small',null,t.previous+' '+row.previous)),
            row.reason==='conflict'&&h(Tag,{tone:'warning'},t.conflict)))))
    }
    const check=view.checking
    const waiting=checking||phase==='idle'||tracking&&!running
    const title=done?t.result:t.title
    const refresh=!done&&!tracking&&!warning&&(ready||checking)&&h(Button,{className:'dge-force',size:'sm',
      icon:h(Refresh,{size:15,'aria-hidden':true}),variant:'ghost',disabled:pending||checking,
      onClick:()=>client.preview('force')},t.refresh)
    const meter=(label:string,value?:number,total?:number)=>h('div',{className:'dge-updates-progress'},
      h('div',{role:'status'},label,!!total&&h('span',null,(running?current:value)+' / '+total)),
      h('div',{className:'dge-updates-meter'},
        h('progress',{'aria-label':label,max:total||1,value:total?value:undefined}),
        running&&active>=0&&h('span',{className:'dge-active-part','aria-hidden':true,
          style:{insetInlineStart:(100*active/jobs.length)+'%',width:(100/jobs.length)+'%'}})))
    return h(Fragment,null,toolbar,
      h(Modal,{open:true,headless:true,title,className:'dge-updates-modal',onClose:surface.hide},
        h('header',{className:'dge-updates-head'},
          h('span',{className:'dge-updates-mark'},h(done?Check:Download,{size:18,'aria-hidden':true})),
          h('h2',null,title),refresh,
          h(Button,{className:'dge-updates-close',variant:'ghost','aria-label':t.close,onClick:surface.hide},
            h(Close,{size:16,'aria-hidden':true}))),
        h('div',{'data-dsh-general-bulk-dialog':'',className:'dge-updates-body','aria-busy':checking||pending},
          warning&&notice(warning,undefined,done?undefined:transient?t.reconnectNow:t.retry),
          !warning&&running&&meter(t.running,finished,jobs.length),
          !warning&&!running&&waiting&&meter(t.connecting,check?.completed,check?.total),
          !warning&&done&&jobs.length>1&&h('p',{className:'dge-updates-summary',role:'status'},summary),
          jobs.length?h('ul',{className:'dge-updates-list'},...jobs.map(receipt))
            :items.length&&!tracking?h('ul',{className:'dge-updates-list'},...items.map(option))
            :ready&&!view.unread?h('div',{className:'dge-updates-empty',role:'status'},
                upToDate(h),h('span',null,t.available)):null,
          failures()),
        actions&&h('footer',{className:'dge-updates-actions'},actions)))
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
