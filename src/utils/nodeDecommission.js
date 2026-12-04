import { formatDateTime } from '@/utils/timeFormat'

/**
 * A full node document says it in `state`; an object summary (a tree row) in `isDecommissioned`
 * since netxms df9076064b.
 *
 * @param {object} [object]
 * @returns {boolean}
 */
export function isDecommissioned(object) {
  return object?.state?.decommissioned === true || object?.isDecommissioned === true
}

/**
 * "Scheduled for deletion by the server", with the date when the document carries it (netxms
 * df9076064b).
 *
 * @param {object} [object] - adapted node document
 * @returns {string}
 */
export function deletionScheduleText(object) {
  const date = formatDateTime(object?.decommissionTime)
  return date ? `Scheduled for deletion by the server on ${date}` : 'Scheduled for deletion by the server'
}

/**
 * Body for POST /v1/objects/{id}/decommission. `expirationTime` is left out for the server
 * default, since the WebAPI gives a normal user no way to read that period.
 *
 * @param {object} form
 * @param {'default'|'date'} form.mode
 * @param {Date|null} form.date
 * @param {boolean} form.clearIpAddresses
 * @returns {{ expirationTime?: string, clearIpAddresses: boolean }}
 */
export function buildDecommissionRequest({ mode, date, clearIpAddresses }) {
  const body = { clearIpAddresses: !!clearIpAddresses }
  if (mode === 'date' && date instanceof Date) body.expirationTime = date.toISOString()
  return body
}

/**
 * @param {object} form
 * @param {'default'|'date'} form.mode
 * @param {Date|null} form.date
 * @param {number} [now] - epoch ms
 * @returns {boolean}
 */
export function isDecommissionFormValid({ mode, date }, now = Date.now()) {
  if (mode !== 'date') return true
  return date instanceof Date && date.getTime() > now
}
