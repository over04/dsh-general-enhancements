import type * as React from 'react'
import {pendingUserId, queuePath, stoppedTurn, type PendingMessage, type Timeline} from './stopped.js'

const controlSlot = 'conversation.input.right'
const continueLabels = {
  zh: {resume:'继续', queue:'发送排队消息', failed:'未能发送排队消息，请重试。'},
  en: {resume:'Continue', queue:'Send queued messages', failed:'Could not send queued messages. Try again.'},
  ja: {resume:'続ける', queue:'待機中のメッセージを送信', failed:'送信できませんでした。もう一度お試しください。'},
  es: {resume:'Continuar', queue:'Enviar mensajes en cola', failed:'No se pudieron enviar los mensajes en cola. Vuelve a intentarlo.'},
  fr: {resume:'Continuer', queue:'Envoyer les messages en attente', failed:'Échec de l’envoi des messages en attente. Réessayez.'},
  de: {resume:'Fortsetzen', queue:'Wartende Nachrichten senden', failed:'Senden fehlgeschlagen. Bitte erneut versuchen.'},
  ru: {resume:'Продолжить', queue:'Отправить сообщения из очереди', failed:'Не удалось отправить сообщения из очереди. Повторите попытку.'},
  pt: {resume:'Continuar', queue:'Enviar mensagens na fila', failed:'Falha ao enviar as mensagens na fila. Tente novamente.'},
}

type Cleanup = () => void
type Selector<S> = <T>(select: (state: S) => T) => T
interface Inbox {'next-step': readonly PendingMessage[]; 'next-turn': readonly PendingMessage[]}
interface Input {
  phase: string
  draft: string
  draftRev: number
  attachmentIds: readonly string[]
  queue: readonly unknown[]
}
interface Props {
  useConversation: Selector<{views: {get(target: 'chat'): {timeline: Timeline} | undefined}}>
  useSession: Selector<{sessionId: string; running: boolean; subagent: unknown; removed: boolean; openState: string; pendingSubmissions: readonly unknown[]}>
  useInput: Selector<Input>
  useAccess(action: 'session/prompt'): boolean
  useComposerBlock: Selector<unknown>
  useProjection<T>(key: 'inbox', select: (inbox?: Inbox) => T): T
  inputActions: {
    insertText(text: string, span: {start: number; end: number; draftRev: number}): boolean
    submit(): void
  }
  t(key: keyof typeof continueLabels.zh): string
}
interface ContinueScope {
  effect(mount: () => Cleanup | undefined, label: string): void
  locale: {register(namespace: string, dictionaries: typeof continueLabels): Cleanup}
  sessions: {scope(id: string): unknown}
  conversation: {
    blocks: {storeFor(id: string): unknown}
    input: {for(ctx: unknown): {notify(level: 'error', message: string): void}}
  }
  slots: {
    inject(name: typeof controlSlot, mount: () => Cleanup): Cleanup | undefined
    register(options: {name: typeof controlSlot; id: string; locale: string;
      inject(sessionId: string): {hooks: {composerBlock: unknown}}}, component: React.FC<Props>): Cleanup
  }
}
export interface ContinueContext {
  inject(uses: ['conversation', 'locale', 'sessions', 'slots'], apply: (scope: ContinueScope) => void): void
}
export type ContinueReact = Pick<typeof React, 'createElement' | 'useLayoutEffect' | 'useRef'>

const play = 'M4 2.8a1 1 0 0 1 1.5-.86l8.5 5.2a1 1 0 0 1 0 1.72l-8.5 5.2A1 1 0 0 1 4 13.2Z'

