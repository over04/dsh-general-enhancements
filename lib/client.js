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
        const zh2 = (document.documentElement.lang || navigator.language).toLowerCase().startsWith("zh");
        const name = zh2 ? "编辑消息" : "Edit message";
        const label = zh2 ? "展开编辑" : "Expand editor";
        title.textContent = name;
        bar.hidden = !open;
        saveLabel.data = zh2 ? "保存" : "Save";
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
      if (frame !== null || !records.some((record2) => record2.type === "attributes" && (record2.target === document.documentElement || record2.target instanceof Element && record2.target.matches("[data-composer-input], [data-content-phase]")) || [...record2.addedNodes, ...record2.removedNodes].some((node) => node instanceof Element && (node.matches(cardSelector + ", [data-composer-input], [" + marker + "]") || node.querySelector(cardSelector + ", [data-composer-input]"))))) return;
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
      if (records.some((record2) => record2.type === "attributes" || [...record2.addedNodes, ...record2.removedNodes].some((node) => node instanceof Element && (node.matches(selector) || node.querySelector(selector))))) schedule();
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
    function pausePolling(record2) {
      for (const meter of record2.meters.values()) {
        if (meter.controller) meter.paused = true;
        halt(meter);
      }
    }
    function startPolling(record2, meter) {
      if (meter.controller) return;
      meter.paused = false;
      meter.controller = new AbortController();
      void poll(record2, meter, meter.controller);
    }
    function pruneReadings(desired) {
      for (const label of mountedLabels) if (!desired.has(label)) {
        painting.delete(label);
        label.remove();
      }
      mountedLabels = desired;
      document.querySelectorAll(metaSelector + ":empty, " + railSelector + ":empty").forEach((seat) => seat.remove());
    }
    function follow(record2, turn, step) {
      const key = stepKey(turn, step);
      let meter = record2.meters.get(key);
      if (!meter) {
        meter = { key, turn, step, allow: true, counters: /* @__PURE__ */ new Map() };
        record2.meters.set(key, meter);
      }
      if (meter.allow) startPolling(record2, meter);
      return meter;
    }
    function rememberTool(record2, { turn, step, callId }) {
      if (typeof turn !== "number" || typeof step !== "number" || !callId) return false;
      const meter = record2.meters.get(stepKey(turn, step));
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
    function resumeSteps(record2) {
      const entries = record2.source.getSnapshot().entries;
      for (let i = entries.length - 1; i >= 0; i--) {
        const event = entries[i].event;
        if (event.type === "step/end" || event.type === "turn/end" || event.type === "assistant/message") break;
        if (event.type === "step/start" && typeof event.data.turn === "number" && typeof event.data.step === "number") {
          follow(record2, event.data.turn, event.data.step);
          break;
        }
      }
      if ([...record2.meters.values()].some((meter) => !meter.committedToolId)) {
        for (const { event } of entries) if (event.type === "tool/call") rememberTool(record2, event.data);
      }
      for (const meter of record2.meters.values()) {
        if (!meter.paused) continue;
        meter.nativeEnded ??= performance.now();
        meter.allow = false;
        startPolling(record2, meter);
      }
    }
    function settleStep(record2, turn, step) {
      if (typeof turn !== "number" || typeof step !== "number" || !Number.isSafeInteger(turn) || !Number.isSafeInteger(step)) return;
      const key = stepKey(turn, step);
      const existing = record2.meters.get(key);
      const meter = existing ?? follow(record2, turn, step);
      if (!meter.controller && !meter.wire && !meter.finalProbe) {
        meter.finalProbe = true;
        meter.allow = true;
        follow(record2, turn, step);
      }
      meter.nativeEnded ??= performance.now();
      meter.allow = false;
    }
    function consume(record2, change) {
      if (!change) return;
      if (change.kind === "replace") {
        pausePolling(record2);
        resumeSteps(record2);
        schedule();
        return;
      }
      if (change.kind === "settle-assistant") {
        if (document.hidden) return;
        const event = change.entry?.event;
        if (event?.type === "assistant/message") settleStep(record2, event.data.turn, event.data.step);
        for (const meter of record2.meters.values()) if (meter.attempt === String(change.attemptId)) {
          meter.nativeEnded ??= performance.now();
          meter.allow = false;
        }
        return;
      }
      if (change.kind !== "append" || document.hidden) return;
      let changed = false;
      for (const { event } of change.entries) {
        const { turn, step } = event.data ?? {};
        if (event.type === "step/start" && typeof turn === "number" && typeof step === "number") follow(record2, turn, step);
        if (event.type === "assistant/message") settleStep(record2, turn, step);
        if (event.type === "tool/call" && rememberTool(record2, event.data)) changed = true;
        if (event.type === "turn/end") {
          for (const meter2 of record2.meters.values()) if (meter2.turn === turn) {
            meter2.nativeEnded ??= performance.now();
            meter2.allow = false;
            meter2.stopped = /^(aborted|interrupted)$/.test(event.data.reason?.kind ?? "");
          }
          changed = true;
        }
        if (event.type === "step/end" && typeof turn === "number" && typeof step === "number") {
          const meter2 = record2.meters.get(stepKey(turn, step));
          if (meter2) {
            meter2.nativeEnded ??= performance.now();
            meter2.allow = false;
          }
        }
        if (event.type === "llm/retry" && typeof turn === "number" && typeof step === "number") {
          const meter2 = record2.meters.get(stepKey(turn, step));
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
          follow(record2, turn, step);
          changed = true;
        }
        if (event.type !== "assistant/live-chunk" || typeof turn !== "number" || typeof step !== "number") continue;
        const { attemptId: attemptId2, chunk } = event.data;
        const meter = follow(record2, turn, step);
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
    async function poll(record2, meter, controller) {
      if (controller.signal.aborted) return;
      try {
        const url = new URL(modelWirePath.slice(1), document.baseURI);
        url.searchParams.set("session", record2.id);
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
      if (!controller.signal.aborted) meter.timer = window.setTimeout(() => poll(record2, meter, controller), meter.wire ? 160 : 100);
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
        const text2 = format2(reading.shown);
        if (label.textContent !== text2) label.textContent = text2;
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
      const text2 = format2(reading.shown);
      if (label.textContent !== text2) label.textContent = text2;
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
      const zh2 = (document.documentElement.lang || navigator.language).startsWith("zh");
      const fallback = meter.output.profile === "fallback";
      const title = zh2 ? (kind === "tool" ? "工具调用 Token" : "输出 Token") + (fallback ? "（通用分词估算）" : "（按模型分词估算）") : (kind === "tool" ? "Tool-call tokens" : "Output tokens") + (fallback ? " (generic tokenizer)" : " (model tokenizer)");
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
          const record2 = { id, source, meters, detach: () => unsubscribe() };
          const unsubscribe = source.subscribe(() => consume(record2, source.getSnapshot().change));
          records.set(id, record2);
          resumeSteps(record2);
        }
      }
      const desired = /* @__PURE__ */ new Set();
      for (const [id, record2] of records) {
        const chat = views.get(id);
        if (!chat) {
          record2.detach();
          pausePolling(record2);
          records.delete(id);
          continue;
        }
        if (!record2.meters.size) continue;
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
        for (const meter of record2.meters.values()) {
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
        for (const record2 of records.values()) {
          record2.detach();
          pausePolling(record2);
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
      for (const record2 of records.values()) {
        record2.detach();
        pausePolling(record2);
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
    const toolSelector = ":is([data-program-call], [data-tool], [data-sample])";
    const headingSelector = disclosureSelector + ", [data-sample]";
    const subcallSelector = "[data-current-subcall], [data-subcalls]";
    const controls2 = /* @__PURE__ */ new Map();
    const sessions = /* @__PURE__ */ new Map();
    const posts = /* @__PURE__ */ new Set();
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
    :is([data-disclosure-header], [data-sample]):not([hidden]):has(> [${marker2}]) { display: flex; align-items: center; }
    [data-disclosure-header]:has(> [${marker2}]) > [data-disclosure-row] { flex: 1 1 0; min-inline-size: 0; }
    :is([data-disclosure-header], [data-sample]):has(> [${marker2}]) >
        :is([data-dsh-general-metric-rail], [data-dsh-general-tool-duration]) {
      flex-shrink: 1; min-inline-size: 0; overflow: hidden; text-overflow: ellipsis;
    }
  `;
    document.head.append(style);
    const url = () => new URL("api/dsh-general-enhancements/tool-interrupt", document.baseURI);
    const zh2 = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith("zh");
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
    function toolHeadings(chat, running) {
      const headings = /* @__PURE__ */ new Map();
      if (!running.size) return headings;
      for (const root of chat.querySelectorAll(callSelector)) {
        const call = root.getAttribute("data-chat-call-id");
        if (!call || !running.has(call) || headings.has(call) || !inTranscript(root, chat) || root.closest(subcallSelector)) continue;
        const heading = root.matches("[data-sample]") ? root : [...root.querySelectorAll(headingSelector)].find((node) => node.closest(callSelector) === root && node.closest(toolSelector)?.closest(callSelector) === root && !node.closest(subcallSelector));
        if (heading) headings.set(call, heading);
      }
      return headings;
    }
    function place(button, heading) {
      if (!heading) button.remove();
      else if (button.parentElement !== heading) {
        const focused = document.activeElement === button;
        heading.append(button);
        if (focused) button.focus({ preventScroll: true });
      }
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
        const label = button.disabled ? zh2() ? "终止中…" : "Interrupting…" : failed ? zh2() ? "终止失败，重试" : "Retry interrupt" : zh2() ? "终止" : "Interrupt";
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
        for (const entry of controls2.get(state)?.values() ?? []) entry.button.remove();
        controls2.delete(state);
        if (!state.rows.length) sessions.delete(id);
      }
      for (const [id, chat] of chats) {
        let state = sessions.get(id);
        if (!state) sessions.set(id, state = { id, rows: [], owners: /* @__PURE__ */ new Map(), active: false, timer: void 0, due: Infinity, request: void 0 });
        if (!state.active) {
          state.active = true;
          schedule(state, 0);
        }
        const entries = controls2.get(state) ?? /* @__PURE__ */ new Map();
        const batches = /* @__PURE__ */ new Map();
        const headings = toolHeadings(chat, new Set(state.rows.map((row) => row.call)));
        for (const row of state.rows) {
          let batch = batches.get(row.batch);
          if (!batch) batches.set(row.batch, batch = { pending: row.pending, calls: /* @__PURE__ */ new Set() });
          batch.calls.add(row.call);
        }
        for (const batch of state.owners.keys()) if (!batches.has(batch)) state.owners.delete(batch);
        for (const [batch, entry] of entries) if (!batches.has(batch)) {
          entry.button.remove();
          entries.delete(batch);
        }
        for (const [batch, { pending, calls }] of batches) {
          let entry = entries.get(batch);
          if (!entry) entries.set(batch, entry = control(state, batch));
          let owner = state.owners.get(batch);
          if (!owner || !calls.has(owner)) {
            owner = [...calls].find((call) => headings.has(call));
            if (owner) state.owners.set(batch, owner);
            else state.owners.delete(batch);
          }
          entry.update(pending);
          place(entry.button, owner ? headings.get(owner) : void 0);
        }
        if (entries.size) controls2.set(state, entries);
        else controls2.delete(state);
      }
      const offscreen = [...sessions.values()].filter((state) => !state.active);
      for (const state of offscreen.slice(0, Math.max(0, offscreen.length - 32))) sessions.delete(state.id);
    }
    function renderSoon() {
      if (!dead && !document.hidden && frame === void 0) frame = window.requestAnimationFrame(render);
    }
    const structural = [toolSelector, callSelector, chatSelector, headingSelector].join(",");
    const observe = new MutationObserver((changes) => {
      if (!changes.some((change) => change.type === "attributes" ? change.target instanceof Element && (change.target.closest(chatSelector) || change.target.querySelector(structural)) : [...change.addedNodes, ...change.removedNodes].some((node) => node instanceof Element && (node.matches(structural) || node.querySelector(structural) || !node.isConnected && node.hasAttribute(marker2))))) return;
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
    renderSoon();
    return () => {
      dead = true;
      observe.disconnect();
      if (frame !== void 0) window.cancelAnimationFrame(frame);
      for (const state of sessions.values()) clearPoll(state);
      for (const request of posts) request.abort();
      document.removeEventListener("visibilitychange", visibilityChanged);
      for (const entries of controls2.values()) for (const entry of entries.values()) entry.button.remove();
      style.remove();
    };
  }

  // src/features/plugin-updates/service.ts
  function record(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
  }

  // src/features/plugin-updates/batch-protocol.ts
  var bulkProtocol = 2;
  var bulkPath = "/api/dsh-general-enhancements/plugin-updates";
  var tabHeader = "x-dsh-general-bulk-tab";
  var tabKey = "dsh-general-enhancements.bulk-tab";
  var draftKey = "dsh-general-enhancements.bulk-draft";
  var dialogKey = "dsh-general-enhancements.bulk-dialog";
  var phases = ["idle", "refreshing", "ready", "running", "done", "error"];
  var messages = ["refresh", "busy", "stopped", "changed", "attention"];
  var badRequests = ["tab", "body", "action", "selection"];
  var statuses = [
    "queued",
    "starting",
    "checking",
    "removing",
    "installing",
    "restoring",
    "applied",
    "restart",
    "stale",
    "failed",
    "restored",
    "restore-failed",
    "approval",
    "cancelled",
    "unknown",
    "not-run"
  ];
  var maxSelection = 2048;
  function validSelection(value) {
    return Array.isArray(value) && value.length <= maxSelection && value.every((index, i) => Number.isSafeInteger(index) && index >= 0 && index < maxSelection && (i === 0 || value[i - 1] < index));
  }
  var cleanView = () => ({ phase: "idle", protocol: bulkProtocol, items: [], jobs: [], stale: false, stop: false, unread: false });
  function validTab(value) {
    return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
  }
  function validTicket(value) {
    return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
  }
  function match(choices, value) {
    return choices.find((choice) => choice === value);
  }
  function decodeBadRequest(raw) {
    const value = record(raw);
    return value?.protocol === bulkProtocol ? match(badRequests, value.error) : void 0;
  }
  function text(value, limit) {
    return typeof value === "string" && value.length > 0 && value.length <= limit ? value : void 0;
  }
  function decodeItem(raw) {
    const value = record(raw), name = text(value?.name, 256), from = text(value?.from, 256), to = text(value?.to, 256);
    if (!name || !from || !to || !value || value.kind !== "registry" && value.kind !== "git") return;
    const names = record(value.title);
    const title = text(value.title, 512) ?? (names ? Object.fromEntries(Object.entries(names).slice(0, 64).flatMap(([key, label]) => {
      const checked = text(label, 512);
      return checked ? [[key, checked]] : [];
    })) : void 0);
    return { name, from, to, kind: value.kind, title, authority: text(value.authority, 255) };
  }
  function decodeView(raw) {
    const value = record(raw), phase = match(phases, value?.phase);
    if (!value || !phase || !Array.isArray(value.items) || !Array.isArray(value.jobs)) throw Error("invalid batch receipt");
    const items = value.items.map(decodeItem);
    const jobs = value.jobs.map((raw2) => {
      const job = record(raw2), item = decodeItem(job?.item), status = match(statuses, job?.status);
      return item && status ? { item, status, oldVersionRestored: job?.oldVersionRestored === true } : void 0;
    });
    if (!items.every((item) => item !== void 0) || !jobs.every((job) => job !== void 0)) throw Error("invalid batch items");
    return {
      phase,
      protocol: value.protocol === bulkProtocol ? bulkProtocol : void 0,
      ticket: validTicket(value.ticket) ? value.ticket : void 0,
      items,
      jobs,
      stale: value.stale === true,
      stop: value.stop === true,
      unread: value.unread === true,
      message: match(messages, value.message)
    };
  }

  // src/features/plugin-updates/browser.ts
  function getStored(key) {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function setStored(key, value) {
    try {
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, value);
    } catch {
    }
  }
  function tabId() {
    const current = getStored(tabKey);
    if (validTab(current)) return current;
    const id = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
    setStored(tabKey, id);
    return id;
  }
  function bulkEndpoint(base, origin2) {
    const url = new URL(bulkPath.slice(1), base);
    if (url.origin !== origin2) throw Error("invalid update service origin");
    return url;
  }
  function selection(view) {
    if (view.phase !== "ready" || !view.ticket) return [];
    try {
      const saved = JSON.parse(getStored(draftKey) ?? "null");
      if (saved?.ticket === view.ticket && validSelection(saved.selected) && saved.selected.every((index) => index < view.items.length)) return saved.selected;
    } catch {
    }
    return view.items.map((_, index) => index);
  }
  var BulkClient = class {
    id = tabId();
    state = { view: cleanView(), selected: [], pending: false, tracking: false };
    listeners = /* @__PURE__ */ new Set();
    active;
    visible = false;
    recovering = false;
    disposed = false;
    timer;
    get = () => this.state;
    subscribe = (listener) => {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    };
    patch(update) {
      if (this.disposed) return;
      this.state = { ...this.state, ...update };
      for (const listener of this.listeners) listener();
    }
    monitor(visible2, recovering = false) {
      this.visible = visible2;
      if (recovering) {
        this.recovering = true;
        this.patch({ pending: true });
        void this.request();
      }
      if (!visible2) window.clearTimeout(this.timer);
      else if (!recovering) this.schedule();
    }
    preview = () => {
      if (this.state.tracking || this.state.view.phase === "running") return;
      this.recovering = false;
      void this.request({ action: "preview" });
    };
    retry = () => {
      if (this.state.tracking || this.state.view.phase === "running") void this.request();
      else this.preview();
    };
    changeSelection(selected) {
      const { pending, view, tracking } = this.state;
      if (pending || tracking || view.phase !== "ready" || view.stale || !view.ticket) return;
      setStored(draftKey, JSON.stringify({ ticket: view.ticket, selected }));
      this.patch({ selected });
    }
    select = (index, checked) => {
      const { selected, view } = this.state;
      if (!Number.isInteger(index) || index < 0 || index >= view.items.length) return;
      this.changeSelection(checked ? [.../* @__PURE__ */ new Set([...selected, index])].sort((a, b) => a - b) : selected.filter((i) => i !== index));
    };
    selectAll = (checked) => this.changeSelection(checked ? this.state.view.items.map((_, index) => index) : []);
    start = () => {
      const { view, selected, problem, tracking, pending } = this.state;
      if (view.phase === "ready" && view.protocol === bulkProtocol && view.ticket && !view.stale && !problem && !tracking && !pending && selected.length) {
        void this.request({ action: "start", ticket: view.ticket, selected: [...selected] });
      }
    };
    stop = () => {
      const view = this.state.view;
      if (view.phase === "running" && view.ticket) void this.request({ action: "stop", ticket: view.ticket });
    };
    dispose() {
      this.disposed = true;
      window.clearTimeout(this.timer);
      this.active?.abort();
      this.listeners.clear();
    }
    schedule() {
      window.clearTimeout(this.timer);
      if (this.disposed || !this.visible) return;
      const { problem, view, tracking } = this.state;
      if (problem === "access" || problem === "route" || problem === "service" || problem === "request" || problem === "version") return;
      const busy = view.phase === "running" || view.phase === "refreshing" && !problem;
      if (tracking || busy || this.recovering && (problem === "timeout" || problem === "connection")) {
        this.timer = window.setTimeout(() => {
          void this.request();
        }, problem || document.hidden ? 2200 : 600);
      }
    }
    async request(action) {
      if (this.disposed || this.state.write || !action && this.active) return;
      window.clearTimeout(this.timer);
      if (action) {
        this.active?.abort();
        this.patch({
          pending: true,
          write: action.action,
          problem: void 0,
          status: void 0,
          issue: void 0,
          ...action.action === "start" ? { tracking: true } : {},
          ...action.action === "preview" ? { view: cleanView(), selected: [] } : {}
        });
      } else if (this.state.problem) this.patch({ pending: true });
      const control = this.active = new AbortController();
      const timeout = window.setTimeout(() => control.abort(), 7e3);
      let stage = "route";
      try {
        const endpoint = bulkEndpoint(document.baseURI, location.origin);
        const headers = { [tabHeader]: this.id };
        if (action) headers["content-type"] = "application/json";
        stage = "network";
        const response = await fetch(endpoint, {
          method: action ? "POST" : "GET",
          cache: "no-store",
          credentials: "same-origin",
          headers,
          redirect: "manual",
          signal: control.signal,
          ...action ? { body: JSON.stringify(action) } : {}
        });
        if (this.active !== control || this.disposed) return;
        stage = "response";
        const http = response.status;
        if (http === 401 || http === 403) {
          this.patch({ problem: "access", status: http });
          return;
        }
        if (http === 404 || http === 405 || response.type === "opaqueredirect") {
          this.patch({ problem: "route", status: http || void 0 });
          return;
        }
        const isJSON = /^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "");
        if (http === 400) {
          const issue = isJSON ? decodeBadRequest(await response.json().catch(() => void 0)) : void 0;
          if (this.active !== control || this.disposed) return;
          this.patch({
            problem: "request",
            status: http,
            issue,
            ...issue && action?.action === "start" ? { tracking: false } : {}
          });
          return;
        }
        if (!response.ok && http !== 409) {
          this.patch({ problem: "service", status: http });
          return;
        }
        if (!isJSON) {
          this.patch({ problem: "route", status: http });
          return;
        }
        const view = decodeView(await response.json());
        if (this.active !== control || this.disposed) return;
        const missing = view.phase === "idle" && (this.recovering || this.state.tracking);
        this.patch({
          view,
          selected: selection(view),
          tracking: view.phase === "running",
          problem: view.protocol !== bulkProtocol ? "version" : missing ? "missing" : void 0,
          status: void 0,
          issue: void 0
        });
        this.recovering = false;
      } catch {
        if (this.active === control) {
          const problem = control.signal.aborted ? "timeout" : stage === "route" ? "route" : stage === "response" ? "service" : "connection";
          this.patch({ problem, status: void 0 });
        }
      } finally {
        window.clearTimeout(timeout);
        if (this.active === control) {
          this.active = void 0;
          this.patch({ pending: false, write: void 0 });
          this.schedule();
        }
      }
    }
  };

  // src/features/plugin-updates/installed.ts
  var toolbarSelector = '[data-plugin-toolbar][data-plugin-header-part="toolbar"]';
  var refreshSelector = '[data-icon="dsw-icon-refresh-outline-regular"]';
  var installedAnchor = "data-dsh-general-installed-updates";
  function watchInstalled(doc, publish) {
    let anchor = null;
    let toolbar = null;
    let frame = 0;
    function clear() {
      toolbar = null;
      if (anchor) {
        anchor.remove();
        anchor = null;
        publish(null);
      }
    }
    function choose() {
      frame = 0;
      if (toolbar?.isConnected && !toolbar.hidden && anchor?.parentElement === toolbar) return;
      clear();
      for (const candidate of doc.querySelectorAll(toolbarSelector)) {
        if (candidate.hidden || candidate.querySelector("[" + installedAnchor + "]")) continue;
        const refresh = candidate.querySelector(refreshSelector)?.closest("button");
        if (!refresh) continue;
        let beside = refresh;
        while (beside.parentElement && beside.parentElement !== candidate) beside = beside.parentElement;
        if (beside.parentElement !== candidate) continue;
        anchor = doc.createElement("span");
        anchor.setAttribute(installedAnchor, "");
        candidate.insertBefore(anchor, beside.nextSibling);
        toolbar = candidate;
        publish(anchor);
        break;
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(choose);
    };
    const observer = new MutationObserver((mutations) => {
      if (toolbar?.isConnected && !toolbar.hidden && anchor?.parentElement === toolbar) return;
      if (anchor || mutations.some(
        (item) => item.target instanceof Element && item.target.closest(toolbarSelector) || [...item.addedNodes].some((node) => node instanceof Element && (node.matches(toolbarSelector) || node.querySelector(toolbarSelector) !== null))
      )) schedule();
    });
    observer.observe(doc.body ?? doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    choose();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      clear();
    };
  }

  // src/features/plugin-updates/web.ts
  function isComponent(value) {
    return typeof value === "function" || typeof record(value)?.$$typeof === "symbol";
  }
  function primitives(raw) {
    const value = record(raw);
    if (value && ["Button", "Modal", "Tag", "Tooltip", "IconDownloadOutlineRegular", "IconChevronRightOutlineRegular"].every((key) => isComponent(value[key]))) return value;
  }
  var zh = {
    action: "全部更新",
    title: "更新插件",
    result: "更新结果",
    checkingVersions: "正在检查更新…",
    available: "暂无可更新的插件",
    unread: "部分来源无法检查",
    retry: "重试",
    changed: "更新列表已变更，请重新检查。",
    error: "无法检查更新。",
    busy: "另一个窗口正在更新。",
    cancel: "取消",
    update: "开始更新",
    selectAll: "全选",
    clear: "取消全选",
    done: "完成",
    close: "关闭",
    stop: "停止队列",
    stopping: "等待当前项完成…",
    connecting: "正在读取更新状态…",
    disconnected: "暂时未能读取更新进度，正在重试。",
    network: "无法加载更新列表，请重试。",
    timeout: "读取更新服务超时。",
    badRoute: "更新服务地址不可用，请重新加载 DSH 页面。",
    access: "当前 DSH 连接无权访问更新服务，请在所有者连接下打开。",
    version: "网页与 DSH 宿主的更新插件版本不一致，请重载 DSH 后再试。",
    request: "DSH 未接受这次更新请求，请重新检查列表。",
    tab: "更新窗口标识未送达 DSH，请检查反向代理是否转发请求头。",
    body: "DSH 收到的更新请求不完整，请重试。",
    selection: "勾选项与当前列表不一致，请重新检查。",
    missing: "找不到上次的更新状态。没有自动重试，请重新检查。",
    unavailable: "更新服务返回错误。",
    source: "来源",
    registry: "npm",
    index: "Git 索引",
    restoredOld: "已恢复旧版",
    queued: "排队中",
    starting: "正在检查",
    checking: "正在检查",
    removing: "正在移除旧版",
    installing: "正在安装",
    restoring: "正在回退",
    applied: "已更新",
    restart: "待重启",
    stale: "已跳过",
    failed: "更新失败，旧版仍在",
    restored: "已回退",
    "restore-failed": "回退失败",
    approval: "待批准构建脚本",
    cancelled: "已取消",
    unknown: "未能确认结果",
    "not-run": "未执行"
  };
  var en = {
    action: "Update all",
    title: "Update plugins",
    result: "Update results",
    checkingVersions: "Checking for updates…",
    available: "No updates available",
    unread: "Could not check some sources",
    retry: "Retry",
    changed: "The list changed. Check again.",
    error: "Could not check for updates.",
    busy: "Another window is updating plugins.",
    cancel: "Cancel",
    update: "Start update",
    selectAll: "Select all",
    clear: "Clear selection",
    done: "Done",
    close: "Close",
    stop: "Stop queue",
    stopping: "Finishing current update…",
    connecting: "Reading update status…",
    disconnected: "Could not read update progress. Retrying…",
    network: "Could not load the update list. Try again.",
    timeout: "The update service timed out.",
    badRoute: "The update service address is unavailable. Reload DSH.",
    access: "This DSH connection cannot access the update service. Open it as the owner.",
    version: "The page and DSH Host have different update plugin versions. Reload DSH and try again.",
    request: "DSH rejected this update request. Check the list again.",
    tab: "DSH did not receive the update window ID. Check that your proxy forwards request headers.",
    body: "DSH received an incomplete update request. Try again.",
    selection: "The selection no longer matches the list. Check again.",
    missing: "The previous update state was not found. Nothing was retried.",
    unavailable: "The update service returned an error.",
    source: "Source",
    registry: "npm",
    index: "Git index",
    restoredOld: "Previous version restored",
    queued: "Queued",
    starting: "Checking",
    checking: "Checking",
    removing: "Removing old version",
    installing: "Installing",
    restoring: "Rolling back",
    applied: "Updated",
    restart: "Restart required",
    stale: "Skipped",
    failed: "Failed; old version still installed",
    restored: "Rolled back",
    "restore-failed": "Rollback failed",
    approval: "Build approval required",
    cancelled: "Cancelled",
    unknown: "Result unverified",
    "not-run": "Not run"
  };
  var language = () => (document.documentElement.lang || navigator.language).startsWith("zh") ? zh : en;
  var css = [
    "[data-dsh-general-installed-updates]{display:inline-flex;flex:none}",
    ".dge-bulk-list{list-style:none;margin:0;padding:0;max-block-size: min(48vh,380px);overflow:auto}",
    ".dge-bulk-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 12px;padding:10px 0;min-width:0}",
    ".dge-bulk-row + .dge-bulk-row{border-top:.5px solid var(--dsw-alias-border-neutral,#80808033)}",
    ".dge-bulk-row > div{flex:1 1 130px;min-width:0}",
    ".dge-bulk-select{display:flex;align-items:center;gap:8px;min-inline-size:0}",
    ".dge-bulk-select label{min-inline-size:0;overflow-wrap:anywhere}",
    ".dge-bulk-select input{flex:none}",
    ".dge-bulk-fallback-check{display:inline-flex;gap:8px;align-items:center;cursor:pointer;font-size:13px}",
    ".dge-bulk-fallback-check input{accent-color:var(--dsw-alias-label-primary);width:14px;height:14px}",
    ".dge-bulk-select-tools{display:flex;justify-content:flex-end;margin-block-end:2px}",
    ".dge-bulk-label{display:block;margin-bottom:3px;font-size:13px;font-weight:500;overflow-wrap:anywhere}",
    ".dge-bulk-meta{display:flex;align-items:center;flex-wrap:wrap;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary)}",
    ".dge-bulk-meta [data-old]{text-decoration:line-through;text-decoration-color:var(--dsw-alias-label-tertiary)}",
    ".dge-bulk-state{margin:0;font-size:13px;color:var(--dsw-alias-label-secondary)}",
    ".dge-bulk-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}",
    "@media(max-width:570px){[data-dsh-general-installed-updates] .dge-bulk-text{display:none}}"
  ].join("\n");
  var tones = {
    applied: "success",
    restart: "info",
    starting: "info",
    checking: "info",
    removing: "info",
    installing: "info",
    restoring: "info",
    failed: "warning",
    restored: "warning",
    "restore-failed": "warning",
    approval: "warning",
    unknown: "warning"
  };
  var Surface = class {
    constructor(client) {
      this.client = client;
      this.state = { anchor: null, visible: getStored(dialogKey) === "open" };
    }
    state = { anchor: null, visible: false };
    listeners = /* @__PURE__ */ new Set();
    restore = () => this.client.monitor(this.state.visible, this.state.visible);
    get = () => this.state;
    subscribe = (listener) => {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    };
    patch(update) {
      this.state = { ...this.state, ...update };
      for (const listener of this.listeners) listener();
    }
    anchor = (anchor) => this.patch({ anchor });
    show = () => {
      setStored(dialogKey, "open");
      this.patch({ visible: true });
      this.client.monitor(true);
      const { phase } = this.client.get().view;
      if (phase !== "running" && phase !== "refreshing" && !this.client.get().tracking) this.client.preview();
    };
    hide = () => {
      const state = this.client.get();
      if ((state.view.phase === "running" || state.tracking) && !state.problem) return;
      setStored(dialogKey, null);
      this.client.monitor(false);
      this.patch({ visible: false });
    };
  };
  function displayTitle(item) {
    const { title } = item;
    if (typeof title === "string") return title;
    const locale = (document.documentElement.lang || navigator.language).toLowerCase();
    return title?.[locale] ?? title?.[locale.split("-")[0]] ?? title?.en ?? item.name;
  }
  function origin(item, t) {
    const label = item.kind === "git" ? t.index : t.registry;
    return item.authority ? label + " · " + item.authority : label;
  }
  function controls(client, surface, react, portal, ui) {
    const { createElement: h, Fragment, useSyncExternalStore } = react;
    const { Button, Modal, Tag, Tooltip, IconDownloadOutlineRegular: Download, IconChevronRightOutlineRegular: Right } = ui;
    const Checkbox = ui.Checkbox ?? ((props) => h(
      "label",
      { className: "dge-bulk-fallback-check" },
      h("input", {
        type: "checkbox",
        checked: props.checked,
        disabled: props.disabled,
        onChange: (event) => props.onChange(event.target.checked)
      }),
      props.label
    ));
    function Overlay() {
      const t = language();
      const { anchor, visible: visible2 } = useSyncExternalStore(surface.subscribe, surface.get);
      const { view, selected, pending, write, problem, status: http, issue, tracking } = useSyncExternalStore(client.subscribe, client.get);
      const { phase, jobs, stop, items } = view;
      const running = phase === "running", done = phase === "done", ready = phase === "ready" && !view.stale;
      const checking = phase === "refreshing" || write === "preview";
      const warning = problem === "connection" ? tracking ? t.disconnected : t.network : problem === "timeout" ? t.timeout : problem === "route" ? t.badRoute : problem === "service" ? t.unavailable : problem === "access" ? t.access : problem === "version" ? t.version : problem === "request" ? issue === "tab" ? t.tab : issue === "body" ? t.body : issue === "selection" ? t.selection : t.request : problem === "missing" ? t.missing : view.message === "busy" ? t.busy : phase === "error" || phase === "ready" && view.stale ? view.message === "changed" || view.stale ? t.changed : t.error : ready && view.unread ? t.unread : void 0;
      const canRetry = !!problem || phase === "error" || !!view.stale && !done;
      const checked = new Set(selected);
      const allChecked = items.length > 0 && items.length === checked.size;
      const toolbar = anchor && portal(h(
        Tooltip,
        { label: t.action, side: "bottom", portal: true, delayMs: 500, focusDelayMs: 500 },
        h(
          Button,
          {
            variant: "outline",
            size: "sm",
            icon: h(Download, { size: 14 }),
            "aria-label": t.action,
            "aria-haspopup": "dialog",
            "data-dsh-general-update-all": "",
            onClick: surface.show
          },
          h("span", { className: "dge-bulk-text" }, t.action)
        )
      ), anchor);
      if (!visible2) return toolbar;
      const row = (item, job, index) => {
        const source = origin(item, t);
        const label = displayTitle(item);
        return h(
          "li",
          { key: item.name, className: "dge-bulk-row", "data-update-name": item.name, "data-update-status": job?.status },
          h(
            "div",
            null,
            index === void 0 ? h("span", { className: "dge-bulk-label", title: item.name }, label) : h("div", { className: "dge-bulk-select", title: item.name }, h(Checkbox, {
              label,
              checked: checked.has(index),
              disabled: pending || tracking,
              onChange: (next) => client.select(index, next)
            })),
            h(
              "span",
              { className: "dge-bulk-meta", title: t.source + ": " + source },
              h("span", { "data-old": "" }, item.from),
              h(Right, { size: 12, "aria-hidden": true }),
              h("span", null, item.to)
            )
          ),
          job ? h("span", { title: job.oldVersionRestored ? t.restoredOld : void 0 }, h(Tag, { tone: tones[job.status] }, t[job.status])) : h(Tag, { tone: "neutral" }, source)
        );
      };
      const retry = canRetry && h(Button, { variant: "outline", disabled: pending, onClick: client.retry }, t.retry);
      const footer2 = running || tracking ? h(
        "div",
        { className: "dge-bulk-actions" },
        problem && h(Button, { variant: "outline", onClick: surface.hide }, t.close),
        retry,
        h(Button, { variant: "outline", disabled: !running || stop || pending, onClick: client.stop }, stop ? t.stopping : t.stop)
      ) : done ? h(Button, { variant: "primary", onClick: surface.hide }, t.done) : h(
        "div",
        { className: "dge-bulk-actions" },
        h(Button, { variant: "outline", onClick: surface.hide }, t.cancel),
        retry,
        h(
          Button,
          { variant: "primary", disabled: !ready || checked.size === 0 || pending || !!problem, onClick: client.start },
          t.update + (ready && items.length ? " (" + checked.size + ")" : "")
        )
      );
      const status = (text2) => h("p", { className: "dge-bulk-state", role: "status" }, text2);
      return h(
        Fragment,
        null,
        toolbar,
        h(
          Modal,
          { open: true, title: done ? t.result : t.title, closeLabel: t.close, onClose: surface.hide, footer: footer2 },
          h(
            "div",
            { "data-dsh-general-bulk-dialog": "", "aria-busy": phase === "refreshing" || pending },
            warning && status(warning + (http ? " (HTTP " + http + ")" : "")),
            checking && !problem ? status(t.checkingVersions) : pending && phase === "idle" ? status(t.connecting) : jobs.length ? h("ul", { className: "dge-bulk-list", "aria-live": "polite" }, ...jobs.map((job) => row(job.item, job))) : ready && items.length ? h(
              Fragment,
              null,
              h(
                "div",
                { className: "dge-bulk-select-tools" },
                h(Button, {
                  variant: "ghost",
                  size: "sm",
                  disabled: pending || tracking,
                  onClick: () => client.selectAll(!allChecked)
                }, allChecked ? t.clear : t.selectAll)
              ),
              h("ul", { className: "dge-bulk-list" }, ...items.map((item, index) => row(item, void 0, index)))
            ) : ready && !problem ? status(t.available) : null
          )
        )
      );
    }
    return Overlay;
  }
  function mountPluginUpdates(ctx, loadReact, loadPortal, loadPrimitives) {
    if (getStored(dialogKey) === "open") ctx.inject(["pluginNavigation"], (scope) => {
      scope.effect(() => {
        scope.pluginNavigation.openList();
      }, "dsh-general-reopen-installed-updates");
    });
    ctx.inject(["slots"], (scope) => {
      let client, surface, Overlay;
      try {
        const ui = primitives(loadPrimitives());
        if (!ui) return;
        client = new BulkClient();
        surface = new Surface(client);
        Overlay = controls(client, surface, loadReact(), loadPortal(), ui);
      } catch {
        return;
      }
      scope.effect(() => {
        const sheet = document.createElement("style");
        sheet.textContent = css;
        document.head.append(sheet);
        const release = scope.slots.inject("shell.overlay", () => scope.slots.register(
          { name: "shell.overlay", id: "dsh-general-bulk-updates" },
          Overlay
        ));
        const unmount = watchInstalled(document, surface.anchor);
        surface.restore();
        return () => {
          unmount();
          release?.();
          client.dispose();
          sheet.remove();
        };
      }, "dsh-general-plugin-updates");
    });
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
        mountPluginUpdates(ctx, () => require2("react"), () => require2("react-dom").createPortal, () => {
          try {
            return require2("@deepseek-ai/dsh-client-ui-primitives");
          } catch {
            return require2("@deepseek-ai/dsh-client-ui-primitives/client");
          }
        });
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
