// Generated from TypeScript by npm run build.
"use strict";
(() => {
  // src/client/features/composer.ts
  var cardSelector = "[data-composer-card]";
  var editorSelector = '[data-composer-input][contenteditable="true"]';
  var marker = "data-dsh-general-composer";
  var expanded = "data-dsh-general-expanded";
  var heading = "data-dsh-general-composer-heading";
  var saveMarker = "data-dsh-general-composer-save";
  var overlay = "div[data-composer-overlay]";
  var vars = ["height", "width", "x", "y"];
  var styleText = `
  /* In a touch chat, keep the whole native composer seat at the scrollport
     floor even when a collapsed turn would place its normal-flow box higher.
     No viewport event writes or scroll position changes are needed. */
  @media (pointer: coarse) {
    [data-conversation-content][data-content-phase="active"]
      [data-conversation-scroll]:not(:has([data-conversation-composer-overlay])) > [data-composer-seat] {
      inset-block-start: calc(100% - var(--dsh-composer-height, 100%));
    }
  }
  [${marker}] {
    appearance: none; position: absolute; inset-block-start: 2px; inset-inline-end: 6px;
    display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 0;
    border-radius: var(--dsw-radius-md, 8px); background: transparent;
    color: var(--dsw-alias-label-secondary, CanvasText); cursor: pointer; touch-action: manipulation;
  }
  [${marker}][hidden], [${heading}][hidden], [${saveMarker}][hidden] { display: none; }
  [${marker}]:hover { color: var(--dsw-alias-label-primary, CanvasText); background: var(--dsw-alias-interactive-bg-hover, ButtonFace); }
  [${marker}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  ${cardSelector}:has(> [${marker}]:not([hidden])):not([${expanded}]) [data-input-scroll] { padding-inline-end: 40px; }
  ${cardSelector}[${expanded}] {
    position: fixed;
    display: grid !important; grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
    box-sizing: border-box; inset: auto;
    left: calc(var(--dsh-general-x, 0px) + var(--dsh-general-width, 100vw) / 2);
    top: calc(var(--dsh-general-y, 0px) + var(--dsh-general-height, 100dvh) / 2);
    transform: translate(-50%, -50%);
    width: min(calc(var(--dsh-general-width, 100vw) - 24px), 48rem);
    --dsh-general-panel-height: min(calc(var(--dsh-general-height, 100dvh) - 24px), 38rem);
    height: var(--dsh-general-panel-height);
    max-width: none; max-height: none; margin: 0; padding: 46px 0 64px;
    background: var(--dsw-specific-input-major, Canvas);
    color: var(--dsw-alias-label-primary, CanvasText);
    border: 1px solid var(--dsw-alias-border-l2, transparent);
    overflow: visible; z-index: 10000;
  }
  ${cardSelector}[${expanded}]::backdrop { background: rgb(20 22 28 / 36%); }
  ${cardSelector}[${expanded}] > :not([data-input-scroll], [${heading}], [${saveMarker}], ${overlay}) { display: none !important; }
  ${cardSelector}[${expanded}] > ${overlay} {
    position: relative; inset: auto; grid-area: 2 / 1; height: auto; min-height: 0;
    margin-inline: 8px;
  }
  ${cardSelector}[${expanded}] > ${overlay}:not(:has([data-trigger-menu], [role="dialog"])) { display: none; }
  ${cardSelector}[${expanded}] > ${overlay} :is([data-trigger-menu], [role="dialog"]) {
    position: relative; inset: auto;
    max-height: max(0px, min(240px, calc(var(--dsh-general-panel-height) * .45),
                calc(var(--dsh-general-panel-height) - 186px))) !important;
  }
  ${cardSelector}[${expanded}] > [data-input-scroll] { grid-area: 1 / 1; }
  [${saveMarker}] {
    appearance: none; position: absolute; inset: auto 12px 12px auto; min-height: 44px;
    margin: 0; padding: 0 18px; border: 0;
    border-radius: var(--dsw-radius-md, 8px); cursor: pointer; touch-action: manipulation;
    font: 600 14px/1.2 system-ui;
    background: var(--dsw-alias-state-business-primary, #356ae6); color: white;
  }
  [${saveMarker}]:focus-visible { outline: 2px solid var(--dsw-alias-label-primary, currentColor); outline-offset: 2px; }
  ${cardSelector}[${expanded}] [data-input-scroll] {
    box-sizing: border-box; height: 100%; max-height: 100%; min-height: 0;
    overflow-y: auto; overscroll-behavior: contain;
  }
  ${cardSelector}[${expanded}] [data-input-scroll] > div,
  ${cardSelector}[${expanded}] [data-composer-input] { min-height: 100%; }
  [${heading}] {
    position: absolute; inset: 0 0 auto; height: 40px; padding-inline: 14px;
    display: flex; align-items: center; border-bottom: 1px solid var(--dsw-alias-border-l2, transparent);
    font: 600 13px/1.25 system-ui; pointer-events: none;
  }
  @media (pointer: coarse) {
    [${marker}] { width: 44px; height: 44px; }
    ${cardSelector}[${expanded}] {
      width: calc(var(--dsh-general-width, 100vw) - 16px);
      --dsh-general-panel-height: min(calc(var(--dsh-general-height, 100dvh) - 24px),
                  clamp(18rem, calc(var(--dsh-general-height, 100dvh) * .66), 30rem));
    }
    ${cardSelector}:has(> [${marker}]:not([hidden])):not([${expanded}]) [data-input-scroll] { padding-inline-end: 50px; }
  }
`;
  var openIcon = "M13 5h6v6m0-6-8 8M7 7H5v12h12v-2";
  function mountComposer() {
    const entries = /* @__PURE__ */ new Map();
    const style = document.createElement("style");
    style.textContent = styleText;
    document.head.append(style);
    const viewport = window.visualViewport;
    let frame = null;
    let closeActive;
    function attach(card, editor) {
      const controller = new AbortController();
      const options = { signal: controller.signal };
      const capture = { ...options, capture: true };
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute(marker, "");
      button.setAttribute("data-composer-overlay", "");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", "17");
      svg.setAttribute("height", "17");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      for (const [key, value] of Object.entries({ fill: "none", stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round", "stroke-linejoin": "round" })) path.setAttribute(key, value);
      path.setAttribute("d", openIcon);
      svg.append(path);
      button.append(svg);
      const title = document.createElement("div");
      title.setAttribute(heading, "");
      title.setAttribute("aria-hidden", "true");
      title.hidden = true;
      const save = document.createElement("button");
      save.type = "button";
      save.setAttribute(saveMarker, "");
      save.setAttribute("data-composer-overlay", "");
      save.hidden = true;
      const geometry = () => ({
        width: viewport?.width || window.innerWidth,
        height: viewport?.height || window.innerHeight,
        x: viewport?.offsetLeft || 0,
        y: viewport?.offsetTop || 0
      });
      const saved = /* @__PURE__ */ new Map();
      function setAttribute(node, name, value) {
        if (!saved.has(name)) saved.set(name, [node, node.getAttribute(name)]);
        node.setAttribute(name, value);
      }
      let open = false;
      let composing = false;
      let justComposed = 0;
      function updateViewport() {
        if (!open) return;
        const box = geometry();
        for (const v of vars) card.style.setProperty("--dsh-general-" + v, box[v] + "px");
      }
      function paint() {
        const zh = (document.documentElement.lang || navigator.language).toLowerCase().startsWith("zh");
        const name = zh ? "编辑消息" : "Edit message";
        const label = zh ? "展开编辑" : "Expand editor";
        title.textContent = name;
        title.hidden = !open;
        save.textContent = zh ? "保存" : "Save";
        save.hidden = !open;
        button.hidden = open || !editor.matches(editorSelector);
        button.setAttribute("aria-label", label);
        button.title = label;
        button.setAttribute("aria-expanded", String(open));
        button.setAttribute("aria-haspopup", "dialog");
        if (open) card.setAttribute("aria-label", name);
      }
      function close(restoreFocus = true) {
        if (!open) return;
        open = false;
        if (closeActive === close) closeActive = void 0;
        if (typeof card.hidePopover === "function" && card.matches(":popover-open")) card.hidePopover();
        for (const [name, [node, value]] of saved) {
          if (value === null) node.removeAttribute(name);
          else node.setAttribute(name, value);
        }
        saved.clear();
        card.removeAttribute(expanded);
        for (const v of vars) card.style.removeProperty("--dsh-general-" + v);
        paint();
        if (restoreFocus && card.isConnected && !button.hidden) button.focus({ preventScroll: true });
      }
      function show() {
        if (open || card.hasAttribute("popover")) return;
        closeActive?.(false);
        open = true;
        closeActive = close;
        card.setAttribute(expanded, "");
        setAttribute(card, "role", "dialog");
        setAttribute(card, "aria-label", "");
        setAttribute(editor, "enterkeyhint", "enter");
        updateViewport();
        paint();
        if (typeof card.showPopover === "function") {
          try {
            setAttribute(card, "popover", "manual");
            card.showPopover();
          } catch {
            card.removeAttribute("popover");
          }
        }
        editor.focus({ preventScroll: true });
      }
      const isComposing = (event) => event.isComposing || "keyCode" in event && event.keyCode === 229 || composing || performance.now() < justComposed;
      editor.addEventListener("compositionstart", () => {
        composing = true;
      }, capture);
      editor.addEventListener("compositionend", () => {
        composing = false;
        justComposed = performance.now() + 80;
      }, capture);
      editor.addEventListener("blur", () => {
        composing = false;
      }, options);
      function handleEnter(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (editor.getAttribute("contenteditable") !== "true") return;
        if (!("ctrlKey" in event) || !event.ctrlKey && !event.metaKey && !event.altKey) {
          const option = card.querySelector(overlay + ' [data-trigger-menu] [role="option"][aria-selected="true"]');
          if (option instanceof HTMLElement && option.getClientRects().length > 0) {
            option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
            return;
          }
        }
        editor.dispatchEvent(new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          composed: true,
          inputType: "insertLineBreak"
        }));
      }
      editor.addEventListener("keydown", (event) => {
        if (!open || event.target !== editor || event.key !== "Enter" || event.shiftKey || isComposing(event)) return;
        handleEnter(event);
      }, capture);
      editor.addEventListener("beforeinput", (event) => {
        if (!open || event.target !== editor || event.inputType !== "insertParagraph" || isComposing(event)) return;
        handleEnter(event);
      }, capture);
      viewport?.addEventListener("resize", updateViewport, options);
      viewport?.addEventListener("scroll", updateViewport, options);
      window.addEventListener("resize", updateViewport, options);
      card.addEventListener("keydown", (event) => {
        if (!open || event.key !== "Escape" || event.defaultPrevented || isComposing(event)) return;
        event.preventDefault();
        close();
      }, options);
      function bindButton(control, activate) {
        const keepEditing = (event) => {
          if (document.activeElement === editor) event.preventDefault();
        };
        control.addEventListener("pointerdown", keepEditing, options);
        control.addEventListener("mousedown", keepEditing, options);
        let touch;
        control.addEventListener("touchstart", (event) => {
          touch = event.touches.length === 1 ? event.changedTouches[0] : void 0;
        }, { ...options, passive: true });
        control.addEventListener("touchcancel", () => {
          touch = void 0;
        }, options);
        control.addEventListener("touchend", (event) => {
          const start = touch;
          touch = void 0;
          if (!start || control.hidden || !event.cancelable) return;
          const end = Array.from(event.changedTouches).find((finger) => finger.identifier === start.identifier);
          if (!end || Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 12) return;
          event.preventDefault();
          activate();
        }, { ...options, passive: false });
        control.addEventListener("click", () => {
          if (!control.hidden) activate();
        }, options);
      }
      bindButton(button, show);
      bindButton(save, () => close());
      paint();
      card.append(title, button, save);
      return { editor, button, paint, release() {
        close(false);
        controller.abort();
        title.remove();
        button.remove();
        save.remove();
      } };
    }
    function reconcile() {
      for (const [card, entry] of entries) {
        const current = card.querySelector("[data-composer-input]");
        if (!card.isConnected || entry.editor !== current || !entry.button.isConnected) {
          entry.release();
          entries.delete(card);
        } else {
          entry.paint();
        }
      }
      for (const card of document.querySelectorAll(cardSelector)) {
        const editor = card.querySelector(editorSelector);
        if (editor && !entries.has(card) && card.querySelector("[data-input-scroll]"))
          entries.set(card, attach(card, editor));
      }
    }
    const observer = new MutationObserver((records) => {
      if (frame !== null || !records.some((record) => record.type === "attributes" && (record.target === document.documentElement || record.target instanceof Element && record.target.matches("[data-composer-input]")) || [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element && (node.matches(cardSelector + ", [data-composer-input], [" + marker + "]") || node.querySelector(cardSelector + ", [data-composer-input]"))))) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        reconcile();
      });
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["lang", "contenteditable"] });
    reconcile();
    return () => {
      observer.disconnect();
      if (frame !== null) window.cancelAnimationFrame(frame);
      for (const entry of entries.values()) entry.release();
      entries.clear();
      style.remove();
    };
  }

  // src/client/features/page-refresh.ts
  function mountPageRefresh() {
    const selector = "[data-sidebar-toggle]";
    const key = "data-dsh-general-page-refresh";
    const style = document.createElement("style");
    style.textContent = `
    [${key}] {
      appearance: none; box-sizing: border-box; display: inline-grid; place-items: center;
      flex: 0 0 auto; inline-size: 28px; block-size: 28px; padding: 0; border: 0;
      border-radius: var(--dsw-radius-sm, 6px); background: transparent;
      color: var(--dsw-alias-label-secondary, CanvasText); cursor: pointer;
      touch-action: manipulation; -webkit-app-region: no-drag;
    }
    [${key}]:hover, [${key}]:active {
      background: var(--dsw-alias-interactive-bg-hover, ButtonFace);
      color: var(--dsw-alias-label-primary, CanvasText);
    }
    [${key}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
    @media (pointer: coarse) { [${key}] { inline-size: 36px; block-size: 36px; } }
  `;
    document.head.append(style);
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute(key, "");
    const ns = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(ns, "svg");
    for (const [name, value] of Object.entries({
      width: "17",
      height: "17",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true"
    })) icon.setAttribute(name, value);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M20 4v6h-6m5.3-.2a7.5 7.5 0 1 0 .2 4.2");
    icon.append(path);
    button.append(icon);
    button.addEventListener("click", () => window.location.reload());
    const visible = (node) => !node.closest('[hidden], [inert], [aria-hidden="true"]') && node.getClientRects().length > 0 && getComputedStyle(node).visibility === "visible";
    const find = (query) => Array.from(document.querySelectorAll(query)).find(visible);
    let frame = null;
    function paint() {
      frame = null;
      const lang = document.documentElement.lang || navigator.language;
      const label = /^zh\b/i.test(lang) ? "刷新页面" : "Refresh page";
      button.setAttribute("aria-label", label);
      button.title = label;
      const toggle = find(selector + ":not([data-sidebar-collapsed] *)");
      if (!toggle) button.remove();
      else if (button.nextElementSibling !== toggle) toggle.before(button);
    }
    function schedule() {
      if (frame === null) frame = window.requestAnimationFrame(paint);
    }
    const observer = new MutationObserver((records) => {
      if (records.some((record) => record.type === "attributes" || [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element && (node.matches(selector) || node.querySelector(selector))))) schedule();
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["inert", "hidden", "aria-hidden", "lang", "data-sidebar-collapsed"]
    });
    window.addEventListener("resize", schedule, { passive: true });
    paint();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      if (frame !== null) window.cancelAnimationFrame(frame);
      button.remove();
      style.remove();
    };
  }

  // src/client/features/model-metrics.ts
  function isRecord(value) {
    return typeof value === "object" && value !== null;
  }
  function readMetrics(raw) {
    if (!isRecord(raw)) return { samples: [] };
    const samples = [];
    if (Array.isArray(raw.samples)) for (const item of raw.samples) {
      if (!isRecord(item) || typeof item.id !== "number" || typeof item.bytes !== "number" || !Number.isSafeInteger(item.id) || !Number.isSafeInteger(item.bytes) || item.bytes < 1) continue;
      samples.push({ id: item.id, bytes: item.bytes, ended: item.ended === true });
    }
    const value = raw.tokens;
    if (!isRecord(value) || typeof value.attempt !== "string" || typeof value.reasoning !== "number" || !Number.isSafeInteger(value.reasoning) || typeof value.text !== "number" || !Number.isSafeInteger(value.text)) return { samples };
    const tools = [];
    if (Array.isArray(value.tools)) for (const item of value.tools) {
      if (isRecord(item) && typeof item.call === "string" && typeof item.count === "number" && Number.isSafeInteger(item.count) && item.count > 0) tools.push({ call: item.call, count: item.count });
    }
    return { samples, tokens: {
      attempt: value.attempt,
      reasoning: value.reasoning,
      text: value.text,
      tools,
      finished: value.finished === true,
      profile: typeof value.profile === "string" ? value.profile : void 0
    } };
  }
  function mountModelMetrics(sessions) {
    const marker2 = "data-dsh-general-request-bytes";
    const tokenMarker = "data-dsh-general-output-tokens";
    const assistantSelector = '[data-chat-flow-kind="assistant-step"][data-chat-node-key]';
    const outputBySession = /* @__PURE__ */ new Map();
    const callSelector = "[data-chat-call-id]";
    const chatSelector = "[data-conversation-content][data-conversation-session]";
    const thinkHeader = '[data-variant="think"] [data-disclosure-header]';
    const metaSelector = "[data-dsh-general-request-meta]";
    const byteSelector = "[" + marker2 + "]";
    const records = /* @__PURE__ */ new Map();
    const metersBySession = /* @__PURE__ */ new Map();
    const style = document.createElement("style");
    style.textContent = `
    [${marker2}], [${tokenMarker}] {
      flex: none; min-width: 0;
      font: 400 .75rem/1.2 var(--dsw-font-family, system-ui);
      font-variant-numeric: tabular-nums; white-space: nowrap; text-align: end;
      color: var(--dsw-alias-label-secondary, #707770); pointer-events: none;
    }
    [${marker2}] { order: 1; inline-size: 11ch; max-inline-size: 38%; overflow: hidden; text-overflow: ellipsis; }
    ${metaSelector} {
      display: flex; justify-content: flex-end; align-items: center; gap: 6px;
      margin: 0 0 4px;
    }
    [data-dsh-general-request-meta] > [${marker2}] { inline-size: auto; }
    [data-disclosure-header]:has(> [${marker2}], > [${tokenMarker}="reasoning"]) > [data-disclosure-row] {
      flex: 1 1 0; min-inline-size: 0;
    }
    [data-disclosure-header] > :is([${marker2}], [${tokenMarker}="reasoning"], [${tokenMarker}="tool"]),
    [data-sample] > [${tokenMarker}="tool"] { margin-inline-start: 8px; }
    [data-disclosure-header]:has(> [${tokenMarker}="tool"]) > [data-disclosure-row] {
      flex: 1 1 0; min-inline-size: 0;
    }
    [${tokenMarker}="tool"] { order: 1; }
    [${marker2}="live"] { animation: dsh-general-bytes-breathe 2.4s ease-in-out infinite; }
    @keyframes dsh-general-bytes-breathe {
      0%, 100% { opacity: .6; }
      50% { opacity: 1; }
    }
    @media (prefers-reduced-motion: reduce) {
      [${marker2}="live"] { animation: none; }
    }
  `;
    document.head.append(style);
    let animation = null;
    let dead = false;
    let mountedLabels = /* @__PURE__ */ new Set();
    const visible = (node) => !node.closest(
      '[hidden], [inert], [aria-hidden="true"], [data-turn-process-hidden="true"], [data-turn-process-inline="true"], [data-chat-motion="collapse"]'
    ) && node.getClientRects().length > 0 && getComputedStyle(node).visibility === "visible";
    const inTranscript = (node, chat) => node.closest(chatSelector) === chat && !node.closest('[data-chat-turn-spacer], [data-turn-tail], [data-chat-flow-kind="turn-tail"], [data-composer-seat]');
    const format = (bytes) => bytes < 1e3 ? Math.floor(bytes) + " B" : (Math.floor(bytes / 100) / 10).toFixed(1) + " KB";
    const stepKey = (turn, step) => "14:assistant-step" + turn + ":" + step;
    function halt(meter) {
      meter.controller?.abort();
      if (meter.timer !== void 0) window.clearTimeout(meter.timer);
      meter.controller = void 0;
      meter.timer = void 0;
    }
    function pausePolling(record) {
      for (const meter of record.meters.values()) {
        if (meter.controller) meter.paused = true;
        halt(meter);
      }
    }
    function startPolling(record, meter) {
      if (meter.controller) return;
      meter.paused = false;
      meter.controller = new AbortController();
      void poll(record, meter, meter.controller);
    }
    function pruneReadings(desired) {
      for (const label of mountedLabels) if (!desired.has(label)) label.remove();
      mountedLabels = desired;
      for (const label of document.querySelectorAll(byteSelector)) {
        if (!desired.has(label)) label.remove();
      }
      document.querySelectorAll(metaSelector + ":empty").forEach((seat) => seat.remove());
    }
    function follow(record, turn, step) {
      const key = stepKey(turn, step);
      let meter = record.meters.get(key);
      if (!meter) {
        meter = { key, turn, step, allow: true, readings: /* @__PURE__ */ new Map() };
        record.meters.set(key, meter);
      }
      if (meter.allow) startPolling(record, meter);
      return meter;
    }
    function rememberTool(record, { turn, step, callId }) {
      if (typeof turn !== "number" || typeof step !== "number" || !callId) return false;
      const meter = record.meters.get(stepKey(turn, step));
      if (!meter || meter.toolId) return false;
      meter.toolId = callId;
      return true;
    }
    function tokenFormat(n) {
      n = Math.max(1, Math.floor(n));
      if (n < 1e3) return String(n);
      const scale = n < 1e6 ? 1e3 : 1e6;
      return (Math.floor(n * 10 / scale) / 10).toFixed(1) + (scale === 1e3 ? "K" : "M");
    }
    function resumeSteps(record) {
      const entries = record.source.getSnapshot().entries;
      for (let i = entries.length - 1; i >= 0; i--) {
        const event = entries[i].event;
        if (event.type === "step/end" || event.type === "turn/end" || event.type === "assistant/message") break;
        if (event.type === "step/start" && typeof event.data.turn === "number" && typeof event.data.step === "number") {
          follow(record, event.data.turn, event.data.step);
          break;
        }
      }
      if ([...record.meters.values()].some((meter) => meter.paused && !meter.toolId)) {
        for (const { event } of entries) if (event.type === "tool/call") rememberTool(record, event.data);
      }
      for (const meter of record.meters.values()) {
        if (!meter.paused) continue;
        meter.nativeEnded ??= performance.now();
        meter.allow = false;
        startPolling(record, meter);
      }
    }
    function settleStep(record, turn, step) {
      if (typeof turn !== "number" || typeof step !== "number" || !Number.isSafeInteger(turn) || !Number.isSafeInteger(step)) return;
      const key = stepKey(turn, step);
      const existing = record.meters.get(key);
      const meter = existing ?? follow(record, turn, step);
      if (!meter.controller && !meter.readings.size && !meter.finalProbe) {
        meter.finalProbe = true;
        meter.allow = true;
        follow(record, turn, step);
      }
      meter.nativeEnded ??= performance.now();
      meter.allow = false;
    }
    function consume(record, change) {
      if (!change) return;
      if (change.kind === "replace") {
        pausePolling(record);
        resumeSteps(record);
        schedule();
        return;
      }
      if (change.kind === "settle-assistant") {
        if (document.hidden) return;
        const event = change.entry?.event;
        if (event?.type === "assistant/message") settleStep(record, event.data.turn, event.data.step);
        for (const meter of record.meters.values()) if (meter.attempt === change.attemptId) {
          meter.nativeEnded ??= performance.now();
          meter.allow = false;
        }
        return;
      }
      if (change.kind !== "append" || document.hidden) return;
      let changed = false;
      for (const { event } of change.entries) {
        const { turn, step } = event.data ?? {};
        if (event.type === "step/start" && typeof turn === "number" && typeof step === "number") follow(record, turn, step);
        if (event.type === "assistant/message") settleStep(record, turn, step);
        if (event.type === "tool/call" && rememberTool(record, event.data)) changed = true;
        if (event.type === "turn/end") {
          for (const meter2 of record.meters.values()) if (meter2.turn === turn) {
            meter2.nativeEnded ??= performance.now();
            meter2.allow = false;
            meter2.stopped = /^(aborted|interrupted)$/.test(event.data.reason?.kind ?? "");
          }
          changed = true;
        }
        if (event.type === "step/end" && typeof turn === "number" && typeof step === "number") {
          const meter2 = record.meters.get(stepKey(turn, step));
          if (meter2) {
            meter2.nativeEnded ??= performance.now();
            meter2.allow = false;
          }
        }
        if (event.type === "llm/retry" && typeof turn === "number" && typeof step === "number") {
          record.output.delete(stepKey(turn, step));
          const meter2 = record.meters.get(stepKey(turn, step));
          if (meter2) {
            meter2.retryOf = meter2.attempt;
            meter2.attempt = void 0;
            meter2.tokenFinished = false;
            meter2.toolId = void 0;
            meter2.allow = true;
            meter2.nativeEnded = void 0;
          }
          follow(record, turn, step);
          changed = true;
        }
        if (event.type !== "assistant/live-chunk" || typeof turn !== "number" || typeof step !== "number") continue;
        const { attemptId, chunk } = event.data;
        const meter = follow(record, turn, step);
        meter.attempt = attemptId;
        if (chunk?.type === "tool-call-delta" && chunk.id) meter.toolId ??= String(chunk.id);
        changed = true;
      }
      if (changed) schedule();
    }
    async function poll(record, meter, controller) {
      if (controller.signal.aborted) return;
      try {
        const url = new URL("api/dsh-general-enhancements/model-wire", document.baseURI);
        url.searchParams.set("session", record.id);
        url.searchParams.set("turn", String(meter.turn));
        url.searchParams.set("step", String(meter.step));
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.status === 403 || response.status === 404) {
          meter.allow = false;
          halt(meter);
          return;
        }
        const result = response.ok ? await response.json() : {};
        if (controller.signal.aborted) return;
        const { samples, tokens } = readMetrics(result);
        if (tokens && tokens.attempt !== meter.retryOf && (meter.attempt === void 0 || tokens.attempt === meter.attempt) && Number.isSafeInteger(tokens.reasoning) && Number.isSafeInteger(tokens.text)) {
          meter.tokenFinished = tokens.finished === true;
          record.output.set(meter.key, { reasoning: tokens.reasoning, text: tokens.text, tools: tokens.tools, profile: tokens.profile });
        }
        for (const sample of samples) {
          if (!Number.isSafeInteger(sample.id) || !Number.isSafeInteger(sample.bytes) || sample.bytes < 1) continue;
          const item = meter.readings.get(sample.id) ?? { id: sample.id, total: 0, shown: 0 };
          if (sample.bytes < item.total) continue;
          item.total = sample.bytes;
          item.ended = sample.ended;
          meter.readings.set(sample.id, item);
        }
        schedule();
      } catch {
      }
      if (controller.signal.aborted) return;
      if (meter.nativeEnded !== void 0) {
        const elapsed = performance.now() - meter.nativeEnded;
        if (elapsed > 8e3 || meter.tokenFinished && (elapsed > 2500 || meter.readings.size && [...meter.readings.values()].every((item) => item.ended))) {
          halt(meter);
          return;
        }
      }
      if (!controller.signal.aborted) meter.timer = window.setTimeout(() => poll(record, meter, controller), meter.readings.size ? 180 : 100);
    }
    function paint(call, label, now) {
      const dt = call.paintedAt === void 0 ? 0 : Math.min(24, Math.max(0, now - call.paintedAt));
      call.paintedAt = now;
      const remaining = call.total - call.shown;
      if (remaining > 0 && dt > 0) {
        const visualUnit = call.shown < 1e3 ? 1 : 100;
        const change = Math.max(remaining * -Math.expm1(-dt / 200), visualUnit * dt / 24);
        call.shown = change >= remaining ? call.total : call.shown + change;
      }
      const value = "↓ " + format(call.shown);
      if (label.textContent !== value) label.textContent = value;
      return call.shown < call.total;
    }
    function makeLabel(status) {
      const label = document.createElement("span");
      label.setAttribute(marker2, status);
      label.setAttribute("aria-hidden", "true");
      return label;
    }
    function metricSeat(node) {
      let seat = node.querySelector(":scope > " + metaSelector);
      if (!seat) {
        seat = document.createElement("div");
        seat.setAttribute("data-dsh-general-request-meta", "");
      }
      if (node.firstElementChild !== seat) node.prepend(seat);
      return seat;
    }
    function renderTokens(chat, values) {
      const desired = /* @__PURE__ */ new Map();
      for (const node of chat.querySelectorAll(assistantSelector)) {
        if (node.closest(chatSelector) !== chat) continue;
        const counts = values.get(node.getAttribute("data-chat-node-key") ?? "");
        if (!counts) continue;
        const part = node.getAttribute("data-chat-group-part");
        if (counts.reasoning && part !== "response") {
          const headers = node.querySelectorAll(thinkHeader);
          if (headers.length) desired.set(headers[headers.length - 1], ["reasoning", counts.reasoning, counts.profile]);
        }
        if (counts.text && part !== "reasoning") desired.set(metricSeat(node), ["text", counts.text, counts.profile]);
      }
      const toolCounts = /* @__PURE__ */ new Map();
      for (const counts of values.values()) if (Array.isArray(counts.tools)) {
        for (const item of counts.tools) if (typeof item.call === "string" && Number.isSafeInteger(item.count) && item.count > 0) {
          toolCounts.set(item.call, ["tool", item.count, counts.profile]);
        }
      }
      if (toolCounts.size) for (const root of chat.querySelectorAll(callSelector)) {
        if (root.closest(chatSelector) !== chat) continue;
        const count = toolCounts.get(root.getAttribute("data-chat-call-id") ?? "");
        if (!count) continue;
        const owned = (node) => node.closest(callSelector) === root;
        const header = [...root.querySelectorAll("[data-disclosure-header]")].find(owned) ?? [...root.querySelectorAll("[data-sample][data-state]")].find(owned);
        if (header) desired.set(header, count);
      }
      for (const label of chat.querySelectorAll("[" + tokenMarker + "]")) {
        if (label.closest(chatSelector) === chat && (!label.parentElement || !desired.has(label.parentElement))) label.remove();
      }
      for (const [parent, [kind, count, profile]] of desired) {
        let label = parent.querySelector(":scope > [" + tokenMarker + "]");
        if (!label) {
          label = document.createElement("span");
          label.setAttribute(tokenMarker, kind);
          parent.append(label);
        }
        const zh = (document.documentElement.lang || "").startsWith("zh");
        const title = kind === "tool" ? profile === "fallback" ? zh ? "工具调用 token（通用分词估算）" : "Tool-call tokens (generic tokenizer)" : zh ? "工具调用 token（按模型分词估算）" : "Tool-call tokens (model tokenizer)" : profile === "fallback" ? zh ? "累计 token（通用分词估算）" : "Estimated tokens (generic tokenizer)" : zh ? "累计 token（按模型分词估算）" : "Estimated tokens (model tokenizer)";
        if (label.title !== title) label.title = title;
        const value = "≈" + tokenFormat(count);
        if (label.textContent !== value) label.textContent = value;
      }
    }
    function reconcile() {
      animation = null;
      if (dead) return;
      const views = /* @__PURE__ */ new Map();
      if (!document.hidden) for (const chat of document.querySelectorAll(chatSelector)) {
        if (!visible(chat) || chat.matches('[data-content-phase]:not([data-content-phase="active"])')) continue;
        const id = chat.getAttribute("data-conversation-session");
        if (!id || views.has(id)) continue;
        const source = sessions.binding(id)?.eventSource;
        if (!source) continue;
        views.set(id, chat);
        if (records.get(id)?.source !== source) {
          const previous = records.get(id);
          if (previous) {
            previous.detach();
            pausePolling(previous);
          }
          let output = outputBySession.get(id);
          if (!output) outputBySession.set(id, output = /* @__PURE__ */ new Map());
          let meters = metersBySession.get(id);
          if (!meters) metersBySession.set(id, meters = /* @__PURE__ */ new Map());
          const record = { id, source, output, meters, detach: () => unsubscribe() };
          const unsubscribe = source.subscribe(() => consume(record, source.getSnapshot().change));
          records.set(id, record);
          resumeSteps(record);
        }
      }
      let animating = false;
      const desired = /* @__PURE__ */ new Set();
      const now = performance.now();
      for (const [id, record] of records) {
        const chat = views.get(id);
        if (!chat) {
          record.detach();
          pausePolling(record);
          records.delete(id);
          continue;
        }
        if (record.output.size || chat.querySelector("[" + tokenMarker + "]"))
          renderTokens(chat, record.output);
        if (!record.meters.size) continue;
        const responses = /* @__PURE__ */ new Map();
        const reasoning = /* @__PURE__ */ new Map();
        for (const node of chat.querySelectorAll(assistantSelector)) {
          if (!inTranscript(node, chat) || !visible(node)) continue;
          const key = node.getAttribute("data-chat-node-key");
          if (!key) continue;
          const part = node.getAttribute("data-chat-group-part");
          if (part !== "response" && !reasoning.has(key)) {
            const header = [...node.querySelectorAll(thinkHeader)].find((header2) => header2.closest(assistantSelector) === node && !header2.closest(callSelector) && inTranscript(header2, chat) && visible(header2));
            if (header) reasoning.set(key, header);
          }
          if (part !== "reasoning" && !responses.has(key) && node.querySelector(
            ":scope > :not(" + metaSelector + ', [data-slot="conversation.chat.node"]:empty)'
          )) responses.set(key, node);
        }
        const tools = /* @__PURE__ */ new Map();
        for (const node of chat.querySelectorAll(callSelector)) {
          if (!inTranscript(node, chat)) continue;
          const id2 = node.getAttribute("data-chat-call-id");
          if (!id2) continue;
          const header = !tools.has(id2) && visible(node) ? [...node.querySelectorAll("[data-disclosure-header]")].find((header2) => header2.closest(callSelector) === node && inTranscript(header2, chat) && visible(header2)) : void 0;
          tools.set(id2, header ?? null);
        }
        for (const meter of record.meters.values()) {
          const item = [...meter.readings.values()].at(-1);
          if (!item) continue;
          const tool = meter.toolId ? tools.get(meter.toolId) : void 0;
          const toolTurn = tool?.closest("[data-chat-turn]")?.getAttribute("data-chat-turn");
          let anchor = reasoning.get(meter.key) ?? responses.get(meter.key) ?? (toolTurn == null || toolTurn === String(meter.turn) ? tool : void 0);
          if (!anchor) continue;
          if (anchor.matches(assistantSelector)) anchor = metricSeat(anchor);
          const label = item.label ??= makeLabel("live");
          const state = item.ended || meter.stopped || !meter.controller && meter.nativeEnded !== void 0 ? "settled" : "live";
          if (label.getAttribute(marker2) !== state) label.setAttribute(marker2, state);
          if (!label.hasAttribute("data-dsh-general-request-id")) label.setAttribute("data-dsh-general-request-id", String(item.id));
          const exact = item.total + " B";
          if (label.title !== exact) label.title = exact;
          animating = paint(item, label, now) || animating;
          if (label.parentNode !== anchor) anchor.append(label);
          desired.add(label);
        }
      }
      pruneReadings(desired);
      if (animating) schedule();
    }
    function schedule() {
      if (!dead && animation === null) animation = window.requestAnimationFrame(reconcile);
    }
    const ownerSelector = assistantSelector + ", " + callSelector;
    const selector = chatSelector + ", " + ownerSelector + ", [data-disclosure-header], " + byteSelector;
    const observer = new MutationObserver((changes) => {
      if (changes.some((change) => change.type === "attributes" || [...change.addedNodes, ...change.removedNodes].some((node) => node instanceof Element && (node.matches(selector) || node.querySelector(selector) || change.target instanceof Element && change.target.closest(ownerSelector))))) schedule();
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        "data-state",
        "data-conversation-session",
        "data-content-phase",
        "data-chat-node-key",
        "data-chat-flow-kind",
        "data-chat-group-part",
        "data-chat-turn",
        "data-chat-call-id",
        "data-turn-process-hidden",
        "data-turn-process-inline",
        "data-chat-motion",
        "data-composer-seat",
        "data-turn-tail",
        "aria-expanded",
        "hidden",
        "aria-hidden",
        "inert"
      ]
    });
    function visibilityChanged() {
      if (document.hidden) {
        for (const record of records.values()) {
          record.detach();
          pausePolling(record);
        }
        records.clear();
        pruneReadings(/* @__PURE__ */ new Set());
      }
      schedule();
    }
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("resize", schedule);
    reconcile();
    return () => {
      dead = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", visibilityChanged);
      if (animation !== null) window.cancelAnimationFrame(animation);
      for (const record of records.values()) {
        record.detach();
        pausePolling(record);
      }
      window.removeEventListener("resize", schedule);
      pruneReadings(/* @__PURE__ */ new Set());
      document.querySelectorAll("[" + tokenMarker + "], " + metaSelector).forEach((label) => label.remove());
      style.remove();
    };
  }

  // src/client/features/tools/interrupt-controls.ts
  function interruptRows(value) {
    if (!Array.isArray(value)) return [];
    return value.filter((row) => typeof row === "object" && row !== null && "call" in row && typeof row.call === "string" && "batch" in row && typeof row.batch === "string" && "pending" in row && typeof row.pending === "boolean");
  }
  function mountInterruptControls() {
    const marker2 = "data-dsh-general-interrupt";
    const rootKey = "data-chat-call-id";
    const chatKey = "data-conversation-session";
    const controls = /* @__PURE__ */ new Map();
    const controller = new AbortController();
    const style = document.createElement("style");
    style.textContent = `
    [${marker2}] {
      appearance: none; box-sizing: border-box; display: inline-flex; align-items: center;
      justify-content: center; gap: 4px; flex: none; order: 2; margin-inline-start: auto;
      block-size: min(24px, calc(24px + var(--dsh-content-font-delta, 0px)));
      padding: 0 6px; border: 0; border-radius: var(--dsw-radius-sm, 6px);
      font: inherit; font-size: var(--dsh-content-font-size-secondary, 13px);
      line-height: 1; white-space: nowrap; color: var(--dsw-alias-label-tertiary, CanvasText);
      background: transparent; cursor: pointer; touch-action: manipulation;
    }
    [${marker2}]::before {
      content: ''; box-sizing: border-box; inline-size: 8px; block-size: 8px;
      border: 1px solid currentColor; border-radius: 2px;
    }
    @media (hover: hover) {
      [${marker2}]:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover, ButtonFace);
        color: var(--dsw-alias-label-secondary, CanvasText);
      }
    }
    [${marker2}]:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active, ButtonFace); }
    [${marker2}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
    [${marker2}]:disabled { opacity: .4; cursor: default; }
  `;
    document.head.append(style);
    const url = () => new URL("api/dsh-general-enhancements/tool-interrupt", document.baseURI);
    const zh = () => (document.documentElement.lang || navigator.language).startsWith("zh");
    let timer;
    let busy = false;
    let dead = false;
    const keyOf = (session, call) => JSON.stringify([session, call]);
    const rootSelector = "[" + rootKey + "]";
    const runningRow = ':is([data-program-call], [data-tool], [data-sample])[data-state="running"]';
    function candidates() {
      const result = /* @__PURE__ */ new Map();
      for (const row of document.querySelectorAll(runningRow)) {
        if (!row.getClientRects().length || row.closest('[hidden],[inert],[aria-hidden="true"]')) continue;
        const root = row.closest(rootSelector);
        const session = row.closest("[data-conversation-content][" + chatKey + "]")?.getAttribute(chatKey);
        const call = root?.getAttribute(rootKey);
        const header = (root && [...row.querySelectorAll("[data-disclosure-header]")].find((node) => node.closest(rootSelector) === root)) ?? (row.hasAttribute("data-sample") ? row : null);
        if (!session || !call || !header) continue;
        const key = keyOf(session, call);
        if (result.get(key)?.programHeader) continue;
        const programHeader = row.hasAttribute("data-program-call");
        result.set(key, { session, header, programHeader });
      }
      return result;
    }
    function control(target) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute(marker2, "");
      const set = (pending, failed = false) => {
        button.disabled = pending;
        const label = pending ? zh() ? "终止中…" : "Interrupting…" : failed ? zh() ? "终止失败" : "Interrupt failed" : zh() ? "终止" : "Interrupt";
        button.textContent = label;
        button.title = label;
      };
      let posting = false;
      let requested = false;
      button.addEventListener("keydown", (event) => event.stopPropagation());
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (posting || requested || controller.signal.aborted) return;
        posting = true;
        set(true);
        try {
          const response = await fetch(url(), {
            method: "POST",
            cache: "no-store",
            signal: controller.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ session: target.session, batch: target.batch })
          });
          requested = response.ok;
          set(requested, !requested);
        } catch {
          set(false, true);
        } finally {
          posting = false;
        }
      });
      set(false);
      return { button, paint(pending) {
        if (!posting && (requested || pending)) set(true);
      } };
    }
    async function tick() {
      timer = void 0;
      if (dead || busy) return;
      busy = true;
      try {
        const found = document.hidden ? /* @__PURE__ */ new Map() : candidates();
        for (const [key, entry] of controls) if (!entry.button.isConnected) {
          entry.button.remove();
          controls.delete(key);
        }
        const sessions = [...new Set([...found.values()].map((entry) => entry.session))].slice(0, 8);
        const active = /* @__PURE__ */ new Map();
        await Promise.all(sessions.map(async (session) => {
          const request = url();
          request.searchParams.set("session", session);
          try {
            const result = await fetch(request, { cache: "no-store", signal: controller.signal });
            const rows = result.ok ? interruptRows(await result.json()) : [];
            for (const row of rows) active.set(JSON.stringify([session, row.call]), row);
          } catch {
          }
        }));
        if (dead) return;
        const placed = /* @__PURE__ */ new Map();
        for (const [key, target] of document.hidden ? [] : candidates()) {
          const state = active.get(key);
          if (state?.batch && !placed.has(state.batch)) placed.set(state.batch, { ...target, ...state });
        }
        for (const [key, entry] of controls) if (!placed.has(key)) {
          entry.button.remove();
          controls.delete(key);
        }
        for (const [key, target] of placed) {
          let entry = controls.get(key);
          if (!entry) controls.set(key, entry = control(target));
          entry.paint(target.pending);
          if (entry.button.parentNode !== target.header) target.header.append(entry.button);
        }
      } finally {
        busy = false;
        schedule(candidates().size && !document.hidden ? 400 : 1e3);
      }
    }
    function schedule(delay = 60) {
      if (!dead && timer === void 0) timer = window.setTimeout(tick, delay);
    }
    const toolRow = "[data-tool][data-state], [data-sample][data-state], [data-program-call], [data-chat-call-id], [data-conversation-content]";
    const observe = new MutationObserver((changes) => {
      if (!changes.some((change) => change.type === "attributes" ? change.target instanceof Element && change.target.matches(toolRow) : [...change.addedNodes, ...change.removedNodes].some((node) => node instanceof Element && (node.matches(toolRow) || node.querySelector(toolRow))))) return;
      if (timer !== void 0) window.clearTimeout(timer);
      timer = void 0;
      schedule();
    });
    observe.observe(document.documentElement, { subtree: true, attributes: true, childList: true, attributeFilter: ["data-state", "hidden", "aria-hidden", "data-conversation-session"] });
    schedule();
    return () => {
      dead = true;
      observe.disconnect();
      controller.abort();
      if (timer !== void 0) window.clearTimeout(timer);
      for (const entry of controls.values()) entry.button.remove();
      style.remove();
    };
  }

  // src/client/features/steering-dock.ts
  function mountSteeringDock(slots, react) {
    const slot = "conversation.input.dock";
    const marker2 = "data-dsh-general-merged-queue";
    const { createElement, cloneElement, isValidElement, useMemo, useRef, useLayoutEffect } = react;
    const style = document.createElement("style");
    style.textContent = `
    [${marker2}] { display: contents; }
    [data-conversation-content]:has([${marker2}]) [data-pending-steering] { display: none; }
    [data-dsh-general-steering-label] {
      flex: none; color: var(--dsw-alias-label-tertiary, inherit); font-size: 11px;
      line-height: 1.2; white-space: nowrap;
    }
  `;
    document.head.append(style);
    function wrapQueue(NativeQueue) {
      return function MergedQueueDock(props) {
        const inbox = props.useProjection("inbox");
        const pending = props.useSession((state) => state.pendingSubmissions);
        const seen = useRef(/* @__PURE__ */ new Set());
        const { steers, projected, arrivals } = useMemo(() => {
          const steers2 = (inbox?.["next-step"] ?? []).filter((message) => message?.source?.kind === "user");
          const turns = inbox?.["next-turn"] ?? [];
          const ids = new Set(steers2.map((message) => message.id));
          const projected2 = steers2.length ? {
            ...inbox,
            "next-turn": [...steers2, ...turns.filter((item) => !ids.has(item.id))]
          } : inbox;
          const arrivals2 = new Set(steers2.map((message) => message.source?.rpcId).filter((rpcId) => !!rpcId));
          return { steers: steers2, projected: projected2, arrivals: arrivals2 };
        }, [inbox]);
        const echoes = useMemo(() => pending.some((item) => item.placement === "steering") ? pending.flatMap((item) => {
          if (item.placement !== "steering") return [item];
          return arrivals.has(item.requestId) || seen.current.has(item.requestId) ? [] : [{ ...item, placement: "queued" }];
        }) : pending, [pending, arrivals]);
        useLayoutEffect(() => {
          seen.current = new Set(pending.filter((item) => item.placement === "steering" && (arrivals.has(item.requestId) || seen.current.has(item.requestId))).map((item) => item.requestId));
        }, [pending, arrivals]);
        function useProjection(key, select) {
          return key !== "inbox" ? props.useProjection(key, select) : typeof select === "function" ? select(projected) : projected;
        }
        const view = NativeQueue({
          ...props,
          useProjection,
          useSession: (select, ...args) => props.useSession((state) => select(
            state.pendingSubmissions === pending && echoes !== pending ? { ...state, pendingSubmissions: echoes } : state
          ), ...args)
        });
        const steerIds = new Set(steers.map((item) => item.id));
        for (const item of pending) if (item.placement === "steering") steerIds.add(item.requestId);
        const steerAction = props.t("queue.steer");
        const label = (document.documentElement.lang || navigator.language).startsWith("zh") ? "插话" : "Steer";
        function annotate(node, isSteer = false) {
          if (Array.isArray(node)) return node.map((child) => annotate(child, isSteer));
          if (!isValidElement(node)) return node;
          if (isSteer && (node.props.label === steerAction || node.type === "button" && node.props["aria-label"] === steerAction)) return null;
          const row = node.type === "li" && typeof node.key === "string" && steerIds.has(node.key);
          const children = node.props.children;
          if (row) {
            const items = [annotate(children, true)].flat();
            const first = items[0];
            const lead = isValidElement(first) && first.type === "span" && first.props["aria-hidden"] === true;
            items.splice(lead ? 1 : 0, 0, createElement("span", {
              key: "dsh-general-steering-label",
              "data-dsh-general-steering-label": ""
            }, label));
            return cloneElement(node, { "data-dsh-general-steering-row": "" }, items);
          }
          if (children == null) return node;
          return cloneElement(node, void 0, annotate(children, isSteer));
        }
        return createElement("div", { [marker2]: "" }, steerIds.size ? annotate(view) : view);
      };
    }
    const stop = slots.inject(slot, () => {
      let native;
      let remove;
      let stopped = false;
      function bind() {
        if (stopped) return;
        const next = slots.entries(slot).find((entry) => entry.options?.id === "queue" && entry.options?.priority !== -50 && typeof entry.component === "function" && !entry.children);
        if (next === native) return;
        remove?.();
        remove = void 0;
        native = next;
        if (!native?.component || slots.entriesOfSlot(slot).find((entry) => entry.options?.id === "queue") !== native) return;
        remove = slots.register({
          name: slot,
          id: "queue",
          order: native.options.order,
          priority: -50,
          locale: native.locale,
          inject: native.inject
        }, wrapQueue(native.component));
      }
      const unwatch = slots.subscribe(slot, bind);
      bind();
      return () => {
        stopped = true;
        unwatch();
        remove?.();
      };
    });
    return () => {
      stop?.();
      style.remove();
    };
  }

  // src/client/client.ts
  window.__ModuleLoader__.load({
    id: "dsh-general-enhancements",
    factory(require2) {
      return { apply(ctx) {
        ctx.effect(mountComposer, "dsh-general-enhancements");
        ctx.effect(mountPageRefresh, "dsh-general-page-refresh");
        ctx.effect(mountInterruptControls, "dsh-general-tool-interrupt-controls");
        ctx.inject(["slots"], (scope) => {
          scope.effect(() => mountSteeringDock(scope.slots, require2("react")), "dsh-general-merged-queue");
        });
        ctx.inject(["sessions"], (scope) => {
          scope.effect(() => mountModelMetrics(scope.sessions), "dsh-general-model-metrics");
          scope.effect(() => {
            let disposed = false;
            const cleanups = [];
            const streams = [
              require2.async("./client.toolpreview.js"),
              require2.async("./client.toolduration.js"),
              require2.async("./client.toolgroup.js")
            ];
            for (const stream of streams) void stream.then(({ mount }) => {
              if (disposed || typeof mount !== "function") return;
              const release = mount(scope.sessions);
              if (typeof release === "function") cleanups.push(release);
            }).catch(() => {
            });
            return () => {
              disposed = true;
              for (const release of cleanups.reverse()) release();
            };
          }, "dsh-general-tool-presentation");
        });
      } };
    }
  });
})();
