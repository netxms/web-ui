import { describe, it, expect } from 'vitest'
import {
  normalizeSeverity,
  normalizeState,
  getSeverity,
  getState,
  severityConfig,
  stateConfig,
  severityRank,
  SEVERITY_ORDER,
  alarmActionAvailability,
  alarmsAllowing,
  countSubordinateAlarms,
} from '../alarmDisplay'
import { getStatusInfo } from '../objectUtils'

describe('normalizeSeverity', () => {
  it('maps integer codes to severity keys', () => {
    expect(normalizeSeverity(0)).toBe('normal')
    expect(normalizeSeverity(1)).toBe('warning')
    expect(normalizeSeverity(2)).toBe('minor')
    expect(normalizeSeverity(3)).toBe('major')
    expect(normalizeSeverity(4)).toBe('critical')
  })

  it('lowercases string input', () => {
    expect(normalizeSeverity('CRITICAL')).toBe('critical')
  })

  it('falls back to normal for unknown values', () => {
    expect(normalizeSeverity(99)).toBe('normal')
    expect(normalizeSeverity(undefined)).toBe('normal')
  })
})

describe('normalizeState', () => {
  it('maps integer codes to state keys', () => {
    expect(normalizeState(0)).toBe('outstanding')
    expect(normalizeState(1)).toBe('acknowledged')
    expect(normalizeState(2)).toBe('resolved')
    expect(normalizeState(3)).toBe('terminated')
  })

  it('lowercases string input', () => {
    expect(normalizeState('Outstanding')).toBe('outstanding')
  })

  it('falls back to outstanding for unknown values', () => {
    expect(normalizeState(99)).toBe('outstanding')
  })
})

describe('severity colors', () => {
  it('uses the object status palette for each severity code', () => {
    const colors = (fn) =>
      Object.fromEntries(SEVERITY_ORDER.map((key, code) => [key, fn(key, code)]))
    expect(colors((key) => severityConfig[key].color)).toEqual(
      colors((key, code) => getStatusInfo(code).color),
    )
  })

  it('carries the soft background + text pair for anything with text on it', () => {
    const pair = (fn) => Object.fromEntries(SEVERITY_ORDER.map((key, code) => [key, fn(key, code)]))
    expect(pair((key) => [severityConfig[key].bgColor, severityConfig[key].textColor])).toEqual(
      pair((key, code) => [getStatusInfo(code).bgColor, getStatusInfo(code).textColor]),
    )
  })

  it('keeps alarm states off the severity hues except resolved (= normal)', () => {
    const severityColors = new Set(Object.values(severityConfig).map((c) => c.color))
    const onSeverityHue = Object.fromEntries(
      Object.entries(stateConfig).map(([state, cfg]) => [state, severityColors.has(cfg.color)]),
    )
    expect(onSeverityHue).toEqual({
      outstanding: false,
      acknowledged: false,
      resolved: true,
      terminated: false,
    })
  })
})

describe('getSeverity / getState', () => {
  it('returns the config entry for the alarm severity', () => {
    expect(getSeverity({ severity: 4 })).toBe(severityConfig.critical)
  })

  it('returns the config entry for the alarm state', () => {
    expect(getState({ state: 2 })).toBe(stateConfig.resolved)
    expect(getState({ state: 2 }).label).toBe('Resolved')
  })

  it('marks a sticky acknowledgment with its own icon, same label', () => {
    const sticky = getState({ state: 1, isSticky: true })
    expect(sticky.icon).toBe('pi pi-flag-fill')
    expect(sticky.label).toBe('Acknowledged')
    expect(sticky.hint).toBe('Acknowledged (sticky)')
    expect(getState({ state: 1, isSticky: false })).toBe(stateConfig.acknowledged)
  })

  it('ignores isSticky outside the acknowledged state', () => {
    expect(getState({ state: 0, isSticky: true })).toBe(stateConfig.outstanding)
  })
})

describe('severityRank', () => {
  it('ranks by NetXMS severity order, lowest first', () => {
    expect(SEVERITY_ORDER).toEqual(['normal', 'warning', 'minor', 'major', 'critical'])
    expect(severityRank(0)).toBe(0)
    expect(severityRank(4)).toBe(4)
    expect(severityRank('major')).toBe(3)
    expect(severityRank('CRITICAL')).toBe(4)
  })

  it('ranks unknown values as normal', () => {
    expect(severityRank(99)).toBe(0)
    expect(severityRank(undefined)).toBe(0)
  })
})

describe('alarmActionAvailability', () => {
  it.each([
    ['outstanding', { acknowledge: true, resolve: true, terminate: true }],
    ['acknowledged', { acknowledge: false, resolve: true, terminate: true }],
    ['resolved', { acknowledge: false, resolve: false, terminate: true }],
    ['terminated', { acknowledge: false, resolve: false, terminate: false }],
  ])('%s', (state, expected) => {
    expect(alarmActionAvailability(state)).toEqual(expected)
  })

  it.each([
    ['outstanding', false],
    ['acknowledged', false],
    ['resolved', true],
    ['terminated', false],
  ])('under strict flow, %s can be terminated: %s', (state, terminate) => {
    expect(alarmActionAvailability(state, { strictFlow: true }).terminate).toBe(terminate)
  })

  it('leaves acknowledge and resolve alone under strict flow', () => {
    expect(alarmActionAvailability('outstanding', { strictFlow: true })).toMatchObject({
      acknowledge: true,
      resolve: true,
    })
  })
})

describe('alarmsAllowing', () => {
  const alarms = [
    { id: 1, state: 0 },
    { id: 2, state: 1 },
    { id: 3, state: 2 },
  ]
  const ids = (list) => list.map((alarm) => alarm.id)

  it('keeps the alarms an action applies to', () => {
    expect(ids(alarmsAllowing('acknowledge', alarms))).toEqual([1])
    expect(ids(alarmsAllowing('resolve', alarms))).toEqual([1, 2])
    expect(ids(alarmsAllowing('terminate', alarms))).toEqual([1, 2, 3])
  })

  it('applies strict flow', () => {
    expect(ids(alarmsAllowing('terminate', alarms, { strictFlow: true }))).toEqual([3])
  })
})

describe('countSubordinateAlarms', () => {
  const tree = [
    { id: 1, parentId: 0 },
    { id: 2, parentId: 1 },
    { id: 3, parentId: 2 },
    { id: 4, parentId: 1 },
    { id: 5, parentId: 0 },
  ]

  it('counts every level below the selected alarms', () => {
    expect(countSubordinateAlarms([1], tree)).toBe(3)
    expect(countSubordinateAlarms([2], tree)).toBe(1)
    expect(countSubordinateAlarms([5], tree)).toBe(0)
  })

  it('does not count a selected alarm that is also a subordinate', () => {
    expect(countSubordinateAlarms([1, 3], tree)).toBe(2)
  })

  it('counts nothing without a list, or from a server that sends no parentId', () => {
    expect(countSubordinateAlarms([1], undefined)).toBe(0)
    expect(countSubordinateAlarms([1], [{ id: 1 }, { id: 2 }])).toBe(0)
  })
})
