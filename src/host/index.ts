import { mountToolInterrupt } from '../features/tools/tool-interrupt.js'
import { mountToolDeadline } from '../features/tools/tool-deadline.js'
import { mountModelWire } from '../features/model-metrics/model-wire.js'
import {mountStoppedAction, type QueueScope} from '../features/composer/send-queue.js'
import {mountBulkUpdatesHost, type BulkHostContext} from '../features/plugin-updates/host.js'
import type {EffectScope, HostScope} from '../shared/host.js'

type PluginContext = BulkHostContext & {
  inject(services: ['connection', 'sessionController'], use: (scope: QueueScope & EffectScope) => void): void
  inject(services: ['connection', 'tools'], use: (scope: HostScope & EffectScope) => void): void
  inject(services: ['connection'], use: (scope: Parameters<typeof mountModelWire>[0] & EffectScope) => void): void
}

export const name = 'dsh-general-enhancements'
export function apply(ctx: PluginContext) {
  mountBulkUpdatesHost(ctx)
  ctx.inject(['connection', 'sessionController'], scope => {
    scope.effect(() => mountStoppedAction(scope, 'queue'), 'dsh-general-send-queue')
    scope.effect(() => mountStoppedAction(scope, 'resume'), 'dsh-general-resume')
  })
  ctx.inject(['connection', 'tools'], scope => {
    scope.effect(() => mountToolDeadline(scope), 'dsh-general-tool-deadline')
    scope.effect(() => mountToolInterrupt(scope), 'dsh-general-tool-interrupt')
  })
  ctx.inject(['connection'], scope => {
    scope.effect(() => mountModelWire(scope), 'dsh-general-model-wire')
  })
}
