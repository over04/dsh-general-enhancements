export const queuePath = '/api/dsh-general-enhancements/send-queue'
export const resumePath = '/api/dsh-general-enhancements/resume'
export const resumeIdPrefix = 'dsh-general-manual-resume:'

export interface PendingMessage {id: string; source?: {kind?: string}}
export interface TurnEnd {
  seq: number
  data: {turn: number; reason: {kind: string; reason?: {kind: string}}}
}
export interface Timeline {
  turnOrder: readonly number[]
  turns: ReadonlyMap<number, {end?: TurnEnd}>
}

export function isManualStop(end: {data: unknown}, turn: number) {
  const {data} = end
  if (!data || typeof data !== 'object' || !('turn' in data) || data.turn !== turn || !('reason' in data)) return false
  const {reason} = data
  if (!reason || typeof reason !== 'object' || !('kind' in reason) || reason.kind !== 'aborted' || !('reason' in reason)) return false
  const cause = reason.reason
  return cause !== null && typeof cause === 'object' && 'kind' in cause && cause.kind === 'user'
}

// Return the durable end event so a click can identify the exact stop, also after reload.
export function stoppedTurn(timeline?: Timeline) {
  const turn = timeline?.turnOrder.at(-1)
  if (turn === undefined) return undefined
  const end = timeline?.turns.get(turn)?.end
  return end && isManualStop(end, turn) ? end : undefined
}

// The driver claims steering first. Injected context alone must never start a turn.
export function pendingUserId(steps: readonly PendingMessage[], turns: readonly PendingMessage[]) {
  const human = (message: PendingMessage) => message.source?.kind === 'user'
  return (steps.find(human) ?? turns.find(human))?.id
}
