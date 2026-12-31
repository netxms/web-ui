/**
 * Texts and figures of the energy KPI views. The server sends states and reasons as codes; a code
 * missing here (a newer server's) is shown as it is.
 */
import { DCI_SYSTEM_TAGS } from './dciSystemTags'

/** Energy and water components in the legacy client's order; `short` heads the narrow day columns. */
export const COMPONENTS = [
  { id: 'EIT', label: 'IT equipment energy', short: 'IT' },
  { id: 'EDC_GROSS', label: 'Total facility energy', short: 'Facility' },
  { id: 'EDC_BG', label: 'Back-up generator energy', short: 'Generators' },
  { id: 'RES_OS', label: 'On-site renewable energy', short: 'Renewable' },
  { id: 'HU', label: 'Heat upgrade energy', short: 'Heat upgrade' },
  { id: 'WIN', label: 'Water intake', short: 'Water', water: true },
  { id: 'WIN_FRE', label: 'Freshwater intake', short: 'Freshwater', water: true },
  { id: 'REUSE', label: 'Reused energy', short: 'Reuse' },
]

const COMPONENT_LABEL = Object.fromEntries(COMPONENTS.map((c) => [c.id, c.label]))

export const componentUnit = ({ water }) => (water ? 'm³' : 'kWh')
export const componentDigits = ({ water }) => (water ? 3 : 1)

/** @param {string|null} id */
export function componentLabel(id) {
  return COMPONENT_LABEL[id] ?? id ?? ''
}

const SLOT_LABEL = Object.fromEntries(
  DCI_SYSTEM_TAGS.map(({ tag, label }) => [
    tag,
    label.replace(/^EED - /, '').replace(/ \([A-Z_]+\)$/, ''),
  ]),
)

/** @param {string} tag - slot tag without qualifier, e.g. `eed.edc` */
export function slotLabel(tag) {
  return SLOT_LABEL[tag] ?? tag
}

