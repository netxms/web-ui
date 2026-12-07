import { get, post } from './client'
import { buildWsUrl } from './outputStream'

/**
 * An object summary as the sub-tree and search endpoints give it, plus the ids of its parents
 * that the user can read.
 *
 * @typedef {object} ChangedObject
 * @property {number} id
 * @property {string} class
 * @property {string} name
 * @property {number} status
 * @property {string} timestamp
 * @property {number[]} parentIds
 */

/**
 * Starts a change stream for the session's user. The token in `wsUrl` is single-use and expires
 * unless a socket connects within `expiresIn` seconds. Nobody asked for it, so a 403 is not
 * toasted.
 *
 * @returns {Promise<{ token: string, expiresIn?: number, wsUrl: string }>}
 */
export function createObjectChangeStream() {
  return post('/v1/objects/changes/stream', undefined, {
    priority: 'background',
    suppressForbidden: true,
  })
}

/**
 * Objects changed at or after `since` (server time from a stream frame). The comparison is
 * inclusive to the second, so objects repeat across calls. Deletions are not reported.
 *
 * @param {string} since
 * @param {{ rootObject?: number, classes?: string[] }} [filter]
 * @returns {Promise<{ time: string, objects: ChangedObject[] }>}
 */
export function getObjectChanges(since, { rootObject, classes } = {}) {
  const query = new URLSearchParams({ since })
  if (rootObject) query.set('rootObject', String(rootObject))
  if (classes?.length) query.set('class', classes.join(','))
  return get(`/v1/objects/changes?${query}`, { priority: 'background' })
}

/**
 * Frames are JSON text: `connected`, `changes` (`objects`, `removed`), `sync`, `outOfSync`,
 * `error`, and `pong` for a `{"type":"ping"}`. Anything else is dropped.
 *
 * @param {string} wsPath - `wsUrl` from {@link createObjectChangeStream}
 * @param {object} handlers
 * @param {(frame: { type: string, time?: string, objects?: ChangedObject[], removed?: number[] }) => void} handlers.onFrame
 * @param {() => void} handlers.onClose - also after an error: the browser closes the socket then
 * @returns {WebSocket}
 */
export function openObjectChangeSocket(wsPath, { onFrame, onClose }) {
  const ws = new WebSocket(buildWsUrl(wsPath))
  ws.addEventListener('message', (event) => {
    let frame
    try {
      frame = JSON.parse(event.data)
    } catch {
      return
    }
    if (frame && typeof frame === 'object' && typeof frame.type === 'string') onFrame(frame)
  })
  ws.addEventListener('close', () => onClose())
  return ws
}
