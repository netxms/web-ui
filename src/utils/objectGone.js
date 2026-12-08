/**
 * Why an object on screen is gone: its document had loaded, then the server stopped returning it
 * (a change frame has it reread). The query keeps the last document after the error.
 *
 * @param {object|null|undefined} document - the object query's data
 * @param {{ status?: number }|null|undefined} error - the object query's error
 * @returns {'deleted'|'unreadable'|null}
 */
export function objectGoneReason(document, error) {
  if (!document) return null
  if (error?.status === 404) return 'deleted'
  if (error?.status === 403) return 'unreadable'
  return null
}

/** What happened to it, one sentence. */
export const GONE_TEXT = {
  deleted: 'This object was deleted.',
  unreadable: 'You can no longer read this object.',
}