const TEXTS = {
  skip: {
    ENGINE_DISABLED: 'The KPI engine is disabled for this facility.',
    PROVIDER_NOT_REGISTERED:
      'The KPI provider configured for this facility is not registered on the server.',
    TIME_ZONE_UNAVAILABLE:
      'The time zone of this facility is not known, so its days cannot be computed.',
    FACILITY_IN_DESIGN: 'The facility is declared as being in design, so no KPIs are computed.',
    DATABASE_FAILURE: 'The last KPI computation stopped on a database failure.',
  },
  undefinedValue: {
    MISSING_INPUT: 'Missing input',
    ZERO_DENOMINATOR: 'Zero denominator',
    NOT_IN_SET: 'Not in the definition set',
    FACTOR_NOT_DECLARED: 'Emission factor not declared',
  },
  quality: {
    MEASURED: 'Measured',
    PROXY: 'Proxy',
    ESTIMATED: 'Estimated',
    INTERPOLATED: 'Interpolated',
    MISSING: 'Missing',
  },
  slotState: {
    METERED: 'Metered',
    PROXIED: 'Proxied',
    ABSENT: 'Absent',
    NOT_APPLICABLE: 'Not applicable',
  },
  dayState: { SETTLED: 'Settled', PROVISIONAL: 'Provisional' },
  issue: {
    LEVEL_AMBIGUOUS:
      'Meters sit at several levels and no summing level is declared, so none of them counts.',
    PROFILE_CONTRADICTION: 'Declared not applicable, but meters are bound to it.',
    BASIS_BELOW_MINIMUM:
      'IT energy is measured above PDU level, which the regulation does not accept.',
    WATER_UNCLASSIFIED:
      'Water intake is metered, but its freshwater share is neither metered nor declared.',
    NUCLEAR_GENERATION_UNMETERED:
      'A nuclear generator is on site, and its energy is not part of the metered facility energy.',
  },
  rejection: {
    COMPUTED_ORIGIN: 'The metric is written by the KPI engine itself.',
    NO_UNIT: 'The metric has no unit.',
    APPARENT_POWER: 'The metric is apparent power (VA), which cannot be converted to active power.',
    REACTIVE_POWER: 'The metric is reactive power.',
    NOT_A_FLOW_QUANTITY: 'The unit is not one of energy, power, volume or flow.',
    UNKNOWN_UNIT: 'The unit is not known to the KPI engine.',
    UNIT_SLOT_MISMATCH: 'The unit does not fit this quantity.',
    RATE_WITH_DELTA: 'Power or flow must be collected without delta calculation.',
    AVERAGE_DELTA_ON_QUANTITY: 'Energy or volume cannot use average delta calculation.',
    UNBOUND:
      'Neither the metric owner nor its related object is a facility, power domain, cooling zone or rack.',
    OUTSIDE_FACILITY: 'The object the metric is bound to is outside this facility.',
    AMBIGUOUS_FACILITY: 'The object the metric is bound to belongs to several facilities.',
    SLOT_RETIRED: 'The interpretation tag is retired.',
    LEVEL_NOT_ALLOWED: 'This quantity cannot be metered at that object or domain type.',
    SOURCE_KIND_MISMATCH: 'The energy source of the generator domain does not fit this quantity.',
    QUALIFIER_REQUIRED: 'The feed qualifier is missing.',
    QUALIFIER_NOT_ALLOWED: 'A feed qualifier is not allowed here.',
    QUALIFIER_UNKNOWN_FEED: 'The feed qualifier matches no feed tag.',
    SLOT_DEFERRED: 'The KPI engine does not support this quantity yet.',
    DELTA_DATA_TYPE: 'Delta calculation needs a signed integer or float data type.',
    DELTA_NOT_ALL_STORED: 'With delta calculation, every sample must be stored.',
  },
  diagnostic: {
    DUPLICATE_TIMESTAMP: 'Several samples have the same timestamp',
    TOO_FEW_SAMPLES: 'Too few samples',
    NON_MEASURED_SAMPLE: 'Sample is not a measured value',
    NEGATIVE_VALUE: 'Negative value',
    GAP_NOT_BRIDGED: 'Gap in samples is too long to bridge',
    COUNTER_DECREASE: 'Counter went down',
    IMPLAUSIBLE_INCREMENT: 'Counter increment is implausibly high',
    UNRESOLVED_BOUNDARY: 'No sample close enough to the start or end of the day',
    INTERVAL_WITHOUT_START: 'Interval value without a start time',
    INTERVAL_AFTER_GAP: 'Interval value follows a gap',
    UNCOVERED_TIME: 'Part of the day is not covered by samples',
    INSUFFICIENT_COVERAGE: 'Samples cover too little of the day',
    PROFILE_INVALID: 'Metering profile entry is not valid',
    SLOT_ABSENT: 'Not metered, proxied or declared not applicable',
    SLOT_LEVEL_AMBIGUOUS: 'Summing level is ambiguous',
    BINDING_COUNT_MISMATCH: 'Number of meters differs from the expected one',
    INPUT_REFUSED: 'Data of a meter was refused',
    SUBSET_UNRESOLVED: 'A quantity this one depends on has no value',
    NEGATIVE_RESULT: 'Computed value is negative',
    NO_VALID_PROXY: 'No proxy in force',
    DEDUCTION_WITHOUT_MEASUREMENT: 'Proxy deducts from a quantity that is not metered',
    PROXY_IGNORED_STATE: 'Proxy ignored in the current state of the quantity',
    PROXY_USED: 'Proxy used',
    CONTEXT_INPUT_MISSING: 'No usable data for an input of the KPI provider',
    MODEL_PARAMETER_MISSING: 'No model parameter value for the day',
  },
  declaration: {
    reportedName: 'Reported name',
    operatorName: 'Operator name',
    dcType: 'Data center type',
    locationNuts3: 'Location (NUTS 3 code)',
    entryIntoOperation: 'Entry into operation',
    certification: 'Certification',
    gridFlexibility: 'Grid flexibility',
    wasteHeatReuseReady: 'Ready for waste heat reuse',
    mixedUseBuilding: 'Mixed-use building',
    freshwaterBasis: 'Freshwater classification basis',
    goGranularity: 'Granularity of guarantees of origin',
    gridEmissionFactor: 'Grid emission factor',
    generatorEmissionFactor: 'Back-up generator emission factor',
    emissionFactorBasis: 'Source and basis of emission factors',
  },
  declarationValue: {
    YES: 'Yes',
    NO: 'No',
    NATIONAL: 'National rules',
    REGULATION: 'Definition of the regulation',
    ANNUAL: 'Annual',
    MONTHLY: 'Monthly',
    DAILY: 'Daily',
    HOURLY: 'Hourly',
  },
  ledgerKind: {
    PPA: 'Power purchase agreement',
    GOO: 'Guarantee of origin',
    OS_ADJ: 'On-site adjustment',
  },
  energyType: { RENEWABLE: 'Renewable', NUCLEAR: 'Nuclear' },
  ledgerReason: {
    NONE: '',
    OUTSIDE_REPORT_YEAR: 'Period is outside the reporting year',
    PERIOD_PARTLY_OUTSIDE: 'Period is partly outside the reporting year',
    ASSET_AGE_UNKNOWN: 'Asset commissioning date is not known',
    GRANULARITY_NOT_DECLARED: 'Granularity is not declared',
    PRODUCTION_PERIOD_MISSING: 'Production period is missing',
    PERIOD_EXCEEDS_GRANULARITY: 'Period is longer than the declared granularity',
    PRODUCTION_PERIOD_MISMATCH: 'Production period does not match',
    ZONE_NOT_MATCHED: "Production in the facility's bidding zone or Member State is not confirmed",
    ASSET_TOO_OLD: 'Asset is too old',
  },
  warning: { RATED_POWER_EXCEEDED: 'Values exceed the rated power' },
  proxyKind: { ADD: 'Add', DEDUCT: 'Deduct' },
  proxyState: { UPCOMING: 'Upcoming', IN_FORCE: 'In force', ENDED: 'Ended' },
  parameterSetState: { UPCOMING: 'Upcoming', IN_FORCE: 'In force', ENDED: 'Ended' },
  levelClass: {
    Facility: 'Facility',
    PowerDomain: 'Power domain',
    CoolingZone: 'Cooling zone',
    Rack: 'Rack',
  },
  domainType: {
    GRID_ENTRY: 'grid entry',
    GENERATOR: 'generator',
    UPS: 'UPS',
    PDU: 'PDU',
    BUSWAY: 'busway',
    OTHER: 'other',
  },
}

