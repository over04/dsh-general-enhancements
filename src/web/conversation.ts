// DOM adapter for transcript rows without a render slot in supported DSH versions.
export const chatKey = 'data-conversation-session'
export const chatSelector = '[data-conversation-content][' + chatKey + ']'
export const callSelector = '[data-chat-call-id]'
export const disclosureSelector = '[data-disclosure-header]'

export function visible(node: Element) {
  return !node.closest('[hidden], [inert], [aria-hidden="true"], [data-turn-process-hidden="true"], ' +
    '[data-turn-process-inline="true"], [data-chat-motion="collapse"]') &&
    node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible'
}

export function activeConversations(includeTransition = false) {
  const chats = new Map<string, Element>()
  if (document.hidden) return chats
  const transitioning = new Map<string, Element>()
  for (const chat of document.querySelectorAll(chatSelector)) {
    const session = chat.getAttribute(chatKey)
    if (!session || !visible(chat)) continue
    const list = chat.matches('[data-content-phase]:not([data-content-phase="active"])') ? transitioning : chats
    if (!list.has(session)) list.set(session,chat)
  }
  return includeTransition && !chats.size ? transitioning : chats
}

export function inTranscript(node: Element, chat: Element) {
  return node.closest(chatSelector) === chat && !node.closest(
    '[data-chat-turn-spacer], [data-turn-tail], [data-chat-flow-kind="turn-tail"], [data-composer-seat]',
  )
}
