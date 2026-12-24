/**
 * Browser storage keys that a feature writes and the auth store clears when the session ends.
 * Only strings live here, so auth does not pull the chat or the listing form into every page.
 */
/** localStorage: the chat (features/chat/store.ts). */
export const CHAT_KEY = '360ghar:chat-v2';
/** sessionStorage: the unsent listing with the name and phone typed into it (features/post-property/draft.ts). */
export const POST_DRAFT_KEY = '360ghar:post-draft';
