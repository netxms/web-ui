/**
 * Only the full node document says; object summaries (tree rows) carry no `state`.
 *
 * @param {object} [object]
 * @returns {boolean}
 */
export function isDecommissioned(object) {
  return object?.state?.decommissioned === true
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
