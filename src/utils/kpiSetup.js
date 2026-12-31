/** Metering profile and declarations of a facility, as the setup tables and dialogs show them. */
import { POWER_DOMAIN_TYPE_OPTIONS } from './dataCenterProperties'
import { formatLevel, kpiText, parseDay, toDay, unitText } from './kpiDisplay'

export const MAX_COMMENT_LENGTH = 255
export const MAX_DECLARATION_LENGTH = 255
export const MAX_JUSTIFICATION_LENGTH = 1023
/** g CO2eq per kWh */
export const MAX_EMISSION_FACTOR = 5000
/** The server computes longer periods in the background. */
export const MAX_DIRECT_DAYS = 31

const STATES = ['METERED', 'PROXIED', 'ABSENT', 'NOT_APPLICABLE']
/** Exist at every facility, so the server refuses to have them declared not applicable. */
const ALWAYS_APPLICABLE = new Set(['EIT', 'EDC_GROSS'])

/** @param {object[]} [slots] - from the catalog; only first-class ones can be configured */
export function configurableSlots(slots) {
  return (slots ?? []).filter((slot) => slot.tier === 'FIRST_CLASS')
}

/** @param {{ component: string|null }|null} slot - from the catalog */
export function profileStateOptions(slot) {
  return STATES.filter(
    (state) => state !== 'NOT_APPLICABLE' || !ALWAYS_APPLICABLE.has(slot?.component),
  ).map((value) => ({ value, label: kpiText('slotState', value) }))
}

/** Not empty, which a Select would show as nothing selected. */
const NO_LEVEL = 'NONE'

export function levelKey(level) {
  return level ? [level.class, level.domainType].filter(Boolean).join('/') : NO_LEVEL
}

/**
 * Levels a slot can be summed at; a power domain only together with its type.
 *
 * @param {{ bindableAt: string[], domainTypes: string[] }|null} slot - from the catalog
 * @returns {Array<{ value: string, label: string, level: object|null }>} `value` is `levelKey`
 */
export function summingLevelOptions(slot) {
  const types = slot?.domainTypes?.length
    ? slot.domainTypes
    : POWER_DOMAIN_TYPE_OPTIONS.map((option) => option.value)
  const levels = (slot?.bindableAt ?? []).flatMap((objectClass) =>
    objectClass === 'PowerDomain'
      ? types.map((domainType) => ({ class: objectClass, domainType }))
      : [{ class: objectClass, domainType: null }],
  )
  return [
    { value: NO_LEVEL, label: 'Not specified', level: null },
    ...levels.map((level) => ({ value: levelKey(level), label: formatLevel(level), level })),
  ]
}

const FORMAT_HINTS = {
  NUTS3: 'Two-letter country code and three letters or digits, for example DE300.',
  ENTRY_INTO_OPERATION:
    'YYYY-MM or YYYY-MM-DD, or DESIGN:YYYY for a facility that is not in operation yet.',
  CERTIFICATION: 'NONE, SELF:<scheme> or THIRD_PARTY:<scheme>.',
  EMISSION_FACTOR: 'Grams of CO2 equivalent per kWh, 0 to 5000.',
}

/** @param {string} format - of a declaration key in the catalog */
export function declarationFormatHint(format) {
  return FORMAT_HINTS[format] ?? ''
}

/** What the first effective day does; emission factors are the only values applied day by day. */
export function effectiveDayHint(format) {
  if (format === 'EMISSION_FACTOR') return 'Applies to every day from this one on.'
  const lastDay = 'A period uses the value in force on its last day'
  return format === 'ENTRY_INTO_OPERATION'
    ? `${lastDay} and leaves out the days before the entry into operation.`
    : `${lastDay}.`
}

/** @param {string} format @param {string|null|undefined} value */
export function declarationValueText(format, value) {
  if (value == null) return ''
  if (format === 'EMISSION_FACTOR') {
    const factor = Number(value).toLocaleString(undefined, { maximumFractionDigits: 6 })
    return `${factor} g CO2eq/kWh`
  }
  return format === 'YES_NO' || format === 'ENUM' ? kpiText('declarationValue', value) : value
}

/**
 * @param {Array<{ effectiveFrom: string }>} records - of one key, in any order
 * @param {string} day - `YYYY-MM-DD`
 * @returns {{ current: object|null, next: object|null }} in force on the day, and the one after it
 */
export function declarationsAround(records, day) {
  const sorted = [...records].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  return {
    current: sorted.findLast((record) => record.effectiveFrom <= day) ?? null,
    next: sorted.find((record) => record.effectiveFrom > day) ?? null,
  }
}

/** The whole year for a first value, so that the running reporting period has one. */
export function defaultEffectiveDay(current, now = new Date()) {
  return current ? toDay(now) : `${now.getFullYear()}-01-01`
}

/**
 * Days that an earlier entry into operation adds; the engine never goes back before its first
 * record on its own.
 *
 * @param {string|null} previous - declared values
 * @param {string} next
 * @returns {{ from: string, to: string }|null}
 */
export function addedDays(previous, next) {
  // Not a day when in design; a month means its first day.
  const dayOf = (value) => (/^\d{4}-/.test(value ?? '') ? value.padEnd(10, '-01') : null)
  const [before, after] = [dayOf(previous), dayOf(next)]
  if (!before || !after || after >= before) return null
  return { from: after, to: shiftDay(before, -1) }
}

/** @param {string} day - `YYYY-MM-DD` @param {number} count */
export function shiftDay(day, count) {
  const date = parseDay(day)
  date.setDate(date.getDate() + count)
  return toDay(date)
}