/**
 * @param {keyof typeof TEXTS} kind
 * @param {string|null|undefined} code
 */
export function kpiText(kind, code) {
  if (code == null) return ''
  return TEXTS[kind][code] ?? code
}

/** Measurement basis of IT energy, by the server's index. */
const EIT_BASIS_LABELS = ['other', 'UPS', 'PDU or busway', 'rack']

export const NO_VALUE = '—'

/** @param {number|null|undefined} value */
export function formatNumber(value, digits = 1) {
  if (value == null) return NO_VALUE
  return value.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** @param {number} quantity @param {string|null|undefined} unit - as the server spells it */
export function formatDailyQuantity(quantity, unit) {
  const text = quantity.toLocaleString(undefined, { maximumFractionDigits: 6 })
  return [text, unitText(unit)].filter(Boolean).join(' ')
}

/** @param {string|null|undefined} unit */
export function unitText(unit) {
  return unit === 'm3' ? 'm³' : (unit ?? '')
}

/** @param {{ validFrom: string, validTo: string|null }} proxy */
export function formatValidity({ validFrom, validTo }) {
  return validTo ? `${validFrom} – ${validTo}` : `from ${validFrom}`
}

/**
 * Regulatory quantities a ledger entry adds to; the `_NC` one has stricter criteria of its own.
 *
 * @param {{ qualifies: boolean, quantity: string|null, nc: boolean }} contribution
 */
export function formatContribution({ qualifies, quantity, nc }) {
  if (!qualifies) return 'does not qualify'
  return nc ? `${quantity}, ${quantity}_NC` : quantity
}

/** @param {number|null|undefined} fraction - 0 to 1 */
export function formatShare(fraction) {
  return fraction == null ? NO_VALUE : `${formatNumber(fraction * 100)} %`
}

/** "1.32 – 1.41"; empty without bounds, or when both round to the value itself. */
export function formatBounds({ value, lower, upper } = {}, digits = 1) {
  if (lower == null || upper == null) return ''
  const [low, high] = [formatNumber(lower, digits), formatNumber(upper, digits)]
  return low === high && low === formatNumber(value, digits) ? '' : `${low} – ${high}`
}

/** @param {{ value: string, low?: string, high?: string }|null} rating */
export function formatRatingClass(rating) {
  if (!rating?.value) return ''
  const low = rating.low ?? rating.value
  const high = rating.high ?? rating.value
  if (low === rating.value && high === rating.value) return `Class ${rating.value}`
  return `Class ${rating.value} (low ${low}, high ${high})`
}

/** @param {{ class: string, domainType: string|null }|null} level */
export function formatLevel(level) {
  if (!level) return ''
  const label = kpiText('levelClass', level.class)
  return level.domainType ? `${label} (${kpiText('domainType', level.domainType)})` : label
}

/** One factor alone, several each with their days. */
export function formatEmissionFactors(periods) {
  const text = (factor) => factor.toLocaleString(undefined, { maximumFractionDigits: 6 })
  if (!periods?.length) return ''
  if (periods.length === 1) return text(periods[0].factor)
  return periods.map((p) => `${text(p.factor)} (${p.dayFrom} – ${p.dayTo})`).join(', ')
}

/** Name of an object of the gap map, or its id when the user cannot read it. */
export function objectText(id, name) {
  if (!id) return ''
  return name ?? `[${id}]`
}

/** The object of a set of model parameters; no id means the facility as a whole. */
export function parameterObjectText({ objectId, objectName }) {
  return objectId ? objectText(objectId, objectName) : 'Whole facility'
}

/** `name` is null exactly for an object the user cannot read. */
export function canOpen(id, name) {
  return !!id && name != null
}

export const PERIOD_OPTIONS = [
  { value: 'currentYear', label: 'Current reporting year' },
  { value: 'previousYear', label: 'Previous year' },
  { value: 'last12Months', label: 'Last 12 months' },
  { value: 'custom', label: 'Custom' },
]

/** Local calendar day as `YYYY-MM-DD`. @param {Date} date */
export function toDay(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** @param {unknown} text @returns {Date|null} local midnight; null for anything but a real day */
export function parseDay(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof text === 'string' ? text : '')
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return toDay(date) === text ? date : null
}

/**
 * Period in a route query; anything incomplete reads as the current year.
 *
 * @param {Record<string, unknown>} query
 * @returns {{ preset: string, from?: string, to?: string }}
 */
export function periodFromQuery(query) {
  const { period, from, to } = query
  if (period === 'custom') {
    if (parseDay(from) && parseDay(to) && from <= to) return { preset: 'custom', from, to }
  } else if (PERIOD_OPTIONS.some((option) => option.value === period)) {
    return { preset: period }
  }
  return { preset: 'currentYear' }
}

/** Undefined values drop the parameter from the URL. */
export function periodToQuery({ preset, from, to }) {
  return {
    period: preset === 'currentYear' ? undefined : preset,
    from: preset === 'custom' ? from : undefined,
    to: preset === 'custom' ? to : undefined,
  }
}

/**
 * Days to ask for. The current year is left to the server, which knows the facility's own date.
 *
 * @param {{ preset: string, from?: string, to?: string }} period
 * @param {Date} [now]
 * @returns {{ from?: string, to?: string }}
 */
export function periodRange({ preset, from, to }, now = new Date()) {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()]
  switch (preset) {
    case 'previousYear':
      return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` }
    case 'last12Months':
      return {
        from: toDay(new Date(year - 1, month, day)),
        to: toDay(new Date(year, month, day - 1)),
      }
    case 'custom':
      return { from, to }
    default:
      return {}
  }
}

/** A day before the facility went into operation is not expected to have a record. */
function inOperation(day, clipDay) {
  return !clipDay || day.day >= clipDay
}

/** What share of the IT energy is measured at which level. @param {object|null} basis */
export function formatEitBasis(basis) {
  if (basis?.lowest == null) return ''
  return basis.shares
    .map((share, i) => ({ share, label: EIT_BASIS_LABELS[i] }))
    .filter(({ share }) => share > 0)
    .map(({ share, label }) => `${label} ${formatShare(share)}`)
    .join(', ')
}

/** The day has no record, or a component without a value. */
export function lacksInput(day, clipDay) {
  if (!inOperation(day, clipDay)) return false
  return !day.state || Object.values(day.components ?? {}).includes('MISSING')
}

/** The day lacks input, or has a component that is estimated or interpolated. */
export function hasDayProblem(day, clipDay) {
  if (lacksInput(day, clipDay)) return true
  return Object.values(day.components ?? {}).some((q) => q !== 'MEASURED' && q !== 'PROXY')
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

/** Why a slot that a required data point needs has no source. */
function missingSourceText(slot) {
  const state = slot.effective?.state
  const meters = slot.bindings.length
  if (state === 'METERED') return 'Declared as metered, but no meter counts.'
  if (state === 'PROXIED') return 'Declared as proxied, but no proxy is in force.'
  if (slot.profile) return 'Declared as absent.'
  return meters
    ? `${plural(meters, 'meter is', 'meters are')} tagged, but the metering profile does not declare the quantity as metered.`
    : 'Not declared in the metering profile.'
}

/**
 * What is wrong with one slot.
 *
 * @param {object} slot - from the gap map
 * @param {boolean} unsatisfied - a required data point has no source because of the slot
 * @returns {Array<{ text: string, code?: string }>} `code` is the server's, where it sent one
 */
export function slotProblems(slot, unsatisfied) {
  const problems = slot.issues.map((code) => ({ text: kpiText('issue', code), code }))
  if (unsatisfied) problems.push({ text: missingSourceText(slot) })
  if (slot.requiredByProvider && !slot.primaryBindings) {
    problems.push({ text: 'The KPI provider needs this input, but no metric supplies it.' })
  }
  const expected = slot.effective?.expectedBindings ?? 0
  if (slot.effective?.state === 'METERED' && expected > 0 && slot.primaryBindings !== expected) {
    problems.push({
      text: `${plural(expected, 'meter', 'meters')} expected, ${slot.primaryBindings} found.`,
    })
  }
  if (slot.rejected.length) {
    const codes = [...new Set(slot.rejected.map((r) => r.reason))]
    const reasons = codes.map((code) => kpiText('rejection', code)).join(' ')
    problems.push({
      text: `${plural(slot.rejected.length, 'meter', 'meters')} rejected: ${reasons}`,
      code: codes.join(', '),
    })
  }
  const silent = slot.bindings.filter((b) => b.samples?.observed === 0).length
  if (silent) {
    problems.push({
      text: `${plural(silent, 'meter has', 'meters have')} no samples in the period.`,
    })
  }
  return problems
}

/** Slots that leave a required data point without a source; a point may also need a deducted slot. */
function unsatisfiedSlots(gapMap) {
  const slots = new Map(gapMap.slots.map((slot) => [slot.tag, slot]))
  const failing = new Set()
  for (const point of gapMap.definitionSet?.dataPoints ?? []) {
    if (point.satisfied || !point.slot) continue
    const tags = [point.slot, point.deductedSlot].filter((tag) => slots.has(tag))
    const without = tags.filter((tag) => hasNoSource(slots.get(tag)))
    for (const tag of without.length ? without : tags) failing.add(tag)
  }
  return failing
}

function hasNoSource(slot) {
  switch (slot.effective?.state) {
    case 'METERED':
      return slot.primaryBindings === 0
    case 'PROXIED':
      return slot.proxies.length === 0
    case 'NOT_APPLICABLE':
      return false
    default:
      return true
  }
}

/**
 * The gap map condensed to what someone has to act on. Data points that come only from the energy
 * attribute ledger are left out: a facility without such contracts has nothing to enter there.
 *
 * @param {object} gapMap
 * @returns {{ slots: Array<{ tag: string, problems: Array<{ text: string, code?: string }> }>, declarations: string[],
 *   parameters: string[], daysLacking: number, daysWithoutRecord: number, daysTotal: number }}
 */
export function gapSummary(gapMap) {
  const clipDay = gapMap.engine?.clipDay
  const unsatisfied = unsatisfiedSlots(gapMap)
  const days = gapMap.days.filter((day) => inOperation(day, clipDay))
  return {
    slots: gapMap.slots
      .map((slot) => ({ tag: slot.tag, problems: slotProblems(slot, unsatisfied.has(slot.tag)) }))
      .filter((slot) => slot.problems.length),
    declarations: gapMap.missingDeclarations ?? [],
    parameters: (gapMap.modelParameters ?? []).filter((p) => p.missing).map((p) => p.name),
    daysLacking: days.filter((day) => lacksInput(day)).length,
    daysWithoutRecord: days.filter((day) => !day.state).length,
    daysTotal: days.length,
  }
}
