// Generated from TypeScript by npm run build.
"use strict";
(() => {
  // src/features/composer/web.ts
  var cardSelector = "[data-composer-card]";
  var editorSelector = '[data-composer-input][contenteditable="true"]';
  var marker = "data-dsh-general-composer";
  var expanded = "data-dsh-general-expanded";
  var footer = "data-dsh-general-composer-footer";
  var saveMarker = "data-dsh-general-composer-save";
  var overlay = `div[data-composer-overlay]:not([${footer}])`;
  var vars = ["height", "width", "center", "bottom"];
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
    appearance: none; position: absolute; inset-block-start: 6px; inset-inline-end: 8px;
    display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0;
    border-radius: var(--dsw-radius-md, 8px); background: transparent;
    color: var(--dsw-alias-label-secondary, CanvasText); cursor: pointer; touch-action: manipulation;
  }
  [${marker}][hidden], [${footer}][hidden] { display: none; }
  [${marker}]:hover { color: var(--dsw-alias-label-primary, CanvasText); background: var(--dsw-alias-interactive-bg-hover, ButtonFace); }
  [${marker}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  ${cardSelector}:has(> [${marker}]:not([hidden])):not([${expanded}]) [data-input-scroll] { padding-inline-end: 40px; }
  ${cardSelector}[${expanded}] {
    position: fixed; inset: auto;
    left: var(--dsh-general-center);
    top: var(--dsh-general-bottom);
    translate: -50% -100%;
    display: grid; grid-template: minmax(0, 1fr) auto auto / minmax(0, 1fr);
    gap: 6px; margin: 0; padding: 12px 0 8px;
    width: var(--dsh-general-width);
    height: var(--dsh-general-height);
    max-width: none; max-height: none; overflow: visible;
    color: var(--dsw-alias-label-primary, inherit);
    /* The original card supplies the native surface, elevation, radius,
       editor font and scrollbar tokens in both themes. */
  }
  ${cardSelector}[${expanded}]::backdrop { background: rgb(14 18 27 / 12%); }
  ${cardSelector}[${expanded}] > :not([data-input-scroll], [${footer}], ${overlay}) { display: none !important; }
  ${cardSelector}[${expanded}] > ${overlay} {
    position: relative; inset: auto; grid-area: 2 / 1; height: auto; min-height: 0;
    margin-inline: 10px;
  }
  ${cardSelector}[${expanded}] > ${overlay}:not(:has([data-trigger-menu], [role="dialog"])) { display: none; }
  ${cardSelector}[${expanded}] > ${overlay} :is([data-trigger-menu], [role="dialog"]) {
    position: relative; inset: auto;
    max-height: max(0px, min(228px, calc(var(--dsh-general-height) * .45),
                 calc(var(--dsh-general-height) - 140px))) !important;
  }
  ${cardSelector}[${expanded}] > [data-input-scroll] {
    grid-area: 1 / 1; min-height: 0; max-height: none;
    overflow-y: auto; overscroll-behavior: contain;
  }
  ${cardSelector}[${expanded}] [data-input-scroll] > div,
  ${cardSelector}[${expanded}] [data-composer-input] { min-height: 100%; }
  [${footer}] {
    grid-area: 3 / 1; display: flex; align-items: center; justify-content: space-between;
    gap: 8px; padding-inline: 12px;
    color: var(--dsw-alias-label-tertiary, CanvasText);
    font-size: var(--dsh-content-font-size-secondary, 13px);
  }
  [${saveMarker}] {
    appearance: none; display: inline-flex; align-items: center; justify-content: center;
    gap: 5px; min-height: 34px; padding: 0 12px; border: 0; border-radius: 999px;
    font: 500 var(--dsh-content-font-size-secondary, 13px)/1.2 var(--dsw-font-family, system-ui);
    background: var(--dsw-alias-button-info-fill, Highlight);
    color: var(--dsw-alias-label-on-color, HighlightText);
    cursor: pointer; touch-action: manipulation;
  }
  @media (hover: hover) {
    [${saveMarker}]:hover { background: var(--dsw-alias-button-info-hover, Highlight); }
  }
  [${saveMarker}]:focus-visible { outline: 2px solid var(--dsw-alias-label-primary, currentColor); outline-offset: 2px; }
  @media (pointer: coarse) {
    [${marker}] { width: 44px; height: 44px; }
    [${saveMarker}] { min-height: 44px; padding-inline: 15px; }
    ${cardSelector}:has(> [${marker}]:not([hidden])):not([${expanded}]) [data-input-scroll] { padding-inline-end: 50px; }
  }
`;
  var openIcon = "M13 5h6v6m0-6-8 8M7 7H5v12h12v-2";
  var checkIcon = "m5 12 4 4L19 6";
  function icon(d, size) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    for (const [key, value] of Object.entries({
      d,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round"
    })) path.setAttribute(key, value);
    svg.append(path);
    return svg;
  }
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
      button.append(icon(openIcon, 16));
      const bar = document.createElement("div");
      bar.setAttribute(footer, "");
      bar.setAttribute("data-composer-overlay", "");
      bar.hidden = true;
      const title = document.createElement("span");
      title.setAttribute("aria-hidden", "true");
      const save = document.createElement("button");
      save.type = "button";
      save.setAttribute(saveMarker, "");
      const saveLabel = document.createTextNode("");
      save.append(icon(checkIcon, 15), saveLabel);
      bar.append(title, save);
      const saved = /* @__PURE__ */ new Map();
      function setAttribute(node, name, value) {
        if (!saved.has(name)) saved.set(name, [node, node.getAttribute(name)]);
        node.setAttribute(name, value);
      }
      let native;
      let open = false;
      let composing = false;
      let justComposed = 0;
      function updateViewport() {
        if (!open || !native) return;
        const width = viewport?.width || window.innerWidth;
        const height = viewport?.height || window.innerHeight;
        const x = viewport?.offsetLeft || 0;
        const y = viewport?.offsetTop || 0;
        const touch = window.matchMedia("(pointer: coarse)").matches;
        const inset = touch ? 8 : 16;
        const panelWidth = Math.max(0, Math.min(width - 2 * inset, touch ? 640 : Math.max(native.width, 560)));
        const panelHeight = Math.max(0, Math.min(height - 2 * inset, touch ? Math.max(280, height * 0.49) : Math.max(320, height * 0.52), 480));
        const center = Math.min(x + width - inset - panelWidth / 2, Math.max(x + inset + panelWidth / 2, native.x + native.width / 2));
        const floor = y + height - inset;
        const bottom = touch ? floor : Math.min(floor, Math.max(native.bottom, y + panelHeight + inset));
        const box = { width: panelWidth, height: panelHeight, center, bottom };
        for (const v of vars) card.style.setProperty("--dsh-general-" + v, box[v] + "px");
      }
      function paint() {
        const zh = (document.documentElement.lang || navigator.language).toLowerCase().startsWith("zh");
        const name = zh ? "编辑消息" : "Edit message";
        const label = zh ? "展开编辑" : "Expand editor";
        title.textContent = name;
        bar.hidden = !open;
        saveLabel.data = zh ? "保存" : "Save";
        button.hidden = open || !editor.matches(editorSelector) || typeof card.showPopover !== "function";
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
        if (open || card.hasAttribute("popover") || typeof card.showPopover !== "function") return;
        closeActive?.(false);
        native = card.getBoundingClientRect();
        open = true;
        closeActive = close;
        card.setAttribute(expanded, "");
        setAttribute(card, "role", "dialog");
        setAttribute(card, "aria-label", "");
        setAttribute(editor, "enterkeyhint", "enter");
        updateViewport();
        paint();
        try {
          setAttribute(card, "popover", "manual");
          card.showPopover();
        } catch {
          close(false);
          return;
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
      document.addEventListener("pointerdown", (event) => {
        if (open && event.target instanceof Node && !card.contains(event.target)) close(false);
      }, capture);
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
      card.append(button, bar);
      return { editor, button, paint, close, release() {
        close(false);
        controller.abort();
        bar.remove();
        button.remove();
      } };
    }
    function reconcile() {
      for (const [card, entry] of entries) {
        const current = card.querySelector("[data-composer-input]");
        if (!card.isConnected || entry.editor !== current || !entry.button.isConnected) {
          entry.release();
          entries.delete(card);
        } else {
          if (!entry.editor.matches(editorSelector) || card.closest('[data-content-phase]:not([data-content-phase="active"])')) entry.close(false);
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
      if (frame !== null || !records.some((record) => record.type === "attributes" && (record.target === document.documentElement || record.target instanceof Element && record.target.matches("[data-composer-input], [data-content-phase]")) || [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element && (node.matches(cardSelector + ", [data-composer-input], [" + marker + "]") || node.querySelector(cardSelector + ", [data-composer-input]"))))) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        reconcile();
      });
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["lang", "contenteditable", "data-content-phase"] });
    reconcile();
    return () => {
      observer.disconnect();
      if (frame !== null) window.cancelAnimationFrame(frame);
      for (const entry of entries.values()) entry.release();
      entries.clear();
      style.remove();
    };
  }

  // src/features/page-refresh/web.ts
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
    const icon2 = document.createElementNS(ns, "svg");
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
    })) icon2.setAttribute(name, value);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M20 4v6h-6m5.3-.2a7.5 7.5 0 1 0 .2 4.2");
    icon2.append(path);
    button.append(icon2);
    button.addEventListener("click", () => window.location.reload());
    const visible2 = (node) => !node.closest('[hidden], [inert], [aria-hidden="true"]') && node.getClientRects().length > 0 && getComputedStyle(node).visibility === "visible";
    const find = (query) => Array.from(document.querySelectorAll(query)).find(visible2);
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

  // src/shared/metrics.ts
  var modelWirePath = "/api/dsh-general-enhancements/model-wire";

  // src/web/conversation.ts
  var chatKey = "data-conversation-session";
  var chatSelector = "[data-conversation-content][" + chatKey + "]";
  var callSelector = "[data-chat-call-id]";
  var disclosureSelector = "[data-disclosure-header]";
  function visible(node) {
    return !node.closest('[hidden], [inert], [aria-hidden="true"], [data-turn-process-hidden="true"], [data-turn-process-inline="true"], [data-chat-motion="collapse"]') && node.getClientRects().length > 0 && getComputedStyle(node).visibility === "visible";
  }
  function activeConversations() {
    const chats = /* @__PURE__ */ new Map();
    if (document.hidden) return chats;
    for (const chat of document.querySelectorAll(chatSelector)) {
      if (!visible(chat) || chat.matches('[data-content-phase]:not([data-content-phase="active"])')) continue;
      const session = chat.getAttribute(chatKey);
      if (session && !chats.has(session)) chats.set(session, chat);
    }
    return chats;
  }
  function inTranscript(node, chat) {
    return node.closest(chatSelector) === chat && !node.closest(
      '[data-chat-turn-spacer], [data-turn-tail], [data-chat-flow-kind="turn-tail"], [data-composer-seat]'
    );
  }

  // src/features/model-metrics/web.ts
  var newReading = () => ({ total: 0, shown: 0 });
  var count = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  var attemptId = (v) => typeof v === "string" || typeof v === "number" ? String(v) : void 0;
  function isRecord(value) {
    return typeof value === "object" && value !== null;
  }
  function readMetrics(raw) {
    if (!isRecord(raw)) return { samples: [] };
    const samples = [];
    if (Array.isArray(raw.samples)) for (const item of raw.samples) {
      if (!isRecord(item) || !count(item.id) || !count(item.bytes)) continue;
      const sent = count(item.sent) ? item.sent : 0;
      if (!item.bytes && !sent) continue;
      samples.push({
        id: item.id,
        attempt: attemptId(item.attempt),
        bytes: item.bytes,
        sent,
        uploadEnded: item.uploadEnded === true,
        ended: item.ended === true
      });
    }
    const value = raw.tokens;
    if (!isRecord(value) || !count(value.reasoning) || !count(value.text)) return { samples };
    const attempt = attemptId(value.attempt);
    if (attempt === void 0) return { samples };
    const tools = [];
    if (Array.isArray(value.tools)) for (const item of value.tools) {
      if (isRecord(item) && typeof item.call === "string" && typeof item.count === "number" && Number.isSafeInteger(item.count) && item.count > 0) tools.push({ call: item.call, count: item.count });
    }
    return { samples, tokens: {
      attempt,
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
    const uploadMarker = "data-dsh-general-upload-bytes";
    const thinkHeader = '[data-variant="think"] [data-disclosure-header]';
    const metaSelector = "[data-dsh-general-request-meta]";
    const railSelector = "[data-dsh-general-metric-rail]";
    const wrappers = metaSelector + ", " + railSelector;
    const rowSelector = ":is([data-disclosure-header], [data-sample])";
    const records = /* @__PURE__ */ new Map();
    const metersBySession = /* @__PURE__ */ new Map();
    const style = document.createElement("style");
    style.textContent = `
    :is([${marker2}], [${uploadMarker}], [${tokenMarker}]) {
      flex: none; font: 400 .75rem/1.2 var(--dsw-font-family, system-ui);
      font-variant-numeric: tabular-nums; white-space: nowrap;
      color: var(--dsw-alias-label-secondary, #707770);
      direction: ltr; unicode-bidi: isolate; text-align: end;
    }
    [${tokenMarker}] { order: 0; }
    [${uploadMarker}] { order: 1; }
    [${marker2}] { order: 2; }
    :is(${wrappers}) {
      display: flex; flex: none; justify-content: flex-end; align-items: center; gap: 6px;
    }
    ${metaSelector} { margin-block-end: 4px; }
    ${rowSelector}:has(> ${railSelector}) { display: flex; align-items: center; column-gap: 6px; }
    [data-disclosure-header]:has(> ${railSelector}) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
    ${railSelector} { order: 1; margin-inline-start: auto; }
    ${rowSelector}:has(> ${railSelector}) > :is([data-dsh-general-tool-duration], [data-dsh-general-interrupt]) {
      margin-inline-start: 0;
    }
    :is([${marker2}="live"], [${uploadMarker}="live"], [data-dsh-general-token-live]) {
      animation: dsh-general-metric-breathe 2.4s ease-in-out infinite;
    }
    @keyframes dsh-general-metric-breathe {
      0%, 100% { opacity: .6; }
      50% { opacity: 1; }
    }
    @media (prefers-reduced-motion: reduce) {
      :is([${marker2}], [${uploadMarker}], [${tokenMarker}]) { animation: none; }
    }
  `;
    document.head.append(style);
    let frame = null;
    let animation = null;
    let dead = false;
    let mountedLabels = /* @__PURE__ */ new Set();
    const painting = /* @__PURE__ */ new Map();
    const labels = /* @__PURE__ */ new WeakMap();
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
      for (const label of mountedLabels) if (!desired.has(label)) {
        painting.delete(label);
        label.remove();
      }
      mountedLabels = desired;
      document.querySelectorAll(metaSelector + ":empty, " + railSelector + ":empty").forEach((seat) => seat.remove());
    }
    function follow(record, turn, step) {
      const key = stepKey(turn, step);
      let meter = record.meters.get(key);
      if (!meter) {
        meter = { key, turn, step, allow: true, counters: /* @__PURE__ */ new Map() };
        record.meters.set(key, meter);
      }
      if (meter.allow) startPolling(record, meter);
      return meter;
    }
    function rememberTool(record, { turn, step, callId }) {
      if (typeof turn !== "number" || typeof step !== "number" || !callId) return false;
      const meter = record.meters.get(stepKey(turn, step));
      if (!meter || meter.committedToolId) return false;
      meter.committedToolId = callId;
      return true;
    }
    function tokenFormat(n) {
      n = Math.floor(n);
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
      if ([...record.meters.values()].some((meter) => !meter.committedToolId)) {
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
      if (!meter.controller && !meter.wire && !meter.finalProbe) {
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
        for (const meter of record.meters.values()) if (meter.attempt === String(change.attemptId)) {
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
          const meter2 = record.meters.get(stepKey(turn, step));
          if (meter2) {
            meter2.retryOf = meter2.attempt ?? meter2.output?.attempt ?? meter2.wire?.attempt;
            meter2.retryWireId = meter2.wire?.id ?? meter2.retryWireId;
            meter2.attempt = void 0;
            meter2.output = void 0;
            meter2.wire = void 0;
            meter2.counters.clear();
            meter2.toolId = void 0;
            meter2.committedToolId = void 0;
            meter2.allow = true;
            meter2.nativeEnded = void 0;
          }
          follow(record, turn, step);
          changed = true;
        }
        if (event.type !== "assistant/live-chunk" || typeof turn !== "number" || typeof step !== "number") continue;
        const { attemptId: attemptId2, chunk } = event.data;
        const meter = follow(record, turn, step);
        meter.attempt = attemptId2 === void 0 ? void 0 : String(attemptId2);
        if (chunk?.type === "tool-call-delta" && chunk.id) meter.toolId ??= String(chunk.id);
        changed = true;
      }
      if (changed) schedule();
    }
    function addBytes(reading, total) {
      if (total <= reading.total) return;
      reading.total = total;
      reading.targetAt = performance.now();
    }
    async function poll(record, meter, controller) {
      if (controller.signal.aborted) return;
      try {
        const url = new URL(modelWirePath.slice(1), document.baseURI);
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
        const matchesAttempt = (attempt) => attempt !== meter.retryOf && (meter.attempt === void 0 || attempt === meter.attempt);
        if (tokens && matchesAttempt(tokens.attempt)) meter.output = tokens;
        const sample = samples.filter((item) => item.id > (meter.retryWireId ?? 0) && (item.attempt === void 0 || matchesAttempt(item.attempt))).reduce((latest, next) => !latest || next.id > latest.id ? next : latest, void 0);
        if (sample && (!meter.wire || sample.id >= meter.wire.id)) {
          const reading = meter.wire?.id === sample.id ? meter.wire : {
            id: sample.id,
            attempt: sample.attempt,
            up: newReading(),
            down: newReading(),
            uploadEnded: false,
            ended: false
          };
          addBytes(reading.up, sample.sent);
          addBytes(reading.down, sample.bytes);
          reading.uploadEnded ||= sample.uploadEnded || sample.ended;
          reading.ended ||= sample.ended;
          meter.wire = reading;
        }
        schedule();
      } catch {
      }
      if (controller.signal.aborted) return;
      if (meter.nativeEnded !== void 0) {
        const elapsed = performance.now() - meter.nativeEnded;
        if (elapsed > 8e3 || meter.output?.finished && (elapsed > 2500 || meter.wire?.ended)) {
          halt(meter);
          return;
        }
      }
      if (!controller.signal.aborted) meter.timer = window.setTimeout(() => poll(record, meter, controller), meter.wire ? 160 : 100);
    }
    function paintFrame(now) {
      animation = null;
      for (const [label, { reading, format: format2 }] of painting) {
        if (!label.isConnected) {
          painting.delete(label);
          continue;
        }
        const dt = reading.paintedAt === void 0 ? 0 : Math.min(24, Math.max(0, now - reading.paintedAt));
        reading.paintedAt = now;
        const remaining = reading.total - reading.shown;
        const unit = reading.shown < 1e3 ? 1 : 10 ** (Math.floor(Math.log10(reading.shown)) - 1);
        const change = Math.max(Math.abs(remaining) * -Math.expm1(-dt / 200), unit * dt / 24);
        const caughtUp = reading.targetAt !== void 0 && now - reading.targetAt >= 650;
        reading.shown = caughtUp || Math.abs(remaining) <= change ? reading.total : reading.shown + Math.sign(remaining) * change;
        const text = format2(reading.shown);
        if (label.textContent !== text) label.textContent = text;
        if (reading.shown === reading.total) {
          reading.paintedAt = void 0;
          painting.delete(label);
        }
      }
      if (painting.size) animation = window.requestAnimationFrame(paintFrame);
    }
    function metricSeat(node) {
      const response = node.matches(assistantSelector);
      const attr = response ? "data-dsh-general-request-meta" : "data-dsh-general-metric-rail";
      const existing = node.querySelector(":scope > [" + attr + "]");
      if (existing) return existing;
      const seat = document.createElement(response ? "div" : "span");
      seat.setAttribute(attr, "");
      if (response) node.prepend(seat);
      else node.append(seat);
      return seat;
    }
    function decorate(anchor, attr, kind, reading, title, format2, desired) {
      const seat = metricSeat(anchor);
      let label = labels.get(reading);
      if (!label) {
        label = document.createElement("span");
        labels.set(reading, label);
      }
      if (label.getAttribute(attr) !== kind) label.setAttribute(attr, kind);
      if (label.title !== title) label.title = title;
      const text = format2(reading.shown);
      if (label.textContent !== text) label.textContent = text;
      if (label.parentElement !== seat) seat.append(label);
      if (reading.shown !== reading.total) {
        painting.set(label, { reading, format: format2 });
        if (animation === null) animation = window.requestAnimationFrame(paintFrame);
      } else painting.delete(label);
      desired.add(label);
      return label;
    }
    function token(anchor, meter, key, kind, value, desired) {
      if (!value || !meter.output) return;
      const reading = meter.counters.get(key) ?? newReading();
      reading.total = value;
      meter.counters.set(key, reading);
      const zh = (document.documentElement.lang || navigator.language).startsWith("zh");
      const fallback = meter.output.profile === "fallback";
      const title = zh ? (kind === "tool" ? "工具调用 Token" : "输出 Token") + (fallback ? "（通用分词估算）" : "（按模型分词估算）") : (kind === "tool" ? "Tool-call tokens" : "Output tokens") + (fallback ? " (generic tokenizer)" : " (model tokenizer)");
      const label = decorate(anchor, tokenMarker, kind, reading, title, (n) => "≈" + tokenFormat(n), desired);
      label.toggleAttribute("data-dsh-general-token-live", !meter.output.finished && !meter.stopped);
    }
    function reconcile() {
      frame = null;
      if (dead) return;
      const views = /* @__PURE__ */ new Map();
      for (const [id, chat] of activeConversations()) {
        const source = sessions.binding(id)?.eventSource;
        if (!source) continue;
        views.set(id, chat);
        if (records.get(id)?.source !== source) {
          const previous = records.get(id);
          if (previous) {
            previous.detach();
            pausePolling(previous);
          }
          let meters = metersBySession.get(id);
          if (!meters) metersBySession.set(id, meters = /* @__PURE__ */ new Map());
          const record = { id, source, meters, detach: () => unsubscribe() };
          const unsubscribe = source.subscribe(() => consume(record, source.getSnapshot().change));
          records.set(id, record);
          resumeSteps(record);
        }
      }
      const desired = /* @__PURE__ */ new Set();
      for (const [id, record] of records) {
        const chat = views.get(id);
        if (!chat) {
          record.detach();
          pausePolling(record);
          records.delete(id);
          continue;
        }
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
          if (!inTranscript(node, chat) || !visible(node) || node.closest("[data-subcalls], [data-current-subcall]")) continue;
          const id2 = node.getAttribute("data-chat-call-id");
          if (!id2) continue;
          const owned = (header2) => header2.closest(callSelector) === node && visible(header2);
          const header = [...node.querySelectorAll("[data-program-call] [data-disclosure-header], [data-disclosure-header]")].find(owned) ?? [...node.querySelectorAll("[data-sample][data-state]")].find(owned);
          if (!header) continue;
          const candidates = tools.get(id2) ?? [];
          candidates.push({ header, turn: node.closest("[data-chat-turn]")?.getAttribute("data-chat-turn") ?? null });
          tools.set(id2, candidates);
        }
        for (const meter of record.meters.values()) {
          const header = reasoning.get(meter.key);
          const response = responses.get(meter.key);
          const toolAt = (id2) => {
            const candidates = tools.get(id2) ?? [];
            const exact = candidates.filter((tool) => tool.turn === String(meter.turn));
            const matching = exact.length ? exact : candidates.filter((tool) => tool.turn === null);
            return matching.length === 1 ? matching[0]?.header : void 0;
          };
          if (meter.output) {
            if (header) token(header, meter, "reasoning", "reasoning", meter.output.reasoning, desired);
            if (response) token(response, meter, "text", "text", meter.output.text, desired);
            for (const entry of meter.output.tools) {
              const tool = toolAt(entry.call);
              if (tool) token(tool, meter, "tool:" + entry.call, "tool", entry.count, desired);
            }
          }
          const item = meter.wire;
          const toolId = meter.committedToolId ?? meter.toolId;
          const anchor = header ?? response ?? (toolId ? toolAt(toolId) : void 0);
          if (!item || !anchor) continue;
          const settled = item.ended || meter.stopped || !meter.controller && meter.nativeEnded !== void 0;
          for (const [attr, arrow, reading, done] of [
            [uploadMarker, "↑ ", item.up, settled || item.uploadEnded],
            [marker2, "↓ ", item.down, settled]
          ]) {
            if (!reading.total) continue;
            const label = decorate(
              anchor,
              attr,
              done ? "settled" : "live",
              reading,
              reading.total + " B",
              (n) => arrow + format(n),
              desired
            );
            const id2 = String(item.id);
            if (label.getAttribute("data-dsh-general-request-id") !== id2) label.setAttribute("data-dsh-general-request-id", id2);
          }
        }
      }
      pruneReadings(desired);
    }
    function schedule() {
      if (!dead && frame === null) frame = window.requestAnimationFrame(reconcile);
    }
    const ownerSelector = assistantSelector + ", " + callSelector;
    const selector = chatSelector + ", " + ownerSelector + ", [data-disclosure-header], [data-sample], " + wrappers;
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
      if (frame !== null) window.cancelAnimationFrame(frame);
      if (animation !== null) window.cancelAnimationFrame(animation);
      for (const record of records.values()) {
        record.detach();
        pausePolling(record);
      }
      window.removeEventListener("resize", schedule);
      pruneReadings(/* @__PURE__ */ new Set());
      style.remove();
    };
  }

  // src/features/tools/interrupt-web.ts
  function interruptRows(value) {
    if (!Array.isArray(value)) return;
    const rows = value.filter((row) => typeof row === "object" && row !== null && "call" in row && typeof row.call === "string" && "batch" in row && typeof row.batch === "string" && "pending" in row && typeof row.pending === "boolean");
    return rows.length === value.length ? rows : void 0;
  }
  function mountInterruptControls() {
    const marker2 = "data-dsh-general-interrupt";
    const seatKey = "data-dsh-general-interrupt-seat";
    const toolSelector = ":is([data-program-call], [data-tool], [data-sample])";
    const toolDock = "[data-composer-dock]";
    const controls = /* @__PURE__ */ new Map();
    const sessions = /* @__PURE__ */ new Map();
    const posts = /* @__PURE__ */ new Set();
    const floating = document.createElement("div");
    floating.setAttribute(seatKey, "floating");
    const style = document.createElement("style");
    style.textContent = `
    [${marker2}] {
      appearance: none; box-sizing: border-box; display: inline-flex; align-items: center;
      justify-content: center; gap: 4px; flex: none; order: 3; margin-inline-start: auto;
      min-block-size: 24px; padding: 0 6px; border: 0; border-radius: var(--dsw-radius-sm, 6px);
      font: inherit; font-size: var(--dsh-content-font-size-secondary, 13px);
      line-height: 1; white-space: nowrap; color: var(--dsw-alias-label-secondary, CanvasText);
      background: transparent; cursor: pointer; touch-action: manipulation;
    }
    [${marker2}]::before {
      content: ''; box-sizing: border-box; inline-size: 8px; block-size: 8px;
      border: 1px solid currentColor; border-radius: 2px;
    }
    @media (hover: hover) {
      [${marker2}]:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, ButtonFace); }
    }
    [${marker2}]:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active, ButtonFace); }
    [${marker2}]:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
    [${marker2}]:disabled { opacity: .5; cursor: default; }
    :is([data-disclosure-header], [data-sample]):has(> [${marker2}]) { display: flex; align-items: center; }
    [data-disclosure-header]:has(> [${marker2}]) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
    [${seatKey}] { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; box-sizing: border-box; }
    [${seatKey}] > [${marker2}] {
      margin: 0; padding: 0 10px; min-block-size: 36px;
      border: 1px solid var(--dsw-alias-interactive-bg-active, ButtonBorder);
      background: var(--dsw-alias-surface-primary, Canvas);
    }
    [${seatKey}="floating"] {
      position: fixed; z-index: 1000; padding: 8px max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) 8px;
      pointer-events: none;
    }
    [${seatKey}="floating"] > [${marker2}] { pointer-events: auto; }
  `;
    document.head.append(style);
    const url = () => new URL("api/dsh-general-enhancements/tool-interrupt", document.baseURI);
    const zh = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith("zh");
    const viewport = window.visualViewport;
    let frame;
    let dead = false;
    function conversations() {
      const chats = activeConversations();
      if (!chats.size && !document.hidden) {
        for (const chat of document.querySelectorAll(chatSelector)) {
          const id = chat.getAttribute(chatKey);
          if (id && !chats.has(id) && visible(chat)) chats.set(id, chat);
        }
      }
      return chats;
    }
    function bounds() {
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      return {
        left,
        top,
        right: left + (viewport?.width ?? document.documentElement.clientWidth),
        bottom: top + (viewport?.height ?? document.documentElement.clientHeight)
      };
    }
    function intersects(node, view) {
      const { left, top, right, bottom, width } = node.getBoundingClientRect();
      return width > 0 && right > view.left && bottom >= view.top && left < view.right && top < view.bottom;
    }
    function reachable(button, view) {
      if (!visible(button)) return false;
      if (button.checkVisibility) {
        if (!button.checkVisibility({ opacityProperty: true })) return false;
      } else for (let node = button; node; node = node.parentElement) {
        if (getComputedStyle(node).opacity === "0") return false;
      }
      const { left, top, right, bottom, width, height } = button.getBoundingClientRect();
      if (!width || !height || left < view.left || top < view.top || right > view.right || bottom > view.bottom) return false;
      for (const [x, y] of [[left + width / 2, top + height / 2], [left + 4, top + 4], [right - 4, bottom - 4]]) {
        if (!button.contains(document.elementFromPoint(x, y))) return false;
      }
      return true;
    }
    function candidates(chat, running, view) {
      const found = /* @__PURE__ */ new Map();
      if (!running.size) return found;
      for (const root of chat.querySelectorAll(callSelector)) {
        const call = root.getAttribute("data-chat-call-id");
        if (!call || !running.has(call) || !inTranscript(root, chat) || root.closest("[data-current-subcall], [data-subcalls]")) continue;
        for (const row of root.querySelectorAll(toolSelector)) {
          if (row.closest(callSelector) !== root || row.closest("[data-current-subcall], [data-subcalls]") || !visible(row)) continue;
          const header = row.hasAttribute("data-sample") ? row : [...row.querySelectorAll(disclosureSelector)].find((node) => node.closest(toolSelector) === row && node.closest(callSelector) === root && visible(node));
          if (!header || !intersects(header, view)) continue;
          const priority = (row.hasAttribute("data-program-call") ? 4 : row.hasAttribute("data-tool") ? 2 : 0) + Number(row.getAttribute("data-state") === "running");
          const anchors = found.get(call) ?? [];
          anchors.push({ header, priority });
          found.set(call, anchors);
        }
      }
      return found;
    }
    function place(button, anchors, chat, view) {
      const focused = document.activeElement === button;
      const inline = anchors.sort((a, b) => b.priority - a.priority).some(({ header }) => {
        if (button.parentElement !== header) header.append(button);
        return reachable(button, view);
      });
      if (!inline) {
        const dock = [...chat.querySelectorAll(toolDock)].find((node) => node.closest(chatSelector) === chat && visible(node));
        if (dock) {
          let seat = dock.querySelector(":scope > [" + seatKey + "]");
          if (!seat) {
            seat = document.createElement("div");
            seat.setAttribute(seatKey, "dock");
            dock.append(seat);
          }
          if (button.parentElement !== seat) seat.append(button);
        }
        if (!dock || !reachable(button, view)) {
          floating.style.bottom = Math.max(0, document.documentElement.clientHeight - view.bottom) + "px";
          floating.style.right = Math.max(0, document.documentElement.clientWidth - view.right) + "px";
          floating.style.maxWidth = Math.max(0, view.right - view.left) + "px";
          if (!floating.isConnected) document.body.append(floating);
          if (button.parentElement !== floating) floating.append(button);
        }
      }
      if (focused && document.activeElement !== button) button.focus({ preventScroll: true });
    }
    function control(state, batch) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute(marker2, "");
      let posting = false;
      let pending = false;
      let failed = false;
      function paint() {
        button.disabled = posting || pending;
        const label = button.disabled ? zh() ? "终止中…" : "Interrupting…" : failed ? zh() ? "终止失败，重试" : "Retry interrupt" : zh() ? "终止" : "Interrupt";
        if (button.textContent !== label) button.textContent = label;
        if (button.title !== label) button.title = label;
      }
      button.addEventListener("keydown", (event) => event.stopPropagation());
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (button.disabled || !state.active || dead) return;
        posting = true;
        failed = false;
        paint();
        const request = new AbortController();
        posts.add(request);
        const timeout = window.setTimeout(() => request.abort(), 12e3);
        try {
          const response = await fetch(url(), {
            method: "POST",
            cache: "no-store",
            signal: request.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ session: state.id, batch })
          });
          if (response.status === 409) state.rows = state.rows.filter((row) => row.batch !== batch);
          else if (response.ok) {
            pending = true;
            state.rows = state.rows.map((row) => row.batch === batch ? { ...row, pending: true } : row);
          } else {
            failed = true;
            if (response.status === 503) {
              pending = false;
              state.rows = state.rows.map((row) => row.batch === batch ? { ...row, pending: false } : row);
            }
          }
        } catch {
          failed = true;
        } finally {
          window.clearTimeout(timeout);
          posts.delete(request);
          posting = false;
          if (!dead) {
            paint();
            clearPoll(state);
            schedule(state, 0);
            renderSoon();
          }
        }
      });
      return { button, update(next) {
        pending = next;
        paint();
      } };
    }
    function clearPoll(state) {
      window.clearTimeout(state.timer);
      state.timer = void 0;
      state.due = Infinity;
      state.request?.abort();
      state.request = void 0;
    }
    function schedule(state, delay) {
      if (dead || !state.active || document.hidden || state.request) return;
      const due = performance.now() + delay;
      if (state.due <= due) return;
      window.clearTimeout(state.timer);
      state.due = due;
      state.timer = window.setTimeout(() => {
        void poll(state);
      }, delay);
    }
    async function poll(state) {
      state.timer = void 0;
      state.due = Infinity;
      if (dead || !state.active || document.hidden) return;
      const request = state.request = new AbortController();
      const timeout = window.setTimeout(() => request.abort(), 2500);
      try {
        const endpoint = url();
        endpoint.searchParams.set("session", state.id);
        const result = await fetch(endpoint, { cache: "no-store", signal: request.signal });
        const rows = result.ok ? interruptRows(await result.json()) : [401, 403, 404].includes(result.status) ? [] : void 0;
        if (rows && state.request === request && !request.signal.aborted) state.rows = rows;
      } catch {
      } finally {
        window.clearTimeout(timeout);
        if (state.request === request) {
          state.request = void 0;
          renderSoon();
          schedule(state, state.rows.length ? 400 : 1e3);
        }
      }
    }
    function render() {
      frame = void 0;
      if (dead || document.hidden) return;
      const chats = conversations();
      for (const [id, state] of sessions) if (!chats.has(id)) {
        state.active = false;
        clearPoll(state);
        for (const entry of controls.get(state)?.values() ?? []) entry.button.remove();
        controls.delete(state);
        if (!state.rows.length) sessions.delete(id);
      }
      const view = bounds();
      for (const [id, chat] of chats) {
        let state = sessions.get(id);
        if (!state) sessions.set(id, state = { id, rows: [], active: false, timer: void 0, due: Infinity, request: void 0 });
        if (!state.active) {
          state.active = true;
          schedule(state, 0);
        }
        const entries = controls.get(state) ?? /* @__PURE__ */ new Map();
        const batches = /* @__PURE__ */ new Map();
        const anchors = candidates(chat, new Set(state.rows.map((row) => row.call)), view);
        for (const row of state.rows) {
          let batch = batches.get(row.batch);
          if (!batch) batches.set(row.batch, batch = { pending: row.pending, anchors: [] });
          batch.anchors.push(...anchors.get(row.call) ?? []);
        }
        for (const [batch, entry] of entries) if (!batches.has(batch)) {
          entry.button.remove();
          entries.delete(batch);
        }
        for (const [batch, { pending, anchors: anchors2 }] of batches) {
          let entry = entries.get(batch);
          if (!entry) entries.set(batch, entry = control(state, batch));
          entry.update(pending);
          place(entry.button, anchors2, chat, view);
        }
        if (entries.size) controls.set(state, entries);
        else controls.delete(state);
      }
      const offscreen = [...sessions.values()].filter((state) => !state.active);
      for (const state of offscreen.slice(0, Math.max(0, offscreen.length - 32))) sessions.delete(state.id);
      document.querySelectorAll("[" + seatKey + "]:empty").forEach((seat) => seat.remove());
    }
    function renderSoon() {
      if (!dead && !document.hidden && frame === void 0) frame = window.requestAnimationFrame(render);
    }
    const structural = [toolSelector, callSelector, chatSelector, toolDock, disclosureSelector].join(",");
    const observe = new MutationObserver((changes) => {
      if (!changes.some((change) => change.type === "attributes" ? change.target instanceof Element && !change.target.hasAttribute(seatKey) && (change.target.closest(chatSelector) || change.target.querySelector(structural)) : [...change.addedNodes, ...change.removedNodes].some((node) => node instanceof Element && (node.matches(structural) || node.querySelector(structural) || !node.isConnected && node.hasAttribute(marker2))))) return;
      renderSoon();
      const running = toolSelector + '[data-state="running"]';
      const starting = changes.some((change) => change.attributeName === "data-state" ? change.target instanceof Element && change.target.matches(running) : [...change.addedNodes].some((node) => node instanceof Element && (node.matches(running) || node.querySelector(running))));
      if (starting) {
        for (const state of sessions.values()) if (!state.rows.length) schedule(state, 60);
      }
    });
    observe.observe(document.documentElement, {
      subtree: true,
      attributes: true,
      childList: true,
      attributeFilter: [
        "data-state",
        "hidden",
        "aria-hidden",
        "inert",
        "class",
        "style",
        "open",
        "lang",
        "data-content-phase",
        "data-chat-motion",
        "data-turn-process-hidden",
        "data-turn-process-inline",
        "data-chat-call-id",
        chatKey
      ]
    });
    function visibilityChanged() {
      if (document.hidden) {
        if (frame !== void 0) window.cancelAnimationFrame(frame);
        frame = void 0;
        for (const state of sessions.values()) clearPoll(state);
      } else {
        renderSoon();
        for (const state of sessions.values()) schedule(state, 0);
      }
    }
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("scroll", renderSoon, { capture: true, passive: true });
    window.addEventListener("resize", renderSoon);
    viewport?.addEventListener("scroll", renderSoon);
    viewport?.addEventListener("resize", renderSoon);
    renderSoon();
    return () => {
      dead = true;
      observe.disconnect();
      if (frame !== void 0) window.cancelAnimationFrame(frame);
      for (const state of sessions.values()) clearPoll(state);
      for (const request of posts) request.abort();
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("scroll", renderSoon, true);
      window.removeEventListener("resize", renderSoon);
      viewport?.removeEventListener("scroll", renderSoon);
      viewport?.removeEventListener("resize", renderSoon);
      for (const entries of controls.values()) for (const entry of entries.values()) entry.button.remove();
      document.querySelectorAll("[" + seatKey + "]").forEach((seat) => seat.remove());
      style.remove();
    };
  }

  // src/features/steering-dock/web.ts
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

  // src/web/index.ts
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
