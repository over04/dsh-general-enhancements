import { mountToolInterrupt } from './tool-interrupt.js'
import { mountToolDeadline } from './tool-deadline.js'
import { mountModelWire } from '../model/model-wire.js'
import type {EffectScope, HostScope} from './contracts.js'

interface PluginContext {
  inject(services: ['connection', 'tools'], use: (scope: HostScope & EffectScope) => void): void
  inject(services: ['connection'], use: (scope: Parameters<typeof mountModelWire>[0] & EffectScope) => void): void
}

export const name = 'dsh-general-enhancements'
export function apply(ctx: PluginContext) {
  ctx.inject(['connection', 'tools'], scope => {
    scope.effect(() => mountToolDeadline(scope), 'dsh-general-tool-deadline')
    scope.effect(() => mountToolInterrupt(scope), 'dsh-general-tool-interrupt')
  })
  ctx.inject(['connection'], scope => {
    scope.effect(() => mountModelWire(scope), 'dsh-general-model-wire')
  })
}
