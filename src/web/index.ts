import {mountComposer} from '../features/composer/web.js'
import {mountPageRefresh} from '../features/page-refresh/web.js'
import {mountModelMetrics} from '../features/model-metrics/web.js'
import {mountInterruptControls} from '../features/tools/interrupt-web.js'
import {mountPluginUpdates, type UpdateContext, type UpdateReact, type Portal} from '../features/plugin-updates/web.js'
import {mountSteeringDock, type SlotService, type ReactApi} from '../features/steering-dock/web.js'
declare global {
  interface DshBrowserModules {
    react: ReactApi & UpdateReact
    'react-dom': {createPortal: Portal}
    '@deepseek-ai/dsh-client-ui-primitives': unknown
    '@deepseek-ai/dsh-client-ui-primitives/client': unknown
  }
}

type Cleanup = () => void
type Effect = () => void | Cleanup
interface Scope {effect(effect: Effect, label: string): void}
interface PluginContext extends Scope {
  inject: UpdateContext['inject'] & {
    (uses: ['slots'], callback: (scope: Scope & {slots: SlotService}) => void): void
    (uses: ['sessions'], callback: (scope: Scope & {sessions: DshToolSessions}) => void): void
  }
}
window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  factory(require) {
    return { apply(ctx: PluginContext) {
      mountPluginUpdates(ctx, () => require('react'), () => require('react-dom').createPortal, () => {
        try { return require('@deepseek-ai/dsh-client-ui-primitives') }
        catch { return require('@deepseek-ai/dsh-client-ui-primitives/client') }
      })
      ctx.effect(mountComposer, 'dsh-general-enhancements')
      ctx.effect(mountPageRefresh, 'dsh-general-page-refresh')
      ctx.effect(mountInterruptControls, 'dsh-general-tool-interrupt-controls')
      ctx.inject(['slots'], scope => {
        scope.effect(() => mountSteeringDock(scope.slots, require('react')), 'dsh-general-merged-queue')
      })
      ctx.inject(['sessions'], scope => {
        scope.effect(() => mountModelMetrics(scope.sessions), 'dsh-general-model-metrics')
        scope.effect(() => {
          let disposed = false
          const cleanups: Array<() => void> = []
          const streams = [
            require.async('./client.toolpreview.js'),
            require.async('./client.toolduration.js'),
            require.async('./client.toolgroup.js'),
          ]
          for (const stream of streams) void stream.then(({mount}) => {
            if (disposed || typeof mount !== 'function') return
            const release = mount(scope.sessions)
            if (typeof release === 'function') cleanups.push(release)
          }).catch(() => { /* Native tool rows remain usable if a decoration cannot load. */ })
          return () => {
            disposed = true
            for (const release of cleanups.reverse()) release()
          }
        }, 'dsh-general-tool-presentation')
      })
    } }
  }
})
