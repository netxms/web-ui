/**
 * Energy KPIs of a facility. Days are facility-local `YYYY-MM-DD` strings; energy is in kWh, water
 * in m³, emissions in kgCO2eq.
 */
import { get } from './client'

function rangeQuery({ from, to } = {}) {
  const query = new URLSearchParams()
  if (from) query.set('from', from)
  if (to) query.set('to', to)
  const text = query.toString()
  return text ? `?${text}` : ''
}

/** Engine state: provider, skip reason, last computed and settled days. */
export function getKpiStatus(facilityId, options) {
  return get(`/v1/objects/${facilityId}/kpi`, options)
}

/**
 * KPIs derived for a range of days. Without `from` the server starts on January 1 of the last
 * day's year, without `to` it ends yesterday. 409 with `reason` for a facility in design, or not
 * in operation in the range.
 *
 * @param {number} facilityId
 * @param {{ from?: string, to?: string }} range
 */
export function getKpiWindow(facilityId, range, options) {
  return get(`/v1/objects/${facilityId}/kpi/window${rangeQuery(range)}`, options)
}

/** What the computation has and lacks for a range of days; same defaults as `getKpiWindow`. */
export function getKpiGapMap(facilityId, range, options) {
  return get(`/v1/objects/${facilityId}/kpi/gap-map${rangeQuery(range)}`, options)
}