/** @param {object[]} [slots] - from the catalog; a proxy needs a slot that is part of the records */
export function proxySlots(slots) {
  return configurableSlots(slots).filter((slot) => slot.component)
}

/** The engine ignores proxies of a slot in any other state. @param {string|null|undefined} state */
export const usesProxies = (state) => state === 'METERED' || state === 'PROXIED'

/** @param {{ validFrom: string, validTo: string|null }} proxy @returns {string} */
export function proxyState(proxy, today = toDay(new Date())) {
  if (proxy.validFrom > today) return 'UPCOMING'
  return proxy.validTo && proxy.validTo < today ? 'ENDED' : 'IN_FORCE'
}

/**
 * A proxy or ledger entry with every version it superseded, the latest first.
 *
 * @param {Array<{ id: number, supersededBy: number|null }>} records
 */
export function versionChain(records, current) {
  const versions = []
  for (let version = current; version;) {
    versions.push(version)
    const { id } = version
    version = records.find((record) => record.supersededBy === id)
  }
  return versions
}

/**
 * Days whose values a new or superseding proxy changes.
 *
 * @param {object|null} previous
 * @param {object} next
 * @returns {{ from: string, to: string|null }|null} `to` null for an open end
 */
export function changedProxyDays(previous, next) {
  if (!previous) return { from: next.validFrom, to: next.validTo }
  // An open end sorts after every day.
  const ends = [previous.validTo, next.validTo].sort((a, b) =>
    (a ?? '9999').localeCompare(b ?? '9999'),
  )
  if (previous.dailyQuantity === next.dailyQuantity && previous.validFrom === next.validFrom) {
    return ends[0] === ends[1] ? null : { from: shiftDay(ends[0], 1), to: ends[1] }
  }
  const from = previous.validFrom < next.validFrom ? previous.validFrom : next.validFrom
  return { from, to: ends[1] }
}

/** @param {{ inForce: boolean, effectiveFrom: string }} set @returns {string} */
export function parameterSetState(set, today = toDay(new Date())) {
  if (set.inForce) return 'IN_FORCE'
  return set.effectiveFrom > today ? 'UPCOMING' : 'ENDED'
}

/** Has no values and only ends the set before it. */
export const isEndOfParameters = (set) => !Object.keys(set.values).length

/**
 * "loss.a = 0.75 kW, loss.b = 3e-7"
 *
 * @param {Record<string, number>} values
 * @param {Array<{ name: string, unit: string|null }>} definitions - from the catalog
 */
export function parameterValuesText(values, definitions) {
  return Object.entries(values)
    .map(([name, value]) => {
      const unit = unitText(definitions.find((p) => p.name === name)?.unit)
      return `${name} = ${[value, unit].filter((part) => part !== '').join(' ')}`
    })
    .join(', ')
}

/** @param {string} text @returns {number|null} null for anything but a plain decimal number */
export function parseParameterValue(text) {
  const value = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(text.trim()) ? Number(text) : NaN
  return Number.isFinite(value) ? value : null
}

/** Parameters a set of the object may have: a power domain has no facility parameters. */
export function parametersOf(definitions, objectId) {
  return definitions.filter((p) => !objectId || p.scope === 'POWER_DOMAIN')
}

/**
 * Parameters a set needs to be complete. A set of the facility has all or none of the power domain
 * parameters, and at least one value.
 *
 * @param {Array<{ name: string, scope: string }>} definitions
 * @param {number|null} objectId
 * @param {string[]} given - names with a value
 * @returns {Set<string>} names
 */
export function requiredParameters(definitions, objectId, given) {
  const ofDomain = definitions.filter((p) => p.scope === 'POWER_DOMAIN')
  const ofFacility = definitions.filter((p) => p.scope !== 'POWER_DOMAIN')
  const needsDomain =
    !!objectId || !ofFacility.length || ofDomain.some((p) => given.includes(p.name))
  const required = [...(objectId ? [] : ofFacility), ...(needsDomain ? ofDomain : [])]
  return new Set(required.map((p) => p.name))
}

/** Current sets of the same provider and object, the earliest first. */
function currentSetsOf(sets, { providerId, objectId }) {
  return sets
    .filter((s) => !s.supersededBy && s.providerId === providerId && s.objectId === objectId)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
}

/** The set that takes over from this one, or null. */
export function nextParameterSet(sets, set) {
  return currentSetsOf(sets, set).find((s) => s.effectiveFrom > set.effectiveFrom) ?? null
}

/**
 * Days whose parameters a new or superseding set changes.
 *
 * @param {object[]} sets - all sets before the change
 * @param {object|null} previous - the superseded one
 * @param {object} next
 * @returns {{ from: string, to: string|null }|null} `to` null for an open end
 */
export function changedParameterDays(sets, previous, next) {
  const before = currentSetsOf(sets, next)
  const after = currentSetsOf([...before.filter((s) => s.id !== previous?.id), next], next)
  const valuesOn = (list, day) => {
    const values = list.findLast((s) => s.effectiveFrom <= day)?.values ?? {}
    return JSON.stringify(Object.entries(values).sort(([a], [b]) => a.localeCompare(b)))
  }
  const days = [...new Set([...before, ...after].map((s) => s.effectiveFrom))].sort()
  const changed = days.filter((day) => valuesOn(before, day) !== valuesOn(after, day))
  if (!changed.length) return null
  const end = days.find((day) => day > changed.at(-1))
  return { from: changed[0], to: end ? shiftDay(end, -1) : null }
}

/** Days to name in a request that has no defaults. @param {{ from?: string, to?: string }} range */
export function explicitRange(range, now = new Date()) {
  const to = range.to ?? toDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  return { from: range.from ?? `${to.slice(0, 4)}-01-01`, to }
}
