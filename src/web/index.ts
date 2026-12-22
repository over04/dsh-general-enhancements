import {mountComposer} from '../features/composer/web.js'
import {mountContinue, type ContinueContext, type ContinueReact} from '../features/composer/continue.js'
import {mountPageRefresh} from '../features/page-refresh/web.js'
import {mountModelMetrics} from '../features/model-metrics/web.js'
import {mountInterruptControls} from '../features/tools/interrupt-web.js'
import {mountPluginUpdates, type UpdateContext, type UpdateReact, type Portal, type Primitives} from '../features/plugin-updates/web.js'
import {mountSteeringDock, type SlotService, type ReactApi} from '../features/steering-dock/web.js'
declare global {
  interface DshBrowserModules {
    react: ReactApi & UpdateReact & ContinueReact
    'react-dom': {createPortal: Portal}
    '@deepseek-ai/dsh-client-ui-primitives': Primitives
    '@deepseek-ai/dsh-client-ui-primitives/client': Primitives
  }
}

type Cleanup = () => void
type Effect = () => void | Cleanup
interface Scope {effect(effect: Effect, label: string): void}
type PluginContext = Scope & {
  inject: {
    (uses: ['slots'], callback: (scope: Scope & {slots: SlotService}) => void): void
    (uses: ['sessions'], callback: (scope: Scope & {sessions: DshToolSessions}) => void): void
  }
} & UpdateContext & ContinueContext
window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  factory(require) {
    return { apply(ctx: PluginContext) {
      mountPluginUpdates(ctx, () => require('react'), () => require('react-dom').createPortal, () => {
        try { return require('@deepseek-ai/dsh-client-ui-primitives') }
        catch { return require('@deepseek-ai/dsh-client-ui-primitives/client') }
      })
      ctx.effect(mountComposer, 'dsh-general-enhancements')
      mountContinue(ctx, () => require('react'), () => require('react-dom').createPortal)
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
          for (const path of ['./client.toolpreview.js','./client.toolduration.js','./client.toolgroup.js'] as const) {
            void require.async(path).then(({mount}) => {
              if (!disposed) cleanups.push(mount(scope.sessions))
            }).catch(() => { /* Keep native rows when a decoration fails to load. */ })
          }
          return () => {
            disposed = true
            for (const release of cleanups.reverse()) release()
          }
        }, 'dsh-general-tool-presentation')
      })
    } }
  }
})
