/** Annual snapshots of a facility's KPIs, and what differs between two results of a year. */
import {
  COMPONENTS,
  componentDigits,
  componentUnit,
  formatBounds,
  formatEitBasis,
  formatEmissionFactors,
  formatNumber,
  formatRatingClass,
  formatShare,
  kpiText,
} from './kpiDisplay'

export const MAX_REASON_LENGTH = 1023

/** @typedef {'FROZEN'|'OUTDATED'|'READY'|'NOT_READY'|'NOT_IN_OPERATION'} YearState */

export const YEAR_STATE_TEXT = {
  FROZEN: 'Frozen',
  OUTDATED: 'Frozen, outdated',
  READY: 'Ready to freeze',
  NOT_READY: 'Not ready',
  NOT_IN_OPERATION: 'Not in operation',
}

function yearState(year) {
  switch (year.status) {
    case 'FROZEN':
      return year.stale ? 'OUTDATED' : 'FROZEN'
    case 'NONE':
      return 'READY'
    default:
      return year.firstUnsettledDay ? 'NOT_READY' : 'NOT_IN_OPERATION'
  }
}

/**
 * Reporting years, the latest first, each with its versions, the latest first. A year outside the
 * daily records, which the server reports no state for, is there for its snapshots only.
 *
 * @param {{ snapshots?: object[], years?: object[] }|null|undefined} document
 * @returns {Array<{ year: number, state: YearState, firstUnsettledDay: string|null,
 *   freezable: boolean, latest: object|null, versions: object[] }>}
 */
export function snapshotYears(document) {
  const snapshots = document?.snapshots ?? []
  const states = new Map((document?.years ?? []).map((year) => [year.year, year]))
  return [...new Set([...states.keys(), ...snapshots.map((s) => s.reportingYear)])]
    .sort((a, b) => b - a)
    .map((year) => {
      const status = states.get(year)
      const versions = snapshots
        .filter((s) => s.reportingYear === year)
        .sort((a, b) => b.version - a.version)
      const state = status ? yearState(status) : 'FROZEN'
      return {
        year,
        state,
        firstUnsettledDay: status?.firstUnsettledDay ?? null,
        freezable: !!status && ['FROZEN', 'OUTDATED', 'READY'].includes(state),
        latest: versions[0] ?? null,
        versions,
      }
    })
}

/** @param {{ setId?: string, setVersion?: string }} document */
export function definitionSetText({ setId, setVersion }) {
  return [setId, setVersion && `version ${setVersion}`].filter(Boolean).join(', ')
}

/** @param {number} id - 0 for the server itself @param {Array<{ id: number, name: string }>} users */
export function frozenByText(id, users) {
  if (!id) return 'automatically'
  return `by ${users.find((user) => user.id === id)?.name ?? `[${id}]`}`
}

/** @param {number} facilityId @param {{ reportingYear: number, version: number }} snapshot */
export function snapshotFileName(facilityId, { reportingYear, version }) {
  return `kpi-snapshot-${facilityId}-${reportingYear}-v${version}.json`
}

const KPI_ORDER = ['PUE', 'WUE', 'ERF', 'REF', 'LEEF']
const COMPONENT_BY_ID = new Map(COMPONENTS.map((c) => [c.id, c]))

const CARBON_VALUES = [
  ['cue', 'CUE (kgCO₂eq/kWh)'],
  ['emissions', 'Emissions (kgCO₂eq)'],
  ['gridEmissions', 'Grid emissions (kgCO₂eq)'],
  ['generatorEmissions', 'Back-up generator emissions (kgCO₂eq)'],
  ['gridEnergy', 'Grid energy (kWh)'],
  ['generatorEnergy', 'Back-up generator energy (kWh)'],
]

/** Keys of both objects: the known ones in their order, then the others by name. */
function keysOf(known, a, b) {
  const all = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])
  return [
    ...known.filter((key) => all.has(key)),
    ...[...all].filter((k) => !known.includes(k)).sort(),
  ]
}

