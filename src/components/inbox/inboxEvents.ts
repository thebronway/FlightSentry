/** Fired when Inbox items change, so the navbar refreshes its count. */
export const INBOX_UPDATED_EVENT = 'flightsentry:inbox-updated';
/** Fired by the navbar when the Inbox is already the open route, so the modal reloads. */
export const OPEN_INBOX_EVENT = 'flightsentry:open-inbox';

export function notifyInboxUpdated(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(INBOX_UPDATED_EVENT));
}
