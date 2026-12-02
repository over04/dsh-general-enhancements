import { mountModelWire } from './model-wire.js'

export const name = 'dsh-general-enhancements'
export function apply(ctx) {
  ctx.inject(['connection'], scope => {
    scope.effect(() => mountModelWire(scope), 'dsh-general-model-wire')
  })
}
