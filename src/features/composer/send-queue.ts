import {randomUUID} from 'node:crypto'
import {object, validId, type HostConnection} from '../../shared/host.js'
import {isManualStop, pendingUserId, queuePath, resumeIdPrefix, resumePath, type PendingMessage} from './stopped.js'

interface SessionEvent {type: string; seq: number; data: unknown}
interface Session {
  readonly seq: number
  readEvents?(from: number, to: number): Promise<readonly SessionEvent[]>
  eventAt?(seq: number): SessionEvent | undefined
}
interface Agent {
  readonly session: Session
  readonly status: string
  readonly inbox: {nextStep: readonly PendingMessage[]; nextTurn: readonly PendingMessage[]}
  readonly phase?: {kind: string; lastTurn?: number}
  wake?(): void
  wakeDriver?(): void
  followup(message: {id: string; role: 'user'; content: []; source: {kind: 'manual-resume'}}): void
}
export interface QueueScope {
  connection: HostConnection
  sessionController: {resolveAgent(id: string): Promise<{agent?: Agent}>}
}

// Read just the claimed boundary. DSH 0.2 has only the synchronous event reader.
async function stoppedAt(session: Session, turn: number, seq: number) {
  if (seq < 0 || seq >= session.seq) return false
  const end = session.readEvents ? (await session.readEvents(seq, seq + 1))[0] : session.eventAt?.(seq)
  return end?.type === 'turn/end' && end.seq === seq && isManualStop(end, turn)
}

export function mountStoppedAction({connection, sessionController}: QueueScope, action: 'queue' | 'resume') {
  const queued = action === 'queue'
  return connection.fetch.register({
    path: queued ? queuePath : resumePath, methods: ['POST'], requestBody: 'buffered',
    async fetch(request) {
      if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return new Response(null, {status: 415})
      const data: unknown = await request.json().catch(() => undefined)
      if (!object(data) || !validId(data.sessionId) || typeof data.turn !== 'number' || !Number.isSafeInteger(data.turn) ||
          (queued ? !validId(data.itemId) : !Number.isSafeInteger(data.endSeq))) {
        return new Response(null, {status: 400})
      }
      const {agent} = await sessionController.resolveAgent(data.sessionId)
      if (!agent?.phase) return new Response(null, {status: 503})
      if (!queued && (typeof data.endSeq !== 'number' || !await stoppedAt(agent.session, data.turn, data.endSeq))) {
        return new Response(null, {status: 409})
      }
      // No await between the stale-click checks and the synchronous transition to running.
      const {nextStep, nextTurn} = agent.inbox
      if (request.signal.aborted || agent.status !== 'idle' || agent.phase.kind !== 'idle' || agent.phase.lastTurn !== data.turn ||
          pendingUserId(nextStep, nextTurn) !== (queued ? data.itemId : undefined)) {
        return new Response(null, {status: 409})
      }
      if (!queued && !nextTurn.length) {
        // The loop needs one input to start a step. Empty content is omitted from model requests.
        if (typeof agent.followup !== 'function') return new Response(null, {status: 503})
        agent.followup({id: resumeIdPrefix + randomUUID(), role: 'user', content: [], source: {kind: 'manual-resume'}})
      } else {
        // Stop before step/start can put our receipt back. Reuse it instead of adding a second turn.
        if (!queued && (nextTurn[0]?.source?.kind !== 'manual-resume' || !nextTurn[0].id.startsWith(resumeIdPrefix))) {
          return new Response(null, {status: 409})
        }
        const wake = agent.wake ?? agent.wakeDriver
        if (typeof wake !== 'function') return new Response(null, {status: 503})
        wake.call(agent)
      }
      return new Response(null, {status: 204})
    },
  })
}
