import type * as React from 'react'

type Cleanup = () => void
type DockSlot = 'conversation.input.dock'
interface DraftMessage {id: string; source?: {kind?: string; rpcId?: string}}
type Inbox = {'next-step'?: readonly DraftMessage[]; 'next-turn'?: readonly DraftMessage[]}
interface PendingSubmission {requestId: string; placement: string}
interface QueueState {pendingSubmissions: readonly PendingSubmission[]; [key: string]: unknown}
interface UseProjection {
  (key: 'inbox'): Inbox | undefined
  (key: string, select?: (projection: unknown) => unknown): unknown
}
interface QueueProps {
  useProjection: UseProjection
  useSession<T>(select: (state: QueueState) => T, compare?: (previous: T, current: T) => boolean): T
  t(key: string): string
}
type QueueComponent = (props: QueueProps) => React.ReactNode
interface SlotEntry {
  options: {id?: string; order?: number; priority?: number}
  component: QueueComponent | undefined
  children?: unknown
  locale?: string
  inject?: readonly string[]
}
export interface SlotService {
  entries(slot: DockSlot): readonly SlotEntry[]
  entriesOfSlot(slot: DockSlot): readonly SlotEntry[]
  register(options: {name: DockSlot; id: string; order?: number; priority: number;
    locale?: string; inject?: readonly string[]}, component: QueueComponent): Cleanup
  subscribe(slot: DockSlot, listener: () => void): Cleanup
  inject(slot: DockSlot, activate: () => Cleanup): Cleanup | undefined
}
export type ReactApi = Pick<typeof React, 'createElement' | 'cloneElement' | 'isValidElement' | 'useMemo' | 'useRef' | 'useLayoutEffect'>

export function mountSteeringDock(slots: SlotService, react: ReactApi) {
  const slot = 'conversation.input.dock'
  const marker = 'data-dsh-general-merged-queue'
  const {createElement, cloneElement, isValidElement, useMemo, useRef, useLayoutEffect} = react
  const style = document.createElement('style')
  style.textContent = `
    [${marker}] { display: contents; }
    [data-conversation-content]:has([${marker}]) [data-pending-steering] { display: none; }
    [data-dsh-general-steering-label] {
      flex: none; color: var(--dsw-alias-label-tertiary, inherit); font-size: 11px;
      line-height: 1.2; white-space: nowrap;
    }
  `
  document.head.append(style)

  function wrapQueue(NativeQueue: QueueComponent) {
    return function MergedQueueDock(props: QueueProps): React.ReactNode {
      const inbox = props.useProjection('inbox')
      const pending = props.useSession(state => state.pendingSubmissions)
      const seen = useRef(new Set<string>())
      const {steers, projected, arrivals} = useMemo(() => {
        const steers = (inbox?.['next-step'] ?? []).filter(message => message?.source?.kind === 'user')
        const turns = inbox?.['next-turn'] ?? []
        const ids = new Set(steers.map(message => message.id))
        // A steer is promoted ahead of the next-turn FIFO without changing
        // either server queue or its claim order.
        const projected = steers.length ? {...inbox,
          'next-turn': [...steers, ...turns.filter(item => !ids.has(item.id))],
        } : inbox
        const arrivals = new Set(steers.map(message => message.source?.rpcId).filter((rpcId): rpcId is string => !!rpcId))
        return {steers, projected, arrivals}
      }, [inbox])
      const echoes = useMemo(() => pending.some(item => item.placement === 'steering')
        ? pending.flatMap(item => {
          if (item.placement !== 'steering') return [item]
          return arrivals.has(item.requestId) || seen.current.has(item.requestId)
            ? [] : [{...item, placement:'queued'}]
        })
        : pending, [pending, arrivals])
      useLayoutEffect(() => {
        seen.current = new Set(pending.filter(item =>
          item.placement === 'steering' &&
          (arrivals.has(item.requestId) || seen.current.has(item.requestId))).map(item => item.requestId))
      }, [pending, arrivals])

      // Reuse the native stateful QueueDock render with a local presentation
      // view. All edit/remove actions still use the native occurrence ID/RPC.
      function useProjection(key: 'inbox'): Inbox | undefined
      function useProjection(key: string, select?: (projection: unknown) => unknown): unknown
      function useProjection(key: string, select?: (projection: unknown) => unknown): unknown {
        return key !== 'inbox' ? props.useProjection(key, select)
          : typeof select === 'function' ? select(projected) : projected
      }
      const view = NativeQueue({...props,
        useProjection,
        useSession: (select, ...args) => props.useSession(state => select(
          state.pendingSubmissions === pending && echoes !== pending ? {...state, pendingSubmissions:echoes} : state,
        ), ...args),
      })
      const steerIds = new Set(steers.map(item => item.id))
      for (const item of pending) if (item.placement === 'steering') steerIds.add(item.requestId)
      const steerAction = props.t('queue.steer')
      const label = (document.documentElement.lang || navigator.language).startsWith('zh') ? '插话' : 'Steer'
      function annotate(node: React.ReactNode, isSteer = false): React.ReactNode {
        if (Array.isArray(node)) return node.map(child => annotate(child, isSteer))
        if (!isValidElement<React.PropsWithChildren<Record<string, unknown>>>(node)) return node
        if (isSteer && (node.props.label === steerAction ||
          node.type === 'button' && node.props['aria-label'] === steerAction)) return null
        const row = node.type === 'li' && typeof node.key === 'string' && steerIds.has(node.key)
        const children = node.props.children
        if (row) {
          const items = [annotate(children, true)].flat()
          const first = items[0]
          const lead = isValidElement<Record<string, unknown>>(first) &&
            first.type === 'span' && first.props['aria-hidden'] === true
          items.splice(lead ? 1 : 0, 0, createElement('span', {
            key:'dsh-general-steering-label','data-dsh-general-steering-label':'',
          }, label))
          return cloneElement(node, {'data-dsh-general-steering-row':''}, items)
        }
        if (children == null) return node
        return cloneElement(node, undefined, annotate(children, isSteer))
      }
      return createElement('div', {[marker]:''}, steerIds.size ? annotate(view) : view)
    }
  }

  const stop = slots.inject(slot, () => {
    let native: SlotEntry | undefined
    let remove: Cleanup | undefined
    let stopped = false
    function bind() {
      if (stopped) return
      const next = slots.entries(slot).find(entry => entry.options?.id === 'queue' &&
        entry.options?.priority !== -50 && typeof entry.component === 'function' && !entry.children)
      if (next === native) return
      remove?.()
      remove = undefined
      native = next
      // Do not supersede another plugin that intentionally owns the cell.
      if (!native?.component || slots.entriesOfSlot(slot).find(entry => entry.options?.id === 'queue') !== native) return
      remove = slots.register({name:slot, id:'queue', order:native.options.order,
        priority:-50, locale:native.locale, inject:native.inject}, wrapQueue(native.component))
    }
    const unwatch = slots.subscribe(slot, bind)
    bind()
    return () => { stopped = true; unwatch(); remove?.() }
  })
  return () => { stop?.(); style.remove() }
}

