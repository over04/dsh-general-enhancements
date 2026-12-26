// Generated from TypeScript by npm run build.
"use strict";
(() => {
  // src/features/composer/stopped.ts
  var queuePath = "/api/dsh-general-enhancements/send-queue";
  var resumePath = "/api/dsh-general-enhancements/resume";
  var resumeIdPrefix = "dsh-general-manual-resume:";
  function isManualStop(end, turn) {
    const { data } = end;
    if (!data || typeof data !== "object" || !("turn" in data) || data.turn !== turn || !("reason" in data)) return false;
    const { reason } = data;
    if (!reason || typeof reason !== "object" || !("kind" in reason) || reason.kind !== "aborted" || !("reason" in reason)) return false;
    const cause = reason.reason;
    return cause !== null && typeof cause === "object" && "kind" in cause && cause.kind === "user";
  }
  function stoppedTurn(timeline) {
    const turn = timeline?.turnOrder.at(-1);
    if (turn === void 0) return void 0;
    const end = timeline?.turns.get(turn)?.end;
    return end && isManualStop(end, turn) ? end : void 0;
  }
  function pendingUserId(steps, turns) {
    const human = (message) => message.source?.kind === "user";
    return (steps.find(human) ?? turns.find(human))?.id;
  }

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
  /* Chat keys input-message nodes by their durable id, including on replay. */
  [data-chat-flow-kind="turn-trigger"][data-chat-node-key*="${resumeIdPrefix}"] { display: none !important; }
  /* Claude hides the native SVG and draws Return via ::after. Only undo that swap on Resume. */
  body[data-dsh-claude-style] [data-composer-card] button[data-dsh-claude-control][data-dsh-general-resume]::after {
    content: none !important; display: none !important;
  }
  body[data-dsh-claude-style] [data-composer-card] button[data-dsh-claude-control][data-dsh-general-resume] > svg {
    display: block !important;
  }
  /* In a touch chat, keep the whole native composer seat at the scrollport
     floor even when a collapsed turn would place its normal-flow box higher.
     No viewport event writes or scroll position changes are needed. */
  @media (pointer: coarse) {
    [data-conversation-content][data-content-phase="active"]
      [data-conversation-scroll]:has([data-chat-flow]):not(:has([data-conversation-composer-overlay], [data-trajectory-scroll])) > [data-composer-seat] {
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
    if (typeof HTMLElement.prototype.showPopover !== "function") return;
    const entries = /* @__PURE__ */ new Map();
    const style = document.createElement("style");
    style.setAttribute("data-dsh-general-composer-style", "");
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
      button.setAttribute("aria-haspopup", "dialog");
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
        saved.set(name, [node, node.getAttribute(name)]);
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
        button.hidden = open || !editor.matches(editorSelector);
        button.setAttribute("aria-label", label);
        button.title = label;
        button.setAttribute("aria-expanded", String(open));
        if (open) card.setAttribute("aria-label", name);
      }
      function close(restoreFocus = true) {
        if (!open) return;
        open = false;
        if (closeActive === close) closeActive = void 0;
        if (card.matches(":popover-open")) card.hidePopover();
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
        if (!entry.button.isConnected || entry.editor !== card.querySelector("[data-composer-input]")) {
          entry.release();
          entries.delete(card);
        } else {
          if (!entry.editor.matches(editorSelector) || card.closest('[data-content-phase]:not([data-content-phase="active"])')) entry.close(false);
          entry.paint();
        }
      }
      for (const card of document.querySelectorAll(cardSelector)) {
        if (entries.has(card)) continue;
        const editor = card.querySelector(editorSelector);
        if (editor && card.querySelector("[data-input-scroll]"))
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

  // src/features/composer/continue.ts
  var controlSlot = "conversation.input.right";
  var continueLabels = {
    zh: { resume: "继续", queue: "发送排队消息", resumeFailed: "未能继续，请重试。", failed: "未能发送排队消息，请重试。" },
    en: { resume: "Continue", queue: "Send queued messages", resumeFailed: "Could not continue. Try again.", failed: "Could not send queued messages. Try again." },
    ja: { resume: "続ける", queue: "待機中のメッセージを送信", resumeFailed: "続行できませんでした。もう一度お試しください。", failed: "送信できませんでした。もう一度お試しください。" },
    es: { resume: "Continuar", queue: "Enviar mensajes en cola", resumeFailed: "No se pudo continuar. Inténtalo de nuevo.", failed: "No se pudieron enviar los mensajes en cola. Vuelve a intentarlo." },
    fr: { resume: "Continuer", queue: "Envoyer les messages en attente", resumeFailed: "Impossible de continuer. Réessayez.", failed: "Échec de l’envoi des messages en attente. Réessayez." },
    de: { resume: "Fortsetzen", queue: "Wartende Nachrichten senden", resumeFailed: "Fortsetzen fehlgeschlagen. Bitte erneut versuchen.", failed: "Senden fehlgeschlagen. Bitte erneut versuchen." },
    ru: { resume: "Продолжить", queue: "Отправить сообщения из очереди", resumeFailed: "Не удалось продолжить. Повторите попытку.", failed: "Не удалось отправить сообщения из очереди. Повторите попытку." },
    pt: { resume: "Continuar", queue: "Enviar mensagens na fila", resumeFailed: "Não foi possível continuar. Tente novamente.", failed: "Falha ao enviar as mensagens na fila. Tente novamente." }
  };
  var play = "M4 2.8a1 1 0 0 1 1.5-.86l8.5 5.2a1 1 0 0 1 0 1.72l-8.5 5.2A1 1 0 0 1 4 13.2Z";
  function bindPrimary(button, label, resume, run) {
    const original = button.getAttribute("aria-label");
    const title = button.getAttribute("title");
    const icon2 = resume ? button.querySelector("svg > path") : null;
    const arrow = icon2?.getAttribute("d");
    let active = true;
    const keepFocus = (event) => event.preventDefault();
    const onClick = async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled || !button.isConnected || button.getAttribute("aria-label") !== label) return;
      button.disabled = true;
      try {
        await run();
      } finally {
        if (active) button.disabled = false;
      }
    };
    button.setAttribute("aria-label", label);
    button.title = label;
    if (arrow) {
      icon2?.setAttribute("d", play);
      button.setAttribute("data-dsh-general-resume", "");
    }
    button.disabled = false;
    button.addEventListener("mousedown", keepFocus);
    button.addEventListener("click", onClick);
    return () => {
      active = false;
      button.removeEventListener("mousedown", keepFocus);
      button.removeEventListener("click", onClick);
      if (arrow) button.removeAttribute("data-dsh-general-resume");
      if (arrow && icon2?.getAttribute("d") === play) icon2.setAttribute("d", arrow);
      if (button.title === label) {
        if (title === null) button.removeAttribute("title");
        else button.title = title;
      }
      if (button.getAttribute("aria-label") === label) {
        if (original === null) button.removeAttribute("aria-label");
        else button.setAttribute("aria-label", original);
        button.disabled = true;
      }
    };
  }
  function mountContinue(ctx, react) {
    const id = "dsh-general-continue";
    ctx.inject(["conversation", "locale", "sessions", "slots"], (scope) => {
      const { createElement: h, useLayoutEffect, useRef } = react();
      function Button({ draftRev, actions, t, sessionId, end, itemId }) {
        const { seq: endSeq, data: { turn } } = end;
        const label = t(itemId ? "queue" : "resume");
        const anchor = useRef(null);
        useLayoutEffect(() => {
          const controls2 = anchor.current?.closest(`[data-slot="${controlSlot}"]`)?.parentElement;
          const row = controls2?.parentElement;
          const button = row?.querySelector(':scope > button[aria-busy="false"]:disabled');
          if (!button) return;
          return bindPrimary(button, label, !itemId, async () => {
            if (actions.captureInsertion().draftRev !== draftRev) return;
            const path = itemId ? queuePath : resumePath;
            const body = itemId ? { sessionId, turn, itemId } : { sessionId, turn, endSeq };
            try {
              const response = await fetch(new URL(path.slice(1), document.baseURI), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: AbortSignal.timeout(12e3),
                body: JSON.stringify(body)
              });
              if (!response.ok) throw new Error("Stopped action not accepted");
            } catch {
              const session = scope.sessions.scope(sessionId);
              if (session) scope.conversation.input.for(session).notify("error", t(itemId ? "failed" : "resumeFailed"));
            }
          });
        }, [actions, draftRev, sessionId, turn, endSeq, itemId, label, t]);
        return h("span", { hidden: true, ref: anchor });
      }
      function Continue(props) {
        const end = props.useConversation((s) => stoppedTurn(s.views.get("chat")?.timeline));
        const sessionId = props.useSession((s) => !s.running && !s.removed && s.openState === "open" && s.subagent === null && s.pendingSubmissions.length === 0 ? s.sessionId : void 0);
        const allowed = props.useAccess("session/prompt");
        const blocked = props.useComposerBlock((block) => block !== void 0);
        const itemId = props.useProjection("inbox", (inbox) => inbox && pendingUserId(inbox["next-step"], inbox["next-turn"]));
        const input = props.useInput((s) => s.phase === "plain" && !s.draft.trim() && !s.attachmentIds.length ? s : void 0);
        if (!end || !sessionId || !allowed || blocked || !input) return null;
        if (input.queue.length && (!itemId || scope.conversation.resumeQueue)) return null;
        return h(Button, { key: sessionId, draftRev: input.draftRev, actions: props.inputActions, t: props.t, sessionId, end, itemId });
      }
      scope.effect(() => scope.locale.register(id, continueLabels), id + "-locale");
      scope.effect(() => scope.slots.inject(controlSlot, () => scope.slots.register({
        name: controlSlot,
        id,
        locale: id,
        inject: (sessionId) => ({ hooks: { composerBlock: scope.conversation.blocks.storeFor(sessionId) } })
      }, Continue)), id);
    });
  }

  // src/web/conversation.ts
  var chatKey = "data-conversation-session";
  var chatSelector = "[data-conversation-content][" + chatKey + "]";
  var callSelector = "[data-chat-call-id]";
  var disclosureSelector = "[data-disclosure-header]";
  function visible(node) {
    return !node.closest('[hidden], [inert], [aria-hidden="true"], [data-turn-process-hidden="true"], [data-turn-process-inline="true"], [data-chat-motion="collapse"]') && node.getClientRects().length > 0 && getComputedStyle(node).visibility === "visible";
  }
  function activeConversations(includeTransition = false) {
    const chats = /* @__PURE__ */ new Map();
    if (document.hidden) return chats;
    const transitioning = /* @__PURE__ */ new Map();
    for (const chat of document.querySelectorAll(chatSelector)) {
      const session = chat.getAttribute(chatKey);
      if (!session || !visible(chat)) continue;
      const list = chat.matches('[data-content-phase]:not([data-content-phase="active"])') ? transitioning : chats;
      if (!list.has(session)) list.set(session, chat);
    }
    return includeTransition && !chats.size ? transitioning : chats;
  }
  function inTranscript(node, chat) {
    return node.closest(chatSelector) === chat && !node.closest(
      '[data-chat-turn-spacer], [data-turn-tail], [data-chat-flow-kind="turn-tail"], [data-composer-seat]'
    );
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
    let frame = null;
    function paint() {
      frame = null;
      const lang = document.documentElement.lang || navigator.language;
      const label = /^zh\b/i.test(lang) ? "刷新页面" : "Refresh page";
      button.setAttribute("aria-label", label);
      button.title = label;
      const toggle = [...document.querySelectorAll(selector + ":not([data-sidebar-collapsed] *)")].find(visible);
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
      if (isRecord(item) && typeof item.call === "string" && count(item.count) && item.count > 0) tools.push({ call: item.call, count: item.count });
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
      if (turn === void 0 || step === void 0) return;
      const key = stepKey(turn, step);
      const meter = record2.meters.get(key) ?? follow(record2, turn, step);
      if (!meter.controller && !meter.wire && !meter.finalProbe) {
        meter.finalProbe = true;
        startPolling(record2, meter);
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
        const { turn, step } = event.data;
        if (event.type === "turn/end") {
          for (const meter2 of record2.meters.values()) if (meter2.turn === turn) {
            meter2.nativeEnded ??= performance.now();
            meter2.allow = false;
            meter2.stopped = /^(aborted|interrupted)$/.test(event.data.reason?.kind ?? "");
          }
          changed = true;
          continue;
        }
        if (turn === void 0 || step === void 0) continue;
        if (event.type === "step/start") follow(record2, turn, step);
        if (event.type === "assistant/message") settleStep(record2, turn, step);
        if (event.type === "tool/call" && rememberTool(record2, event.data)) changed = true;
        if (event.type === "step/end") {
          const meter2 = record2.meters.get(stepKey(turn, step));
          if (meter2) {
            meter2.nativeEnded ??= performance.now();
            meter2.allow = false;
          }
        }
        if (event.type === "llm/retry") {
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
        if (event.type !== "assistant/live-chunk") continue;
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
          const header = [...node.querySelectorAll("[data-disclosure-header]")].find(owned) ?? [...node.querySelectorAll("[data-sample][data-state]")].find(owned);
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
          const settled2 = item.ended || meter.stopped || !meter.controller && meter.nativeEnded !== void 0;
          for (const [attr, arrow, reading, done] of [
            [uploadMarker, "↑ ", item.up, settled2 || item.uploadEnded],
            [marker2, "↓ ", item.down, settled2]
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
    return value.every((row) => typeof row?.call === "string" && typeof row.batch === "string" && typeof row.pending === "boolean") ? value : void 0;
  }
  function mountInterruptControls() {
    const marker2 = "data-dsh-general-interrupt";
    const toolSelector = ":is([data-program-call], [data-tool], [data-sample])";
    const compactSample = "[data-sample]:not(:has(" + disclosureSelector + "))";
    const headingSelector = disclosureSelector + ", " + compactSample;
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
    function toolHeadings(chat, running) {
      const headings = /* @__PURE__ */ new Map();
      if (!running.size) return headings;
      for (const root of chat.querySelectorAll(callSelector)) {
        const call = root.getAttribute("data-chat-call-id");
        if (!call || !running.has(call) || headings.has(call) || !inTranscript(root, chat) || root.closest(subcallSelector)) continue;
        const heading = root.matches(compactSample) ? root : [...root.querySelectorAll(headingSelector)].find((node) => node.closest(callSelector) === root && node.closest(toolSelector)?.closest(callSelector) === root && !node.closest(subcallSelector));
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
      const chats = activeConversations(true);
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

  // src/features/plugin-updates/labels.ts
  var zh = {
    title: "插件更新",
    entry: "更新",
    result: "更新结果",
    refresh: "强制刷新",
    refreshing: "刷新中…",
    available: "暂无可更新的插件",
    unread: (n) => n ? "无法检查以下 " + n + " 个插件的更新" : "无法获取更新信息",
    retry: "重试",
    unavailable: (names) => "无法从 " + names + " 获取版本信息",
    checkFailed: "检查失败",
    previous: "上次检测到",
    changed: "列表已过期或发生变化，请重新检查。",
    error: "无法检查更新。",
    busy: "另一个窗口正在更新插件。",
    selectAll: "全选",
    update: "更新所选",
    done: "完成",
    close: "关闭",
    stop: "完成当前项后停止",
    stopping: "当前项完成后停止",
    stopped: "已停止后续更新",
    connecting: "正在检查更新…",
    reconnect: "正在重新连接，稍后会自动恢复。",
    missing: "找不到上次的任务，请重新检查。",
    route: "更新服务不可用，请重新加载页面。",
    service: "无法读取更新结果。",
    access: "DSH 拒绝了更新请求。",
    version: "更新组件版本不一致，请重新加载 DSH。",
    request: "更新列表已变化，请重新检查。",
    tab: "更新窗口已失效，请重新加载页面。",
    conflict: "来源冲突",
    limit: "候选过多，请分批处理",
    source: "无法获取版本",
    queued: "排队中",
    starting: "正在检查",
    checking: "正在检查",
    removing: "移除旧版",
    installing: "正在安装",
    restoring: "正在回退",
    applied: "已更新",
    restart: "待重启",
    stale: "版本变化，已跳过",
    failed: "更新失败，旧版仍在",
    restored: "已回退",
    "restore-failed": "回退失败",
    approval: "待批准构建脚本",
    cancelled: "已取消",
    unknown: "版本待确认",
    "not-run": "未执行",
    compatibility: "版本不兼容",
    "in-use": "插件使用中",
    operation: "安装操作失败",
    details: "查看插件",
    again: "重新检查",
    running: "更新中",
    attention: "待处理",
    reconnectNow: "重新连接",
    active: "当前版本"
  };
  var en = {
    title: "Plugin updates",
    entry: "Updates",
    result: "Update results",
    refresh: "Force refresh",
    refreshing: "Refreshing…",
    available: "No updates available",
    unread: (n) => n ? "Could not check " + n + (n === 1 ? " plugin" : " plugins") : "Could not check for updates",
    retry: "Retry",
    unavailable: (names) => "Could not get versions from " + names,
    checkFailed: "Check failed",
    previous: "Last seen",
    changed: "The list expired or changed. Check again.",
    error: "Could not check for updates.",
    busy: "Another window is updating plugins.",
    selectAll: "Select all",
    update: "Update selected",
    done: "Done",
    close: "Close",
    stop: "Stop after current item",
    stopping: "Stopping after current item",
    stopped: "Remaining updates stopped",
    connecting: "Checking for updates…",
    reconnect: "Reconnecting automatically…",
    missing: "Previous task unavailable. Check again.",
    route: "Update service unavailable. Reload the page.",
    service: "Could not read update results.",
    access: "DSH denied the update request.",
    version: "Update components do not match. Reload DSH.",
    request: "The list changed. Check again.",
    tab: "Reload the page to reopen updates.",
    conflict: "Conflicting sources",
    limit: "Too many updates. Run in batches.",
    source: "Version unavailable",
    queued: "Queued",
    starting: "Checking",
    checking: "Checking",
    removing: "Removing old version",
    installing: "Installing",
    restoring: "Rolling back",
    applied: "Updated",
    restart: "Restart required",
    stale: "Changed, skipped",
    failed: "Failed, old version retained",
    restored: "Rolled back",
    "restore-failed": "Rollback failed",
    approval: "Build approval required",
    cancelled: "Cancelled",
    unknown: "Version unverified",
    "not-run": "Not run",
    compatibility: "Incompatible version",
    "in-use": "Plugin in use",
    operation: "Install operation failed",
    details: "View plugin",
    again: "Check again",
    running: "Updating",
    attention: "Needs attention",
    reconnectNow: "Reconnect",
    active: "Current version"
  };
  var language = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith("zh") ? zh : en;

  // src/features/plugin-updates/styles.ts
  var css = `
[data-dsh-general-installed-updates]{display:inline-flex;flex:none}
.dge-updates-modal[role=dialog]{
  --dge-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --dge-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 73%,var(--dsw-alias-bg-layer-2));
  --dge-warn:var(--dsw-alias-state-warn-primary,#ee9600);
  --dge-accent:var(--dsw-alias-state-business-primary,#4676df);
  container-type:inline-size;width:min(536px,100%);max-height:100%;padding:0;gap:0;
  color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5
}
.dge-updates-head,.dge-updates-body,.dge-updates-actions{--gutter:22px;min-width:0;padding-inline:var(--gutter)}
.dge-updates-head,.dge-updates-actions{display:flex;flex:none;gap:8px;align-items:center}
.dge-updates-head{padding-block:14px;border-bottom:1px solid var(--dge-line)}
.dge-updates-mark{display:grid;place-items:center;flex:none;width:30px;height:30px;margin-inline-end:2px;border-radius:9px;color:var(--dge-accent);background:color-mix(in srgb,var(--dge-accent) 11%,transparent)}
.dge-updates-head h2{margin:0 auto 0 0;font-size:17px;font-weight:650;line-height:24px;overflow-wrap:anywhere}
.dge-updates-head .dge-force{height:32px;font-size:13px;gap:6px;font-weight:500;flex:none}
.dge-updates-head .dge-updates-close{width:32px;height:32px;padding:0;margin-inline-end:-6px;flex:none;color:var(--dge-muted)}
.dge-updates-body{min-height:0;overflow:auto;overscroll-behavior:contain;padding-block:6px 10px}
.dge-updates-body:last-child{padding-bottom:12px}
.dge-updates-actions{padding-block:14px;flex-wrap:wrap;justify-content:flex-end;border-top:1px solid var(--dge-line)}
.dge-updates-actions>label{margin-inline-end:auto}
.dge-updates-actions button,.dge-updates-modal .dge-detail{max-width:100%;white-space:normal;height:auto;min-height:34px}
.dge-updates-modal :is(input,button):focus-visible{outline:2px solid var(--dge-accent);outline-offset:2px}
.dge-updates-list{margin:0;padding:0;list-style:none}
.dge-updates-row{display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;justify-content:space-between;min-width:0}
.dge-updates-row+.dge-updates-row{border-top:1px solid var(--dge-line)}
.dge-updates-check{box-sizing:border-box;display:flex;gap:12px;align-items:center;min-width:0;cursor:pointer;font-size:14px;min-height:36px}
.dge-updates-check input{flex:none;accent-color:var(--dsw-alias-label-primary);width:17px;height:17px;margin:0;appearance:auto}
.dge-updates-row .dge-updates-check{padding:12px 8px;margin-inline:-8px;min-height:56px;flex:1;border-radius:10px}
.dge-updates-check:has(input:disabled){cursor:default}
@media(hover:hover){.dge-updates-row .dge-updates-check:has(input:enabled):hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dge-updates-main{flex:1;display:flex;align-items:center;gap:3px 12px;flex-wrap:wrap;min-width:0}
.dge-updates-name{flex:1 1 128px;min-width:0;font-size:14px;font-weight:550;overflow-wrap:anywhere}
.dge-updates-version{display:flex;gap:6px;align-items:center;max-width:100%;color:var(--dge-muted);font-variant-numeric:tabular-nums;font-size:13px;overflow-wrap:anywhere;min-width:0}
.dge-updates-version b{font-weight:600;color:var(--dsw-alias-label-primary)}
.dge-updates-version svg{flex:none}
.dge-updates-main small{flex-basis:100%;font-size:12px;color:var(--dge-muted);overflow-wrap:anywhere}
.dge-updates-job{padding:12px 0}
.dge-updates-job .dge-updates-main{flex:1 1 140px;align-items:flex-start;flex-direction:column}
.dge-updates-job .dge-updates-name{flex:auto;max-width:100%}
.dge-updates-row [data-tone]{font-size:12px;line-height:20px;white-space:normal;overflow-wrap:anywhere}
.dge-updates-modal .dge-updates-row [data-tone=warning]{color:color-mix(in srgb,var(--dge-warn) 44%,var(--dsw-alias-label-primary))}
.dge-updates-modal .dge-updates-row [data-tone=success]{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 62%,var(--dsw-alias-label-primary))}
.dge-updates-summary{margin:10px 0 4px;font-size:13px;font-weight:500;overflow-wrap:anywhere}
.dge-updates-progress{position:sticky;top:-6px;background:var(--dsw-alias-bg-layer-2);font-size:14px;padding:12px 0;z-index:1}
.dge-updates-progress [role=status]{display:flex;align-items:baseline;justify-content:space-between;gap:14px;font-weight:550}
.dge-updates-progress [role=status] span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dge-updates-progress [role=status] span+span{flex:none;font-size:13px;font-weight:500;font-variant-numeric:tabular-nums;color:var(--dge-muted)}
.dge-task-icon{flex:none;display:grid;place-items:center;background:color-mix(in srgb,currentColor 10%,transparent);width:32px;height:32px;border-radius:50%;color:var(--dge-muted)}
.dge-task-icon[data-tone=info]{color:var(--dge-accent)}
@keyframes dge-updates-spin{to{transform:rotate(1turn)}}
@media(prefers-reduced-motion:no-preference){.dge-task-icon[data-tone=info] svg,.dge-force:disabled svg{animation:dge-updates-spin 1.5s linear infinite}}
.dge-updates-meter{display:flex;height:5px;margin-top:10px;contain:strict;overflow:hidden;border-radius:5px;background:var(--dge-line)}
.dge-updates-fill{background:var(--dge-accent);border-radius:inherit}
.dge-updates-activity{flex:1;overflow:hidden}
.dge-updates-activity::after{content:'';display:block;width:42%;height:100%;border-radius:5px;
  background:linear-gradient(90deg,transparent,var(--dge-accent),transparent);opacity:.75}
@keyframes dge-updates-sweep{from{transform:translateX(-100%)}to{transform:translateX(240%)}}
@media(prefers-reduced-motion:no-preference){
  .dge-updates-fill{transition:width .55s cubic-bezier(.22,.61,.36,1)}
  .dge-updates-activity::after{animation:dge-updates-sweep 1.65s ease-in-out infinite}
}
.dge-updates-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px;padding:24px 0 30px;font-size:15px;font-weight:550}
.dge-updates-empty svg{width:122px;height:auto}
.dge-updates-notice{display:flex;align-items:center;gap:10px;margin:12px 0 6px;padding:13px 14px;
  border-radius:12px;border:1px solid color-mix(in srgb,var(--dge-warn) 26%,transparent);
  background:color-mix(in srgb,var(--dge-warn) 9%,var(--dsw-alias-bg-layer-2))}
.dge-updates-notice>svg{flex:none;color:color-mix(in srgb,var(--dge-warn) 70%,var(--dsw-alias-label-primary))}
.dge-updates-notice>div{flex:1;min-width:0;overflow-wrap:anywhere}
.dge-updates-notice strong{display:block;font-size:14px;font-weight:600}
.dge-updates-notice [role=alert]>span{display:block;margin-top:2px;font-size:13px;color:var(--dge-muted)}
.dge-updates-notice button{flex:none;max-width:40%;font-size:13px;min-height:32px;height:auto;padding:5px 14px;font-weight:500;white-space:normal}
.dge-updates-issues{margin:12px 0 6px;border:1px solid color-mix(in srgb,var(--dge-warn) 32%,transparent);border-radius:12px;overflow:hidden}
.dge-updates-issues .dge-updates-notice{margin:0;border:0;border-radius:0}
.dge-updates-issues .dge-updates-list{padding-inline:14px;border-top:1px solid color-mix(in srgb,var(--dge-warn) 24%,transparent)}
.dge-updates-issue{display:grid;grid-template-columns:auto minmax(0,1fr) auto;padding:12px 0;gap:2px 10px}
.dge-updates-issue .dge-updates-glyph{grid-column:1;grid-row:1/3}
.dge-updates-issue .dge-updates-name{grid-column:2;grid-row:1}
.dge-updates-issue .dge-updates-version{grid-column:2;grid-row:2;font-size:12px}
.dge-updates-issue small{grid-column:2;font-size:12px;color:var(--dge-muted);overflow-wrap:anywhere}
.dge-updates-issue [data-tone]{grid-column:3;grid-row:1/3;justify-self:end;font-weight:550;max-width:105px;text-align:center}
.dge-updates-glyph{flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:9px;overflow:hidden;color:var(--dge-accent);background:color-mix(in srgb,currentColor 10%,transparent)}
.dge-updates-row:nth-child(3n+2) .dge-updates-glyph{color:color-mix(in srgb,#10b995 80%,var(--dsw-alias-label-primary))}
.dge-updates-row:nth-child(3n) .dge-updates-glyph{color:color-mix(in srgb,#9667ef 82%,var(--dsw-alias-label-primary))}
.dge-updates-glyph>*{grid-area:1/1}
.dge-updates-glyph img{width:32px;height:32px;object-fit:contain}
.dge-updates-glyph:has(img:not([hidden])){background:transparent}
.dge-updates-glyph:has(img:not([hidden])) svg{display:none}
@container(max-width:410px){
 .dge-updates-head,.dge-updates-body,.dge-updates-actions{--gutter:16px}
 .dge-updates-head{gap:4px;padding-block:10px}
 .dge-updates-head h2{font-size:16px}
 .dge-updates-head .dge-force{padding-inline:6px;font-size:12px}
 .dge-updates-job{column-gap:8px}
 .dge-updates-job .dge-updates-main{flex-basis:120px}
 .dge-updates-version{font-size:12px;gap:4px}
 .dge-updates-row .dge-updates-check{gap:9px}
 .dge-updates-notice{padding:12px 10px;gap:8px}
 .dge-updates-issues .dge-updates-list{padding-inline:10px}
 .dge-updates-issue{column-gap:8px}
 .dge-updates-issue .dge-updates-name{grid-column:2/-1}
 .dge-updates-issue [data-tone]{grid-row:2;max-width:82px;font-size:11px;line-height:17px;padding:1px 6px}
 .dge-updates-issue small{grid-column:2/-1}
 .dge-updates-issue .dge-updates-version{display:block}
 .dge-updates-notice button{padding-inline:10px}
 .dge-updates-row .dge-updates-main{flex-direction:column;align-items:flex-start;gap:2px}
 .dge-updates-main :is(.dge-updates-name,small){flex:auto;max-width:100%}
 .dge-updates-row .dge-updates-check,.dge-updates-issue{padding-block:10px}
 .dge-updates-actions{gap:6px;padding-block:10px}
 .dge-updates-actions button{padding-inline:10px}
}
@container(max-width:310px){
 .dge-updates-mark,.dge-updates-head .dge-force>span,.dge-task-icon{display:none}
 .dge-updates-notice>svg,.dge-updates-issue .dge-updates-glyph{display:none}
 .dge-updates-issue{grid-template-columns:minmax(0,1fr) auto}
 .dge-updates-issue .dge-updates-name,.dge-updates-issue small{grid-column:1/-1}
 .dge-updates-issue .dge-updates-version{grid-column:1}
 .dge-updates-issue [data-tone]{grid-column:2}
 .dge-updates-head h2{font-size:15px}
}
@container plugin-page-bar (width < 600px){[data-dsh-general-installed-updates] button{padding-inline:8px}[data-dsh-general-installed-updates] button>span:has(svg){display:none}}
@media(max-width:600px){[data-dsh-general-installed-updates] button>span:has(svg){display:none}[data-dsh-general-installed-updates] button{padding-inline:8px}}
@media(pointer:coarse){.dge-updates-actions .dge-updates-check,.dge-updates-actions button,.dge-updates-head button,.dge-updates-notice button{min-height:40px}.dge-updates-head .dge-updates-close{width:40px}}
@media(max-height:440px){.dge-updates-head,.dge-updates-actions{padding-block:6px}}
`;

  // src/features/plugin-updates/artwork.ts
  function upToDate(h) {
    return h(
      "svg",
      { viewBox: "0 0 128 88", width: 128, height: 88, fill: "none", "aria-hidden": true },
      h(
        "defs",
        null,
        h(
          "linearGradient",
          { id: "dge-box-top", x2: 1, y2: 1 },
          h("stop", { stopColor: "#BDD6FF" }),
          h("stop", { offset: 1, stopColor: "#85B2FF" })
        ),
        h(
          "linearGradient",
          { id: "dge-box-front", x2: 0.35, y2: 1 },
          h("stop", { stopColor: "#7FABFF" }),
          h("stop", { offset: 1, stopColor: "#4277E8" })
        ),
        h(
          "linearGradient",
          { id: "dge-box-side", x2: 0.2, y2: 1 },
          h("stop", { stopColor: "#5589F4" }),
          h("stop", { offset: 1, stopColor: "#2854C6" })
        )
      ),
      h("circle", { cx: 62, cy: 43, r: 41, fill: "#629BFF", opacity: 0.085 }),
      h("ellipse", { cx: 64, cy: 77, rx: 35, ry: 4, fill: "#3166CF", opacity: 0.1 }),
      h("path", { d: "M60 11q2-1 4 0l25 13-27 15-27-15z", fill: "url(#dge-box-top)" }),
      h("path", { d: "M35 24l27 14v36L38 61q-3-1.5-3-5z", fill: "url(#dge-box-front)" }),
      h("path", { d: "M89 24 62 38v36l24-13q3-1.5 3-5z", fill: "url(#dge-box-side)" }),
      h("path", { d: "M72 15 45 29v13l4-1 5 5V34l27-14z", fill: "#EDF5FF", opacity: 0.9 }),
      h("path", { d: "m41 54 10 5", stroke: "#D9EAFF", strokeWidth: 2.5, strokeLinecap: "round" }),
      h("circle", { cx: 86, cy: 61, r: 15.5, fill: "#10AF7A", stroke: "var(--dsw-alias-bg-layer-2)", strokeWidth: 3 }),
      h("path", { d: "m79.5 61 4.5 4.5 8.5-9", stroke: "white", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" }),
      h("path", { d: "M25 24q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6M98 8q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8", fill: "#80A8F6" }),
      h("circle", { cx: 106, cy: 40, r: 2.5, fill: "#55CDAE" }),
      h("circle", { cx: 23, cy: 60, r: 2, fill: "#91B6FF" })
    );
  }

  // src/features/plugin-updates/service.ts
  function record(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
  }
  function localIcon(value) {
    return typeof value === "string" && value.length <= 32768 && /^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/i.test(value) ? value : void 0;
  }

  // src/features/plugin-updates/batch-protocol.ts
  var bulkProtocol = 4;
  var bulkPath = "/api/dsh-general-enhancements/plugin-updates";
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
  var cleanView = () => ({ phase: "idle", protocol: bulkProtocol, items: [], jobs: [], issues: [], stale: false, stop: false, unread: false });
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
    const title = decodeTitle(value.title);
    return { key: text(value.key, 64), name, from, to, kind: value.kind, title, icon: localIcon(value.icon) };
  }
  function decodeTitle(value) {
    const names = record(value);
    return text(value, 512) ?? (names ? Object.fromEntries(Object.entries(names).slice(0, 64).flatMap(([key, label]) => {
      const checked = text(label, 512);
      return checked ? [[key, checked]] : [];
    })) : void 0);
  }
  function decodeView(raw) {
    const value = record(raw), phase = match(phases, value?.phase);
    if (!value || !phase || !Array.isArray(value.items) || !Array.isArray(value.jobs)) throw Error("invalid batch receipt");
    const items = value.items.map(decodeItem);
    const jobs = value.jobs.map((raw2) => {
      const job = record(raw2), item = decodeItem(job?.item), status = match(statuses, job?.status);
      const failure = match(["compatibility", "source", "in-use", "operation"], job?.failure);
      return item && status ? { item, status, failure, version: text(job?.version, 256), oldVersionRestored: job?.oldVersionRestored === true } : void 0;
    });
    if (!items.every((item) => item !== void 0) || !jobs.every((job) => job !== void 0)) throw Error("invalid batch items");
    const issues = [];
    if (Array.isArray(value.issues)) for (const rawIssue of value.issues.slice(0, maxSelection)) {
      const issue = record(rawIssue);
      const reason = match(["unread", "conflict", "source", "limit"], issue?.reason);
      if (reason) issues.push({
        reason,
        name: text(issue?.name, 256) ?? "",
        title: decodeTitle(issue?.title),
        icon: localIcon(issue?.icon),
        version: text(issue?.version, 256),
        previous: text(issue?.previous, 256)
      });
    }
    const progress = record(value.checking);
    const { completed, total } = progress ?? {};
    const checking = typeof completed === "number" && typeof total === "number" && Number.isSafeInteger(completed) && Number.isSafeInteger(total) && completed >= 0 && total >= completed ? { completed, total } : void 0;
    const expiresIn = typeof value.expiresIn === "number" && value.expiresIn >= 0 && value.expiresIn <= 9e5 ? value.expiresIn : void 0;
    return {
      phase,
      issues,
      checking,
      expiresIn,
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
  function bulkEndpoint(base, origin) {
    const url = new URL(bulkPath.slice(1), base);
    if (url.origin !== origin) throw Error("invalid update service origin");
    return url;
  }
  function readDraft() {
    try {
      const stored = JSON.parse(getStored(draftKey) ?? "null");
      if (Array.isArray(stored) && stored.every((key) => typeof key === "string")) return new Set(stored);
    } catch {
    }
  }
  var BulkClient = class {
    id = tabId();
    state = { view: cleanView(), selected: [], pending: false, tracking: false };
    listeners = /* @__PURE__ */ new Set();
    active;
    visible = false;
    disposed = false;
    timer;
    expiry;
    failures = 0;
    draft = readDraft();
    remember(view, selected) {
      this.draft = new Set(selected.flatMap((i) => view.items[i]?.key ?? []));
      setStored(draftKey, JSON.stringify([...this.draft]));
    }
    forgetSelection() {
      this.draft = void 0;
      setStored(draftKey, null);
    }
    selection(view) {
      if (view.phase === "refreshing") return this.state.selected;
      if (view.phase !== "ready" || !view.ticket || view.protocol !== bulkProtocol) return [];
      const next = view.items.flatMap((item, i) => !this.draft || item.key && this.draft.has(item.key) ? [i] : []);
      if (!view.stale && view.items.length) this.remember(view, next);
      return next;
    }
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
        this.patch({ pending: true });
        void this.request();
      }
      if (!recovering) this.schedule();
    }
    preview = (mode) => {
      if (this.state.tracking) return;
      void this.request({ action: "preview", mode });
    };
    retry = () => {
      const { view, problem, tracking } = this.state;
      if (tracking || problem === "connection" || problem === "timeout") void this.request();
      else this.preview(!problem && view.unread && !view.issues.some((i) => i.reason === "conflict") ? "failed" : "force");
    };
    changeSelection(selected) {
      const { pending, view, tracking } = this.state;
      if (pending || tracking || view.phase !== "ready" || view.stale || !view.ticket) return;
      this.remember(view, selected);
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
      if (view.phase === "ready" && view.ticket && !view.stale && !problem && !tracking && !pending && selected.length) {
        void this.request({ action: "start", ticket: view.ticket, selected: [...selected] });
      }
    };
    stop = () => {
      const view = this.state.view;
      if (view.phase === "running" && view.ticket) void this.request({ action: "stop", ticket: view.ticket });
    };
    dispose() {
      this.disposed = true;
      window.clearTimeout(this.expiry);
      window.clearTimeout(this.timer);
      this.active?.abort();
      this.listeners.clear();
    }
    schedule() {
      window.clearTimeout(this.timer);
      if (this.disposed || this.active) return;
      const { problem, view, tracking } = this.state;
      const transient = problem === "timeout" || problem === "connection";
      if (problem && !transient) return;
      const busy = tracking || view.phase === "refreshing";
      if (!busy && !transient) return;
      if (!this.visible && transient && this.failures >= 5) return;
      const delay = transient ? Math.min(15e3, 1e3 * 2 ** Math.min(4, this.failures++)) : !this.visible || document.hidden ? 2500 : 650;
      this.timer = window.setTimeout(() => {
        void this.request();
      }, delay);
    }
    expire(view) {
      window.clearTimeout(this.expiry);
      if (view.phase !== "ready" || view.stale || view.expiresIn === void 0) return;
      this.expiry = window.setTimeout(() => {
        if (this.state.view === view) this.patch({ view: { ...view, stale: true } });
      }, view.expiresIn);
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
          issue: void 0,
          ...action.action === "start" ? { tracking: true } : {},
          ...action.action === "preview" && this.state.view.phase === "done" ? { view: cleanView(), selected: [] } : {}
        });
      } else if (this.state.problem) this.patch({ pending: true });
      const control = this.active = new AbortController();
      const timeout = window.setTimeout(() => control.abort(), 3e4);
      let stage = "route";
      try {
        const endpoint = bulkEndpoint(document.baseURI, location.origin);
        stage = "network";
        const response = await fetch(endpoint, {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          redirect: "manual",
          signal: control.signal,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tab: this.id, ...action ?? { action: "status" } })
        });
        if (this.active !== control || this.disposed) return;
        stage = "response";
        const http = response.status;
        if (http === 401 || http === 403) {
          this.patch({ problem: "access" });
          return;
        }
        if (http === 404 || http === 405 || response.type === "opaqueredirect") {
          this.patch({ problem: "route" });
          return;
        }
        const isJSON = /^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "");
        if (http === 400) {
          const reply = isJSON ? await response.json().catch(() => void 0) : void 0;
          if (this.active !== control || this.disposed) return;
          if (typeof reply?.protocol === "number" && reply.protocol !== bulkProtocol) {
            this.patch({ problem: "version" });
            return;
          }
          const issue = decodeBadRequest(reply);
          this.patch({
            problem: "request",
            issue,
            ...issue && action?.action === "start" ? { tracking: false } : {}
          });
          return;
        }
        if (http === 408 || http === 429 || http >= 500) {
          this.patch({ problem: "connection" });
          return;
        }
        if (!response.ok && http !== 409) {
          this.patch({ problem: "service" });
          return;
        }
        if (!isJSON) {
          this.patch({ problem: "route" });
          return;
        }
        const view = decodeView(await response.json());
        if (this.active !== control || this.disposed) return;
        this.failures = 0;
        this.expire(view);
        const missing = view.phase === "idle";
        const replaced = http === 409 && view.ticket !== this.state.view.ticket;
        this.patch({
          view,
          selected: this.selection(view),
          tracking: view.phase === "running",
          problem: view.protocol !== bulkProtocol ? "version" : missing ? "missing" : replaced ? "request" : void 0,
          issue: void 0
        });
      } catch {
        if (this.active === control) {
          const problem = control.signal.aborted ? "timeout" : stage === "route" ? "route" : stage === "response" ? "service" : "connection";
          this.patch({ problem });
        }
      } finally {
        window.clearTimeout(timeout);
        if (this.active === control) {
          this.active = void 0;
          if (this.state.pending) this.patch({ pending: false, write: void 0 });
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
    const attached = () => toolbar?.isConnected && !toolbar.hidden && anchor?.parentElement === toolbar;
    function choose() {
      frame = 0;
      if (attached()) return;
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
      if (attached()) return;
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
    state;
    listeners = /* @__PURE__ */ new Set();
    restore = () => this.client.monitor(this.state.visible, !!getStored(dialogKey));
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
      const resume = getStored(dialogKey) === "background";
      setStored(dialogKey, "open");
      this.patch({ visible: true });
      const { view, tracking, pending, problem } = this.client.get();
      const recover = resume || tracking || view.phase === "refreshing" || problem === "timeout" || problem === "connection";
      this.client.monitor(true, !pending && recover);
      if (!pending && !recover) this.client.preview();
    };
    hide = () => this.close(false);
    finish = () => this.close(true);
    close(acknowledge) {
      const { view, tracking, write, problem } = this.client.get();
      const keep = view.phase === "done" && !acknowledge || tracking || view.phase === "refreshing" || write === "preview" || problem === "connection" || problem === "timeout";
      setStored(dialogKey, keep ? "background" : null);
      if (view.phase === "done" && !keep) this.client.forgetSelection();
      this.client.monitor(false);
      this.patch({ visible: false });
    }
  };
  function displayTitle(item) {
    const { title } = item;
    if (typeof title === "string") return title;
    const locale = (document.documentElement.lang || navigator.language).toLowerCase();
    return title?.[locale] ?? title?.[locale.split("-")[0]] ?? title?.en ?? item.name;
  }
  var activeJob = (job) => ["starting", "checking", "removing", "installing", "restoring"].includes(job.status);
  var settled = (job) => job.status !== "queued" && !activeJob(job);
  function controls(client, surface, react, portal, ui, detail, hasDetail) {
    const { createElement: h, Fragment, useSyncExternalStore } = react;
    const {
      Button,
      Modal,
      Tag,
      Tooltip,
      IconDownloadOutlineRegular: Download,
      IconChevronRightOutlineRegular: Right,
      IconRefreshOutlineRegular: Refresh,
      IconCloseOutlineRegular: Close,
      IconWarningOutlineRegular: Alert,
      IconPluginPinwheelOutlineRegular: Plugin,
      IconClockOutlineRegular: Clock,
      IconCheckCircleOutlineRegular: Check,
      IconLoadingOutlineRegular: Loading
    } = ui;
    function Overlay() {
      const t = language();
      const { anchor, visible: visible2 } = useSyncExternalStore(surface.subscribe, surface.get);
      const { view, selected, pending, write, problem, issue, tracking } = useSyncExternalStore(client.subscribe, client.get);
      const { phase, jobs, stop, items } = view;
      const running = phase === "running", done = phase === "done";
      const checking = phase === "refreshing" || write === "preview";
      const ready = phase === "ready" && !view.stale && !checking && !tracking && !problem;
      const transient = problem === "connection" || problem === "timeout";
      const warning = transient ? t.reconnect : problem === "request" ? issue === "tab" ? t.tab : t.request : problem ? t[problem] : view.message === "busy" ? t.busy : !done && !running && !checking && view.stale ? t.changed : phase === "error" ? t.error : void 0;
      const active = jobs.findIndex(activeJob);
      const finished = jobs.filter(settled).length;
      const current = active >= 0 ? active + 1 : finished;
      const progress = jobs.length ? t.running + " " + current + "/" + jobs.length : t.running;
      const entry = tracking ? progress : done && getStored(dialogKey) === "background" ? t.result : checking ? t.refreshing : t.entry;
      const toolbar = anchor && portal(h(
        Tooltip,
        { label: t.title, side: "bottom", portal: true, delayMs: 500, focusDelayMs: 500 },
        h(
          Button,
          {
            variant: "outline",
            size: "sm",
            icon: h(Download, { size: 14 }),
            "aria-label": entry,
            "aria-haspopup": "dialog",
            "data-dsh-general-update-all": "",
            onClick: surface.show
          },
          h("span", null, entry)
        )
      ), anchor);
      if (!visible2) return toolbar;
      const checked = new Set(selected);
      function checkbox(value, mixed, onChange) {
        return h("input", {
          type: "checkbox",
          checked: value,
          disabled: pending || !ready,
          ref: (input) => {
            if (input) input.indeterminate = mixed;
          },
          onChange: (e) => onChange(e.target.checked)
        });
      }
      function artwork(item) {
        return h(
          "span",
          { className: "dge-updates-glyph", "aria-hidden": true },
          h(Plugin, { size: 18 }),
          item.icon && h("img", { src: item.icon, alt: "", key: item.icon, onError: (e) => {
            e.currentTarget.hidden = true;
          } })
        );
      }
      function content(item, job2) {
        const final = job2 && settled(job2);
        return h(
          "div",
          { className: "dge-updates-main" },
          h("span", { className: "dge-updates-name", title: item.name }, displayTitle(item)),
          final ? job2.version && h("span", { className: "dge-updates-version" }, t.active + " " + job2.version) : h("span", { className: "dge-updates-version" }, item.from, h(Right, { size: 13, "aria-hidden": true }), h("b", null, item.to)),
          job2?.failure && h("small", null, t[job2.failure]),
          job2?.oldVersionRestored && h("small", null, t.restored)
        );
      }
      const option = (item, index) => h(
        "li",
        { key: item.name, className: "dge-updates-row", "data-update-name": item.name },
        h("label", { className: "dge-updates-check" }, checkbox(checked.has(index), false, (next) => client.select(index, next)), artwork(item), content(item))
      );
      function taskIcon(job2) {
        const waiting2 = job2.status === "queued" || job2.status === "not-run";
        const icon2 = waiting2 ? Clock : !settled(job2) ? Loading : job2.status === "applied" ? Check : job2.status === "restart" ? Refresh : Alert;
        return h(
          "span",
          { className: "dge-task-icon", "data-tone": tones[job2.status] ?? "muted", "aria-hidden": true },
          h(icon2, { size: 19 })
        );
      }
      const receipt = (job2) => h(
        "li",
        {
          key: job2.item.name,
          className: "dge-updates-row dge-updates-job",
          "data-update-name": job2.item.name,
          "data-update-status": job2.status
        },
        taskIcon(job2),
        content(job2.item, job2),
        h(Tag, { tone: tones[job2.status] ?? "neutral" }, t[job2.status]),
        done && hasDetail() && ["approval", "failed", "unknown", "restore-failed", "restored", "restart"].includes(job2.status) && h(Button, { variant: "ghost", size: "sm", className: "dge-detail", onClick: () => detail(job2.item.name) }, t.details)
      );
      const button = (label2, action, disabled = false, variant = "outline") => h(Button, { variant, disabled, onClick: action }, label2);
      const count2 = checked.size;
      const canStop = running && jobs.some((job2, i) => job2.status === "queued" && i > active) && active >= 0;
      const completed = jobs.filter((j) => j.status === "applied").length;
      const restart = jobs.filter((j) => j.status === "restart").length;
      const incomplete = jobs.length - completed - restart;
      const skipped = jobs.filter((j) => j.status === "not-run").length;
      const summary = [
        completed && t.applied + " " + completed,
        restart && t.restart + " " + restart,
        incomplete > skipped && t.attention + " " + (incomplete - skipped),
        skipped && t["not-run"] + " " + skipped,
        view.message === "stopped" ? t.stopped : view.message === "changed" ? t.changed : ""
      ].filter(Boolean).join(" · ");
      const actions = tracking ? (canStop || stop) && button(stop ? t.stopping : t.stop, client.stop, stop || pending) : done ? h(
        Fragment,
        null,
        incomplete > 0 && button(t.again, () => client.preview("force"), pending),
        button(t.done, surface.finish, false, "primary")
      ) : ready && items.length > 0 && h(
        Fragment,
        null,
        h("label", { className: "dge-updates-check" }, checkbox(count2 === items.length, count2 > 0 && count2 < items.length, client.selectAll), t.selectAll),
        button(t.update + (count2 ? " (" + count2 + ")" : ""), client.start, !count2 || pending, "primary")
      );
      const notice = (text2, description, retry) => h(
        "div",
        { className: "dge-updates-notice" },
        h(Alert, { size: 20, "aria-hidden": true }),
        h("div", { role: "alert" }, h("strong", null, text2), description && h("span", null, description)),
        retry && h(Button, { size: "sm", variant: "primary", onClick: client.retry, disabled: pending }, retry)
      );
      function failures() {
        if (!ready || !view.unread) return;
        const plugins = view.issues.filter((row) => row.reason === "unread" || row.reason === "conflict");
        const sources = [...new Set(view.issues.filter((row) => row.reason === "source" && row.name).map((row) => row.name))];
        const limit = view.issues.some((row) => row.reason === "limit");
        const conflict = plugins.some((row) => row.reason === "conflict");
        const heading = plugins.length || !limit ? t.unread(plugins.length) : t.limit;
        return h(
          "section",
          { className: "dge-updates-issues" },
          notice(
            heading,
            sources.length ? t.unavailable(sources.join(", ")) : void 0,
            limit && !plugins.length && !sources.length ? void 0 : conflict ? t.again : t.retry
          ),
          limit && plugins.length > 0 && h("p", null, t.limit),
          plugins.length > 0 && h(
            "ul",
            { className: "dge-updates-list", "aria-label": heading },
            ...plugins.map((row) => h(
              "li",
              { key: row.name, className: "dge-updates-row dge-updates-issue" },
              artwork(row),
              h("span", { className: "dge-updates-name", title: row.name }, displayTitle(row)),
              row.version && h("span", { className: "dge-updates-version" }, t.active + " " + row.version),
              row.previous && h("small", null, t.previous + " " + row.previous),
              h(Tag, { tone: "warning" }, row.reason === "conflict" ? t.conflict : t.checkFailed)
            ))
          )
        );
      }
      const waiting = checking || phase === "idle" || tracking;
      const job = jobs[active];
      const label = job ? t[job.status] + " · " + displayTitle(job.item) : tracking ? t.running : t.connecting;
      const total = running ? jobs.length : view.checking?.total;
      const completedCount = running ? finished : view.checking?.completed ?? 0;
      const title = done ? t.result : t.title;
      const refresh = !done && !tracking && !warning && (ready || checking) && h(Button, {
        className: "dge-force",
        size: "sm",
        icon: h(Refresh, { size: 15, "aria-hidden": true }),
        variant: "ghost",
        disabled: pending || checking,
        onClick: () => client.preview("force")
      }, t.refresh);
      const meter = !warning && waiting && h(
        "div",
        { className: "dge-updates-progress" },
        h(
          "div",
          { role: "status" },
          h("span", { title: label }, label),
          !!total && h("span", null, completedCount + " / " + total)
        ),
        h(
          "div",
          {
            className: "dge-updates-meter",
            role: "progressbar",
            "aria-label": label,
            "aria-valuemin": 0,
            "aria-valuemax": total || void 0,
            "aria-valuenow": total ? completedCount : void 0
          },
          h("span", { className: "dge-updates-fill", style: { width: (total ? 100 * completedCount / total : 0) + "%" } }),
          h("span", { className: "dge-updates-activity" })
        )
      );
      return h(
        Fragment,
        null,
        toolbar,
        h(
          Modal,
          { open: true, headless: true, title, className: "dge-updates-modal", onClose: surface.hide },
          h(
            "header",
            { className: "dge-updates-head" },
            h("span", { className: "dge-updates-mark" }, h(done ? Check : Download, { size: 18, "aria-hidden": true })),
            h("h2", null, title),
            refresh,
            h(
              Button,
              { className: "dge-updates-close", variant: "ghost", "aria-label": t.close, onClick: surface.hide },
              h(Close, { size: 16, "aria-hidden": true })
            )
          ),
          h(
            "div",
            { "data-dsh-general-bulk-dialog": "", className: "dge-updates-body", "aria-busy": checking || pending },
            warning && notice(warning, void 0, done ? void 0 : transient ? t.reconnectNow : t.retry),
            meter,
            !warning && done && jobs.length > 1 && h("p", { className: "dge-updates-summary", role: "status" }, summary),
            jobs.length ? h("ul", { className: "dge-updates-list" }, ...jobs.map(receipt)) : items.length && !tracking ? h("ul", { className: "dge-updates-list" }, ...items.map(option)) : ready && !view.unread ? h(
              "div",
              { className: "dge-updates-empty", role: "status" },
              upToDate(h),
              h("span", null, t.available)
            ) : null,
            failures()
          ),
          actions && h("footer", { className: "dge-updates-actions" }, actions)
        )
      );
    }
    return Overlay;
  }
  function mountPluginUpdates(ctx, loadReact, loadPortal, loadPrimitives) {
    let openBundle;
    ctx.inject(["pluginNavigation"], (scope) => {
      scope.effect(() => {
        if (getStored(dialogKey) === "open") scope.pluginNavigation.openList();
        if (scope.pluginNavigation.openBundle) openBundle = (name) => scope.pluginNavigation.openBundle?.(name);
        return () => {
          openBundle = void 0;
        };
      }, "dsh-general-reopen-installed-updates");
    });
    ctx.inject(["slots"], (scope) => {
      let client, surface, Overlay;
      try {
        const ui = loadPrimitives();
        client = new BulkClient();
        surface = new Surface(client);
        Overlay = controls(client, surface, loadReact(), loadPortal(), ui, (name) => {
          surface.hide();
          openBundle?.(name);
        }, () => !!openBundle);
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
        const { ids, projected, arrivals } = useMemo(() => {
          const steers = (inbox?.["next-step"] ?? []).filter((message) => message.source?.kind === "user");
          const turns = inbox?.["next-turn"] ?? [];
          const ids2 = new Set(steers.map((message) => message.id));
          const projected2 = steers.length ? {
            ...inbox,
            "next-turn": [...steers, ...turns.filter((item) => !ids2.has(item.id))]
          } : inbox;
          const arrivals2 = new Set(steers.map((message) => message.source?.rpcId).filter((rpcId) => !!rpcId));
          return { ids: ids2, projected: projected2, arrivals: arrivals2 };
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
        const steerIds = new Set(ids);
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
        const next = slots.entries(slot).find((entry) => entry.options.id === "queue" && entry.options.priority !== -50 && typeof entry.component === "function" && !entry.children);
        if (next === native) return;
        remove?.();
        remove = void 0;
        native = next;
        if (!native?.component || slots.entriesOfSlot(slot).find((entry) => entry.options.id === "queue") !== native) return;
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
        mountContinue(ctx, () => require2("react"));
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
            for (const path of ["./client.toolpreview.js", "./client.toolduration.js", "./client.toolgroup.js"]) {
              void require2.async(path).then(({ mount }) => {
                if (!disposed) cleanups.push(mount(scope.sessions));
              }).catch(() => {
              });
            }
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
