import type * as React from 'react'

const controlSlot = 'conversation.input.right'
const continueLabels = {
  zh: {resume:'继续'}, en: {resume:'Continue'}, ja: {resume:'続ける'}, es: {resume:'Continuar'},
  fr: {resume:'Continuer'}, de: {resume:'Fortsetzen'}, ru: {resume:'Продолжить'}, pt: {resume:'Continuar'},
}

type Cleanup = () => void
type Selector<S> = <T>(select: (state: S) => T) => T
interface Timeline {
  turnOrder: readonly number[]
  turns: ReadonlyMap<number, {end?: {data: {reason: TurnReason}}}>
}
interface TurnReason {kind: string; reason?: {kind: string}}
interface Input {
  phase: string
  draft: string
  draftRev: number
  attachmentIds: readonly string[]
  queue: readonly unknown[]
}
interface Props {
  useConversation: Selector<{views: {get(target: 'chat'): {timeline: Timeline} | undefined}}>
  useSession: Selector<{running: boolean; subagent: unknown; removed: boolean; openState: string; pendingSubmissions: readonly unknown[]}>
  useInput: Selector<Input>
  useAccess(action: 'session/prompt'): boolean
  useComposerBlock: Selector<unknown>
  useProjection(key: 'inbox', select: (inbox?: {'next-step': readonly {source?: {kind?: string}}[]}) => boolean): boolean
  inputActions: {
    insertText(text: string, span: {start: number; end: number; draftRev: number}): boolean
    submit(): void
  }
  t(key: 'resume'): string
}
interface ContinueScope {
  effect(mount: () => Cleanup | undefined, label: string): void
  locale: {register(namespace: string, dictionaries: typeof continueLabels): Cleanup}
  conversation: {blocks: {storeFor(id: string): unknown}}
  slots: {
    inject(name: typeof controlSlot, mount: () => Cleanup): Cleanup | undefined
    register(options: {name: typeof controlSlot; id: string; locale: string;
      inject(sessionId: string): {hooks: {composerBlock: unknown}}}, component: React.FC<Props>): Cleanup
  }
}
export interface ContinueContext {
  inject(uses: ['conversation', 'locale', 'slots'], apply: (scope: ContinueScope) => void): void
}
export type ContinueReact = Pick<typeof React, 'createElement' | 'useLayoutEffect' | 'useRef' | 'useState'>
type Portal = (child: React.ReactNode, parent: Element) => React.ReactPortal

// Only the latest turn counts, including when the conversation was reopened from history.
export function stoppedByUser(timeline?: Timeline) {
  const turn = timeline?.turnOrder.at(-1)
  const reason = turn === undefined ? undefined : timeline?.turns.get(turn)?.end?.data.reason
  return reason?.kind === 'aborted' && reason.reason?.kind === 'user'
}

// The primary control has no slot. Use its own flex row and skin (34px in DSH 0.2, 32px in 0.3).
// Only swap with an adjacent idle, disabled Send; enabled Send, Stop and native retry always win.
const idle = 'button[aria-busy="false"]:disabled'
const continueStyle = `
  [data-composer-card] ${idle}:has(+ [data-dsh-general-continue]) { display: none; }
  [data-dsh-general-continue]:not(${idle} + *) { display: none; }
`

export function mountContinue(ctx: ContinueContext, react: () => ContinueReact, portal: () => Portal) {
  const id = 'dsh-general-continue'
  ctx.inject(['conversation', 'locale', 'slots'], scope => {
    const {createElement: h, useLayoutEffect, useRef, useState} = react()
    const createPortal = portal()
    const play = h('svg', {width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true},
      h('path', {fill: 'currentColor', d: 'M4 2.8a1 1 0 0 1 1.5-.86l8.5 5.2a1 1 0 0 1 0 1.72l-8.5 5.2A1 1 0 0 1 4 13.2Z'}))

    function Button({input, actions, label}: {input: Input; actions: Props['inputActions']; label: string}) {
      const anchor = useRef<HTMLSpanElement>(null)
      const [send, setSend] = useState<HTMLButtonElement | null>(null)
      useLayoutEffect(() => {
        const controls = anchor.current?.closest(`[data-slot="${controlSlot}"]`)?.parentElement
        const row = controls?.parentElement
        setSend(row?.querySelector<HTMLButtonElement>(':scope > button[aria-busy]') ?? null)
      }, [])
      const onClick = () => {
        // Reject stale clicks instead of replacing a newer draft. Native submission owns pending and failure UI.
        if (!send?.isConnected || !send.matches(idle)) return
        if (actions.insertText(label, {start: 0, end: input.draft.length, draftRev: input.draftRev})) actions.submit()
      }
      const button = send?.parentElement && createPortal(h('button', {
        type: 'button', className: send.className, 'data-dsh-general-continue': '', 'aria-label': label, title: label,
        onMouseDown: (event: React.MouseEvent) => event.preventDefault(), onClick,
      }, play), send.parentElement)
      return h('span', {hidden: true, ref: anchor}, h('style', null, continueStyle), button)
    }

    function Continue(props: Props) {
      const stopped = props.useConversation(s => stoppedByUser(s.views.get('chat')?.timeline))
      const idleSession = props.useSession(s => !s.running && !s.removed && s.openState === 'open' &&
        s.subagent === null && s.pendingSubmissions.length === 0)
      const allowed = props.useAccess('session/prompt')
      const blocked = props.useComposerBlock(block => block !== undefined)
      const steering = props.useProjection('inbox', inbox => inbox?.['next-step'].some(m => m.source?.kind === 'user') ?? false)
      const input = props.useInput(s => s.phase === 'plain' && !s.draft.trim() && !s.attachmentIds.length && !s.queue.length ? s : undefined)
      if (!stopped || !idleSession || !allowed || blocked || steering || !input) return null
      return h(Button, {input, actions: props.inputActions, label: props.t('resume')})
    }

    scope.effect(() => scope.locale.register(id, continueLabels), id + '-locale')
    scope.effect(() => scope.slots.inject(controlSlot, () => scope.slots.register({
      name: controlSlot, id, locale: id,
      inject: sessionId => ({hooks: {composerBlock: scope.conversation.blocks.storeFor(sessionId)}}),
    }, Continue)), id)
  })
}