// Only lend the disabled Send button an action. A second primary is hidden by
// dsh-claude-style; keeping the native node preserves its theme and focus.
function bindPrimary(button: HTMLButtonElement, label: string, resume: boolean, run: () => Promise<void>) {
  const original = button.getAttribute('aria-label')
  const title = button.getAttribute('title')
  const icon = resume ? button.querySelector('svg > path') : null
  const arrow = icon?.getAttribute('d')
  let active = true
  const keepFocus = (event: MouseEvent) => event.preventDefault()
  const onClick = async (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (button.disabled || !button.isConnected || button.getAttribute('aria-label') !== label) return
    button.disabled = true
    try { await run() } finally { if (active) button.disabled = false }
  }
  button.setAttribute('aria-label', label)
  button.title = label
  if (arrow) icon?.setAttribute('d', play)
  button.disabled = false
  button.addEventListener('mousedown', keepFocus)
  button.addEventListener('click', onClick)
  return () => {
    active = false
    button.removeEventListener('mousedown', keepFocus)
    button.removeEventListener('click', onClick)
    if (arrow && icon?.getAttribute('d') === play) icon.setAttribute('d', arrow)
    if (button.title === label) {
      if (title === null) button.removeAttribute('title')
      else button.title = title
    }
    if (button.getAttribute('aria-label') === label) {
      if (original === null) button.removeAttribute('aria-label')
      else button.setAttribute('aria-label', original)
      button.disabled = true
    }
  }
}

export function mountContinue(ctx: ContinueContext, react: () => ContinueReact) {
  const id = 'dsh-general-continue'
  ctx.inject(['conversation', 'locale', 'sessions', 'slots'], scope => {
    const {createElement: h, useLayoutEffect, useRef} = react()

    function Button({input, actions, t, sessionId, turn, itemId}: {
      input: Input; actions: Props['inputActions']; t: Props['t']; sessionId: string; turn: number; itemId?: string
    }) {
      const label = t(itemId ? 'queue' : 'resume')
      const anchor = useRef<HTMLSpanElement>(null)
      useLayoutEffect(() => {
        // The model picker also has aria-busy, but only the primary is a direct child of this row.
        const controls = anchor.current?.closest(`[data-slot="${controlSlot}"]`)?.parentElement
        const row = controls?.parentElement
        const button = row?.querySelector<HTMLButtonElement>(':scope > button[aria-busy="false"]:disabled')
        if (!button) return
        return bindPrimary(button, label, !itemId, async () => {
          if (!itemId) {
            // A stale click must not replace text typed after this render.
            if (actions.insertText(label, {start: 0, end: input.draft.length, draftRev: input.draftRev})) actions.submit()
            return
          }
          try {
            const response = await fetch(new URL(queuePath.slice(1), document.baseURI), {
              method: 'POST', headers: {'Content-Type':'application/json'}, signal: AbortSignal.timeout(12_000),
              body: JSON.stringify({sessionId, turn, itemId}),
            })
            if (!response.ok) throw new Error('Queue not accepted')
          } catch {
            const session = scope.sessions.scope(sessionId)
            if (session) scope.conversation.input.for(session).notify('error', t('failed'))
          }
        })
      }, [actions, input.draftRev, input.draft.length, sessionId, turn, itemId, label, t])
      return h('span', {hidden: true, ref: anchor})
    }

    function Continue(props: Props) {
      const turn = props.useConversation(s => stoppedTurn(s.views.get('chat')?.timeline))
      const sessionId = props.useSession(s => !s.running && !s.removed && s.openState === 'open' &&
        s.subagent === null && s.pendingSubmissions.length === 0 ? s.sessionId : undefined)
      const allowed = props.useAccess('session/prompt')
      const blocked = props.useComposerBlock(block => block !== undefined)
      const itemId = props.useProjection('inbox', inbox => inbox && pendingUserId(inbox['next-step'], inbox['next-turn']))
      const input = props.useInput(s => s.phase === 'plain' && !s.draft.trim() && !s.attachmentIds.length ? s : undefined)
      if (turn === undefined || !sessionId || !allowed || blocked || !input || (!itemId && input.queue.length)) return null
      return h(Button, {key: sessionId, input, actions: props.inputActions, t: props.t, sessionId, turn, itemId})
    }

    scope.effect(() => scope.locale.register(id, continueLabels), id + '-locale')
    scope.effect(() => scope.slots.inject(controlSlot, () => scope.slots.register({
      name: controlSlot, id, locale: id,
      inject: sessionId => ({hooks: {composerBlock: scope.conversation.blocks.storeFor(sessionId)}}),
    }, Continue)), id)
  })
}
