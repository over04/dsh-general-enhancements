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

export function activeConversations() {
  const chats = new Map<string, Element>()
  if (document.hidden) return chats
  for (const chat of document.querySelectorAll(chatSelector)) {
    if (!visible(chat) || chat.matches('[data-content-phase]:not([data-content-phase="active"])')) continue
    const session = chat.getAttribute(chatKey)
    if (session && !chats.has(session)) chats.set(session, chat)
  }
  return chats
}

export function inTranscript(node: Element, chat: Element) {
  return node.closest(chatSelector) === chat && !node.closest(
    '[data-chat-turn-spacer], [data-turn-tail], [data-chat-flow-kind="turn-tail"], [data-composer-seat]',
  )
}
