/**
 * Energy KPIs of a facility. Days are facility-local `YYYY-MM-DD` strings; energy is in kWh, water
 * in m³, emissions in kgCO2eq.
 */
import { del, get, getBlob, post, put } from './client'

function rangeQuery({ from, to, definitionSet } = {}) {
  const query = new URLSearchParams()
  if (from) query.set('from', from)
  if (to) query.set('to', to)
  if (definitionSet) query.set('definitionSet', definitionSet)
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
 * @param {{ from?: string, to?: string, definitionSet?: string }} range - id of the definition set
 *   to derive under; without it the one in force in the year of the last day
 */
export function getKpiWindow(facilityId, range, options) {
  return get(`/v1/objects/${facilityId}/kpi/window${rangeQuery(range)}`, options)
}

/** What the computation has and lacks for a range of days; same defaults as `getKpiWindow`. */
export function getKpiGapMap(facilityId, range, options) {
  return get(`/v1/objects/${facilityId}/kpi/gap-map${rangeQuery(range)}`, options)
}

/**
 * Stored daily records, oldest first; a day without a record is left out. Same defaults as
 * `getKpiWindow`.
 *
 * @returns {Promise<Array<{ day: string, state: 'PROVISIONAL'|'SETTLED', computedAt: string,
 *   components: Record<string, object> }>>}
 */
export function getKpiDailyRecords(facilityId, range, options) {
  return get(`/v1/objects/${facilityId}/kpi/records${rangeQuery(range)}`, options)
}

/**
 * @typedef {object} KpiProfileRecord
 * @property {string} slot
 * @property {'METERED'|'PROXIED'|'ABSENT'|'NOT_APPLICABLE'} state
 * @property {number} expectedBindings - at least 1 for METERED
 * @property {{ class: string, domainType: string|null }|null} summingLevel
 * @property {string} comments
 */

/** @returns {Promise<KpiProfileRecord[]>} a slot without a record counts as absent */
export function getKpiMeteringProfile(facilityId, options) {
  return get(`/v1/objects/${facilityId}/kpi/metering-profile`, options)
}

/** @param {KpiProfileRecord} record */
export function setKpiProfileRecord(facilityId, record) {
  const slot = encodeURIComponent(record.slot)
  return put(`/v1/objects/${facilityId}/kpi/metering-profile/${slot}`, record)
}

export function deleteKpiProfileRecord(facilityId, slot) {
  return del(`/v1/objects/${facilityId}/kpi/metering-profile/${encodeURIComponent(slot)}`)
}

/**
 * All declared values, by key and first effective day.
 *
 * @returns {Promise<Array<{ key: string, effectiveFrom: string, value: string, createdAt: string,
 *   createdBy: number, frozen: boolean }>>}
 */
export function getKpiDeclarations(facilityId, options) {
  return get(`/v1/objects/${facilityId}/kpi/declarations`, options)
}

/**
 * Replaces a value of the same key and day, unless a frozen annual snapshot uses it (409).
 *
 * @param {number} facilityId
 * @param {{ key: string, value: string, effectiveFrom: string }} declaration
 */
export function declareKpiValue(facilityId, declaration) {
  return post(`/v1/objects/${facilityId}/kpi/declarations`, declaration)
}

/**
 * Recomputes settled and provisional days, and days without a record. A long period runs as a
 * background task; a short one is finished when this resolves, with `taskId` null.
 *
 * @param {number} facilityId
 * @param {{ from: string, to: string, reason: string }} request - `reason` goes to the audit log
 * @returns {Promise<{ taskId: number|null }>}
 */
export function recomputeKpiDays(facilityId, request) {
  return post(`/v1/objects/${facilityId}/kpi/recompute`, request)
}

/**
 * Computes the days without a record and leaves the others alone; runs as `recomputeKpiDays`.
 *
 * @param {number} facilityId
 * @param {{ from: string, to: string }} request
 * @returns {Promise<{ taskId: number|null, computedDays?: number }>} no count from a background task
 */
export function computeMissingKpiDays(facilityId, request) {
  return post(`/v1/objects/${facilityId}/kpi/compute`, request)
}

/** Rewrites the data of the metrics that mirror the daily records (data origin "Computed"). */
export function rebuildKpiMetrics(facilityId) {
  return post(`/v1/objects/${facilityId}/kpi/resync`)
}

/**
 * @typedef {object} KpiProxy - fixed daily quantity of a flow that no meter sees (ADD), or that a
 *   meter sees but the slot must exclude (DEDUCT)
 * @property {number} id
 * @property {string} slot
 * @property {'ADD'|'DEDUCT'} kind
 * @property {number} dailyQuantity - in the unit of the slot, per 24 hours
 * @property {string} validFrom
 * @property {string|null} validTo - last day in force
 * @property {string} justification
 * @property {number} createdBy
 * @property {string} createdAt
 * @property {number|null} supersededBy
 */

/** @returns {Promise<KpiProxy[]>} superseded ones included */
export function getKpiProxies(facilityId, options) {
  return get(`/v1/objects/${facilityId}/kpi/proxies`, options)
}

/** @param {object} proxy - `KpiProxy` without the fields the server sets */
export function addKpiProxy(facilityId, proxy) {
  return post(`/v1/objects/${facilityId}/kpi/proxies`, proxy)
}

/** Slot and kind stay those of the superseded proxy. */
export function supersedeKpiProxy(facilityId, id, proxy) {
  return post(`/v1/objects/${facilityId}/kpi/proxies/${id}/supersede`, proxy)
}

/** Supersedes the proxy with a copy that ends on `lastDay`. */
export function endKpiProxy(facilityId, id, lastDay) {
  return post(`/v1/objects/${facilityId}/kpi/proxies/${id}/end`, { lastDay })
}

/**
 * @typedef {object} KpiModelParameterSet - one fit of a provider's model, in force until the next
 *   set of the same provider and object
 * @property {number} id
 * @property {string} providerId
 * @property {number|null} objectId - power domain; null for the facility as a whole
 * @property {string|null} objectName - null for the facility, and for an object the user cannot read
 * @property {string} effectiveFrom
 * @property {Record<string, number>} values - by parameter name; empty when the set only ends the
 *   previous one
 * @property {string} justification
 * @property {number} createdBy
 * @property {string} createdAt
 * @property {number|null} supersededBy
 * @property {boolean} inForce - on the facility's current day
 */

/** @returns {Promise<KpiModelParameterSet[]>} of every provider, superseded ones included */
export function getKpiModelParameterSets(facilityId, options) {
  return get(`/v1/objects/${facilityId}/kpi/model-parameter-sets`, options)
}

/** @param {object} set - `KpiModelParameterSet` without the fields the server sets */
export function addKpiModelParameterSet(facilityId, set) {
  return post(`/v1/objects/${facilityId}/kpi/model-parameter-sets`, set)
}

/** Provider and object stay those of the superseded set. */
export function supersedeKpiModelParameterSet(facilityId, id, set) {
  return post(`/v1/objects/${facilityId}/kpi/model-parameter-sets/${id}/supersede`, set)
}

/**
 * @typedef {object} KpiLedgerEntry - contracted energy attributes, which no meter sees
 * @property {number} id
 * @property {'PPA'|'GOO'|'OS_ADJ'} kind
 * @property {'RENEWABLE'|'NUCLEAR'} energyType
 * @property {number} quantity - kWh; 0 for a withdrawn entry, negative only for OS_ADJ of RENEWABLE
 * @property {string} periodFrom
 * @property {string} periodTo
 * @property {string|null} assetCommissioned - not for OS_ADJ
 * @property {string|null} productionFrom - only for GOO, as the two below
 * @property {string|null} productionTo
 * @property {boolean} sameZone
 * @property {string|null} externalRef
 * @property {string} justification
 * @property {number} createdBy
 * @property {string} createdAt
 * @property {number|null} supersededBy
 */

/** @returns {Promise<KpiLedgerEntry[]>} superseded ones included */
export function getKpiLedger(facilityId, options) {
  return get(`/v1/objects/${facilityId}/kpi/ledger`, options)
}

/**
 * What the current entries count for in a reporting year. `dayFrom` is null when the facility was
 * not in operation in that year.
 *
 * @returns {Promise<{ year: number, dayFrom: string|null, setId: string, setVersion: string,
 *   contributions: object[], volumes: Record<string, number> }>}
 */
export function getKpiLedgerQualification(facilityId, year, options) {
  return get(`/v1/objects/${facilityId}/kpi/ledger/qualification?year=${year}`, options)
}

/** @param {object} entry - `KpiLedgerEntry` without the fields the server sets */
export function addKpiLedgerEntry(facilityId, entry) {
  return post(`/v1/objects/${facilityId}/kpi/ledger`, entry)
}

export function supersedeKpiLedgerEntry(facilityId, id, entry) {
  return post(`/v1/objects/${facilityId}/kpi/ledger/${id}/supersede`, entry)
}

/**
 * @typedef {object} KpiSnapshotInfo
 * @property {number} id
 * @property {number} reportingYear
 * @property {number} version
 * @property {number|null} supersedes - id of the previous version
 * @property {string} setId
 * @property {string} setVersion
 * @property {string} frozenAt
 * @property {number} frozenBy - 0 when the server froze it by itself
 * @property {string} reason
 */

/**
 * @typedef {object} KpiSnapshotYear
 * @property {number} year
 * @property {'NONE'|'FROZEN'|'BLOCKED'} status
 * @property {number|null} snapshotId - latest version
 * @property {boolean|null} stale - data of the year changed after the latest version was frozen
 * @property {string|null} firstUnsettledDay - for BLOCKED; null when the facility is not in
 *   operation in the year
 */

/**
 * Every version of every snapshot, and the state of each year since the first daily record.
 *
 * @returns {Promise<{ snapshots: KpiSnapshotInfo[], years: KpiSnapshotYear[] }>}
 */
export function getKpiSnapshots(facilityId, options) {
  return get(`/v1/objects/${facilityId}/kpi/snapshots`, options)
}

/** What was frozen: `window` is a KPI window as `getKpiWindow` returns it. */
export function getKpiSnapshot(facilityId, id, options) {
  return get(`/v1/objects/${facilityId}/kpi/snapshots/${id}`, options)
}

/** The same document, byte for byte as the server stores it. @returns {Promise<Blob>} */
export function getKpiSnapshotFile(facilityId, id) {
  return getBlob(`/v1/objects/${facilityId}/kpi/snapshots/${id}`)
}

/**
 * Permanent: there is no change or deletion of a snapshot. `reason` is mandatory when the year has
 * one already.
 *
 * @param {number} facilityId
 * @param {{ year: number, reason?: string }} request
 */
export function freezeKpiSnapshot(facilityId, request) {
  return post(`/v1/objects/${facilityId}/kpi/snapshots`, request)
}
