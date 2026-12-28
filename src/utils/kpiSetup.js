/** Metering profile and declarations of a facility, as the setup tables and dialogs show them. */
import { POWER_DOMAIN_TYPE_OPTIONS } from './dataCenterProperties'
import { formatLevel, kpiText, parseDay, toDay } from './kpiDisplay'

export const MAX_COMMENT_LENGTH = 255
export const MAX_DECLARATION_LENGTH = 255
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
  const last = parseDay(before)
  last.setDate(last.getDate() - 1)
  return { from: after, to: toDay(last) }
}

/** Days to name in a request that has no defaults. @param {{ from?: string, to?: string }} range */
export function explicitRange(range, now = new Date()) {
  const to = range.to ?? toDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  return { from: range.from ?? `${to.slice(0, 4)}-01-01`, to }
}
