export const queuePath = '/api/dsh-general-enhancements/send-queue'

export interface PendingMessage {id: string; source?: {kind?: string}}
export interface Timeline {
  turnOrder: readonly number[]
  turns: ReadonlyMap<number, {end?: {data: {reason: {kind: string; reason?: {kind: string}}}}}>
}

// Only the latest turn counts, including when reopening a conversation from history.
export function stoppedTurn(timeline?: Timeline) {
  const turn = timeline?.turnOrder.at(-1)
  const reason = turn === undefined ? undefined : timeline?.turns.get(turn)?.end?.data.reason
  return reason?.kind === 'aborted' && reason.reason?.kind === 'user' ? turn : undefined
}

// The driver claims steering first. Injected context alone must never start a turn.
export function pendingUserId(steps: readonly PendingMessage[], turns: readonly PendingMessage[]) {
  const human = (message: PendingMessage) => message.source?.kind === 'user'
  return (steps.find(human) ?? turns.find(human))?.id
}
