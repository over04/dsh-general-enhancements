// Generated from TypeScript by npm run build.
import { mountToolInterrupt } from "./tool-interrupt.js";
import { mountToolDeadline } from "./tool-deadline.js";
import { mountModelWire } from "./model-wire.js";
export const name = "dsh-general-enhancements";
export function apply(ctx) {
  ctx.inject(["connection", "tools"], (scope) => {
    scope.effect(() => mountToolDeadline(scope), "dsh-general-tool-deadline");
    scope.effect(() => mountToolInterrupt(scope), "dsh-general-tool-interrupt");
  });
  ctx.inject(["connection"], (scope) => {
    scope.effect(() => mountModelWire(scope), "dsh-general-model-wire");
  });
}
