/** Energy attribute ledger of a facility: contracted energy the operator enters by hand. */
import { formatNumber, kpiText } from './kpiDisplay'

export const LEDGER_KINDS = ['PPA', 'GOO', 'OS_ADJ']
export const ENERGY_TYPES = ['RENEWABLE', 'NUCLEAR']
export const MAX_REFERENCE_LENGTH = 127

const yearOf = (day) => Number(day.slice(0, 4))

export const isWithdrawn = (entry) => entry.quantity === 0

/** @param {{ periodFrom: string, periodTo: string }} entry @param {number} year */
export function coversYear(entry, year) {
  return yearOf(entry.periodFrom) <= year && year <= yearOf(entry.periodTo)
}

/**
 * Reporting years to offer, the latest first: those the current entries cover and `always`.
 *
 * @param {import('@/api/kpiApi').KpiLedgerEntry[]} entries
 * @param {number[]} always
 */
export function ledgerYears(entries, always) {
  const years = new Set(always)
  for (const entry of entries) {
    if (entry.supersededBy) continue
    for (let y = yearOf(entry.periodFrom); y <= yearOf(entry.periodTo); y++) years.add(y)
  }
  return [...years].sort((a, b) => b - a)
}

/** What the operator states in an entry, without the fields the server sets. */
export function ledgerContent(entry) {
  const { kind, energyType, quantity, periodFrom, periodTo, justification } = entry
  const { assetCommissioned, productionFrom, productionTo, sameZone, externalRef } = entry
  return {
    kind,
    energyType,
    quantity,
    periodFrom,
    periodTo,
    assetCommissioned,
    productionFrom,
    productionTo,
    sameZone,
    externalRef,
    justification,
  }
}

/**
 * Reporting years with a frozen snapshot that a change of an entry makes outdated.
 *
 * @param {Array<{ year: number, status: string }>} [snapshots] - from the KPI status
 * @param {Array<object|null>} versions - the entry before and after the change
 */
export function frozenYears(snapshots, versions) {
  return (snapshots ?? [])
    .filter(({ status }) => status === 'FROZEN')
    .map(({ year }) => year)
    .filter((year) => versions.some((version) => version && coversYear(version, year)))
}

/** @param {number[]} years */
export function frozenYearsNote(years) {
  if (!years.length) return ''
  return years.length === 1
    ? `The annual snapshot of ${years[0]} is frozen; this change makes it outdated.`
    : `The annual snapshots of ${years.join(', ')} are frozen; this change makes them outdated.`
}

const VOLUMES = [
  ['ERES_PPA', 'RENEWABLE', 'PPA'],
  ['ERES_GOO', 'RENEWABLE', 'GOO'],
  ['ERES_OS_ADJ', 'RENEWABLE', 'OS_ADJ'],
  ['ENUC_PPA', 'NUCLEAR', 'PPA'],
  ['ENUC_GOO', 'NUCLEAR', 'GOO'],
  ['ENUC_OS_ADJ', 'NUCLEAR', 'OS_ADJ'],
]

/** Qualifying volumes of a year that are not zero. @param {Record<string, number>} [volumes] */
export function volumeRows(volumes = {}) {
  return VOLUMES.filter(([id]) => volumes[id]).map(([id, energyType, kind]) => ({
    id,
    kind: kpiText('ledgerKind', kind),
    energyType: kpiText('energyType', energyType),
    volume: formatNumber(volumes[id]),
    // An on-site adjustment never counts under the stricter requirements.
    nc: kind === 'OS_ADJ' ? '' : formatNumber(volumes[`${id}_NC`] ?? 0),
  }))
}
