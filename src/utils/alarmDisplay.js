// `color` is for marks only (icons, dots, bars, borders); anything carrying text takes the
// `bgColor` + `textColor` pair, or `onFillColor` for text on a solid `color`. Severity icons come
// from StatusIcon.vue.
const paletteColors = (key) => ({
  color: `var(--netxms-status-${key})`,
  bgColor: `var(--netxms-status-${key}-bg)`,
  textColor: `var(--netxms-status-${key}-text)`,
  onFillColor: `var(--netxms-status-${key}-on-fill)`,
})
export const severityConfig = {
  critical: paletteColors('critical'),
  major: paletteColors('major'),
  minor: paletteColors('minor'),
  warning: paletteColors('warning'),
  normal: paletteColors('normal'),
}

// Neutral on purpose: a hue would read as a severity. The icon shapes are the legacy client's.
export const stateConfig = {
  outstanding: { label: 'Outstanding', icon: 'pi pi-lightbulb', color: 'var(--p-text-color)' },
  acknowledged: { label: 'Acknowledged', icon: 'pi pi-flag', color: 'var(--p-text-muted-color)' },
  resolved: {
    label: 'Resolved',
    icon: 'pi pi-check-circle',
    color: 'var(--netxms-status-normal)',
  },
  terminated: { label: 'Terminated', icon: 'pi pi-ban', color: 'var(--p-text-muted-color)' },
}

// The API may return severity/state as integers or strings.
export function normalizeSeverity(value) {
  if (typeof value === 'string') return value.toLowerCase()
  const map = { 0: 'normal', 1: 'warning', 2: 'minor', 3: 'major', 4: 'critical' }
  return map[value] ?? 'normal'
}

export function normalizeState(value) {
  if (typeof value === 'string') return value.toLowerCase()
  const map = { 0: 'outstanding', 1: 'acknowledged', 2: 'resolved', 3: 'terminated' }
  return map[value] ?? 'outstanding'
}

/**
 * @param {string} state - normalized (normalizeState)
 * @param {object} [options]
 * @param {boolean} [options.strictFlow] - `options.strictAlarmStatusFlow` of server-info. Only
 *   clients enforce it: the server terminates from any state.
 * @returns {{ acknowledge: boolean, resolve: boolean, terminate: boolean }}
 */
export function alarmActionAvailability(state, { strictFlow = false } = {}) {
  return {
    acknowledge: state === 'outstanding',
    resolve: state !== 'resolved' && state !== 'terminated',
    terminate: strictFlow ? state === 'resolved' : state !== 'terminated',
  }
}

/**
 * The part of a selection an action applies to.
 *
 * @param {'acknowledge'|'resolve'|'terminate'} action
 * @param {object[]} alarms
 * @param {{ strictFlow?: boolean }} [options]
 */
export function alarmsAllowing(action, alarms, options) {
  return alarms.filter(
    (alarm) => alarmActionAvailability(normalizeState(alarm.state), options)[action],
  )
}

/**
 * How many alarms below `ids` in the root cause tree go with them: the server applies an action to
 * every level of subordinates (netxms 615b2d6574). Selected alarms are not counted twice.
 *
 * @param {number[]} ids
 * @param {Array<{ id: number, parentId?: number }>} [alarms] - the list `parentId` links within
 * @returns {number}
 */
export function countSubordinateAlarms(ids, alarms) {
  const children = new Map()
  for (const alarm of alarms ?? []) {
    if (!alarm.parentId) continue
    if (!children.has(alarm.parentId)) children.set(alarm.parentId, [])
    children.get(alarm.parentId).push(alarm.id)
  }
  const selected = new Set(ids)
  const seen = new Set(ids)
  const queue = [...ids]
  let count = 0
  for (let i = 0; i < queue.length; i++) {
    for (const id of children.get(queue[i]) ?? []) {
      if (seen.has(id)) continue
      seen.add(id)
      queue.push(id)
      if (!selected.has(id)) count++
    }
  }
  return count
}

export function getSeverity(alarm) {
  return severityConfig[normalizeSeverity(alarm.severity)] || severityConfig.normal
}

// A sticky acknowledgment survives new occurrences of the alarm's event. Like the legacy
// client, only the icon differs.
const STICKY_ACKNOWLEDGED = {
  ...stateConfig.acknowledged,
  icon: 'pi pi-flag-fill',
  hint: 'Acknowledged (sticky)',
}

export function getState(alarm) {
  const state = stateConfig[normalizeState(alarm.state)] || stateConfig.outstanding
  return state === stateConfig.acknowledged && alarm.isSticky ? STICKY_ACKNOWLEDGED : state
}

/** The index is the wire severity code. */
export const SEVERITY_ORDER = ['normal', 'warning', 'minor', 'major', 'critical']

/** Not in `severityConfig`: `logColumnTypes` spreads that over its own `label`. */
export const severityLabels = {
  normal: 'Normal',
  warning: 'Warning',
  minor: 'Minor',
  major: 'Major',
  critical: 'Critical',
}

/**
 * @param {number|string|undefined} value
 * @returns {number} 0 (normal) to 4 (critical)
 */
export function severityRank(value) {
  const index = SEVERITY_ORDER.indexOf(normalizeSeverity(value))
  return index === -1 ? 0 : index
}
