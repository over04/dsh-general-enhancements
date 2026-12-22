import {object, validId, type HostConnection} from '../../shared/host.js'
import {pendingUserId, queuePath, type PendingMessage} from './stopped.js'

interface Agent {
  readonly status: string
  readonly inbox: {nextStep: readonly PendingMessage[]; nextTurn: readonly PendingMessage[]}
  readonly phase?: {kind: string; lastTurn?: number}
  wakeDriver?(): void
}
export interface QueueScope {
  connection: HostConnection
  sessionController: {resolveAgent(id: string): Promise<{agent?: Agent}>}
}

// DSH 0.2/0.3 expose only send-with-new-input publicly. Isolate the standard
// loop adapter here: waking it directly preserves FIFO, receipts and attachments.
export function mountQueuedSend({connection, sessionController}: QueueScope) {
  return connection.fetch.register({
    path: queuePath, methods: ['POST'], requestBody: 'buffered',
    async fetch(request) {
      if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return new Response(null, {status: 415})
      const data: unknown = await request.json().catch(() => undefined)
      if (!object(data) || !validId(data.sessionId) || !validId(data.itemId) || !Number.isSafeInteger(data.turn)) {
        return new Response(null, {status: 400})
      }
      const {agent} = await sessionController.resolveAgent(data.sessionId)
      if (!agent || typeof agent.wakeDriver !== 'function' || !agent.phase) return new Response(null, {status: 503})
      // No await between the stale-click checks and the synchronous transition to running.
      if (request.signal.aborted || agent.status !== 'idle' || agent.phase.kind !== 'idle' || agent.phase.lastTurn !== data.turn ||
          pendingUserId(agent.inbox.nextStep, agent.inbox.nextTurn) !== data.itemId) {
        return new Response(null, {status: 409})
      }
      agent.wakeDriver()
      return new Response(null, {status: 204})
    },
  })
}