/** Empty when a number is missing, or when only the bounds differ. */
function differenceText(from, to, digits) {
  if (from == null || to == null) return ''
  const text = formatNumber(Math.abs(to - from), digits)
  if (text === formatNumber(0, digits)) return ''
  return `${to > from ? '+' : '−'}${text}`
}

/** Empty for a value the document does not have, as an older snapshot may not. */
function valueText(value, digits) {
  if (!value) return ''
  if (value.value == null) return kpiText('undefinedValue', value.undefined)
  const bounds = formatBounds(value, digits)
  return formatNumber(value.value, digits) + (bounds ? ` (${bounds})` : '')
}

const ratingText = (key) => (window) =>
  window.classApplicable ? formatRatingClass(window[key]) : 'Not applicable'

const yesNo = (value) => (value ? 'Yes' : 'No')

/**
 * Every field of two KPI windows side by side. Fields differ when their texts do, so a change
 * smaller than the displayed precision is none.
 *
 * @param {object} snapshot - window of the snapshot
 * @param {object} other - window it is compared with
 * @returns {Array<{ id: string, group: string, field: string, snapshot: string, other: string,
 *   difference: string, differs: boolean }>} `difference` only where both are numbers
 */
export function compareWindows(snapshot, other) {
  const rows = []

  function add(group, field, textOf, numberOf, digits) {
    const [a, b] = [textOf(snapshot), textOf(other)]
    const differs = a !== b
    const difference =
      differs && numberOf ? differenceText(numberOf(snapshot), numberOf(other), digits) : ''
    rows.push({ id: `${group}/${field}`, group, field, snapshot: a, other: b, difference, differs })
  }
  const addValue = (group, field, pick) =>
    add(
      group,
      field,
      (w) => valueText(pick(w), 3),
      (w) => pick(w)?.value,
      3,
    )

  add('Period', 'Days', (w) => `${w.dayFrom} – ${w.dayTo}`)
  add('Period', 'Definition set', definitionSetText)
  add('Period', 'IT energy measured at', (w) => formatEitBasis(w.eitBasis))
  add('Period', 'Non-conformant basis', (w) => yesNo(w.nonConformantBasis))
  add('Period', 'Ledger entries', (w) =>
    (w.ledgerEntryIds ?? []).toSorted((a, b) => a - b).join(', '),
  )

  for (const id of keysOf(KPI_ORDER, snapshot.kpis, other.kpis)) {
    addValue('KPI', id, (w) => w.kpis?.[id])
  }
  add('KPI', 'PUE class', ratingText('pueClass'))
  add('KPI', 'WUE class', ratingText('wueClass'))

  for (const [key, label] of CARBON_VALUES) addValue('Carbon', label, (w) => w.carbon?.[key])
  add('Carbon', 'Grid emission factor (gCO₂eq/kWh)', (w) =>
    formatEmissionFactors(w.carbon?.gridFactors),
  )
  add('Carbon', 'Back-up generator emission factor (gCO₂eq/kWh)', (w) =>
    formatEmissionFactors(w.carbon?.generatorFactors),
  )

  for (const id of keysOf([...COMPONENT_BY_ID.keys()], snapshot.components, other.components)) {
    const component = COMPONENT_BY_ID.get(id) ?? { label: id }
    const digits = componentDigits(component)
    const pick = (w) => w.components?.[id]
    const label = component.label
    add(
      'Component',
      `${label} (${componentUnit(component)})`,
      (w) => (pick(w)?.value == null ? '' : formatNumber(pick(w).value, digits)),
      (w) => pick(w)?.value,
      digits,
    )
    add('Component', `${label}: quality`, (w) => kpiText('quality', pick(w)?.quality))
    add('Component', `${label}: completeness`, (w) =>
      pick(w) ? formatShare(pick(w).completeness) : '',
    )
  }

  for (const id of keysOf([], snapshot.quantities, other.quantities)) {
    addValue('Reported quantity', id, (w) => w.quantities?.[id])
  }
  return rows
}
