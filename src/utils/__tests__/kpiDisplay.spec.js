import { describe, expect, it } from 'vitest'
import {
  formatBounds,
  formatEmissionFactors,
  formatRatingClass,
  gapSummary,
  hasDayProblem,
  kpiText,
  objectText,
  parseDay,
  periodFromQuery,
  periodRange,
  periodToQuery,
  slotLabel,
} from '../kpiDisplay'

function slot(tag, state, extra = {}) {
  return {
    tag,
    profile: { state },
    effective: { state, expectedBindings: 0 },
    issues: [],
    primaryBindings: 0,
    bindings: [],
    rejected: [],
    proxies: [],
    ...extra,
  }
}

const point = (id, tag, satisfied, deductedSlot = null) => ({
  id,
  slot: tag,
  deductedSlot,
  ledger: null,
  satisfied,
})

function gapMap(extra) {
  return {
    engine: { clipDay: null },
    days: [],
    slots: [],
    definitionSet: { dataPoints: [] },
    missingDeclarations: [],
    ...extra,
  }
}

const problemTexts = (map) =>
  Object.fromEntries(gapSummary(map).slots.map((s) => [s.tag, s.problems.map((p) => p.text)]))

describe('texts', () => {
  it('shows a code it does not know as it is', () => {
    expect(kpiText('issue', 'BRAND_NEW')).toBe('BRAND_NEW')
    expect(slotLabel('eed.future')).toBe('eed.future')
  })

  it('labels a slot without the tag prefix and component code', () => {
    expect(slotLabel('eed.edc')).toBe('Total facility energy')
  })

  it('shows an unreadable object by its id', () => {
    expect(objectText(17, null)).toBe('[17]')
    expect(objectText(17, 'Rack 1')).toBe('Rack 1')
    expect(objectText(0, null)).toBe('')
  })
})

describe('figures', () => {
  it('leaves out bounds that round to the value', () => {
    expect(formatBounds({ value: 1.4, lower: 1.4001, upper: 1.3999 }, 3)).toBe('')
    expect(formatBounds({ value: 1.4, lower: 1.38, upper: 1.42 }, 2)).toBe('1.38 – 1.42')
    expect(formatBounds({ value: null, lower: null, upper: null })).toBe('')
  })

  it('names the range of a rating class only when there is one', () => {
    expect(formatRatingClass({ value: 'B', low: 'B', high: 'B' })).toBe('Class B')
    expect(formatRatingClass({ value: 'B', low: 'A', high: 'C' })).toBe('Class B (low A, high C)')
    expect(formatRatingClass(null)).toBe('')
  })

  it('gives emission factors their days when there are several', () => {
    const first = { dayFrom: '2026-01-01', dayTo: '2026-06-30', factor: 92.5 }
    const second = { dayFrom: '2026-07-01', dayTo: '2026-12-31', factor: 80 }
    expect(formatEmissionFactors([first])).toBe('92.5')
    expect(formatEmissionFactors([first, second])).toBe(
      '92.5 (2026-01-01 – 2026-06-30), 80 (2026-07-01 – 2026-12-31)',
    )
    expect(formatEmissionFactors([])).toBe('')
  })
})

describe('period', () => {
  const now = new Date(2026, 11, 27)

  it('leaves the current year to the server', () => {
    expect(periodRange({ preset: 'currentYear' }, now)).toEqual({})
  })

  it('resolves the presets', () => {
    expect(periodRange({ preset: 'previousYear' }, now)).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    })
    expect(periodRange({ preset: 'last12Months' }, now)).toEqual({
      from: '2025-12-27',
      to: '2026-12-26',
    })
    expect(periodRange({ preset: 'last12Months' }, new Date(2026, 0, 1))).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    })
  })

  it('accepts only real days', () => {
    expect(parseDay('2026-02-30')).toBeNull()
    expect(parseDay('yesterday')).toBeNull()
    expect(parseDay(['2026-02-01'])).toBeNull()
    expect(parseDay('2026-02-28')).toEqual(new Date(2026, 1, 28))
  })

  it('reads an unusable query as the current year', () => {
    const current = { preset: 'currentYear' }
    expect(periodFromQuery({})).toEqual(current)
    expect(periodFromQuery({ period: 'decade' })).toEqual(current)
    expect(periodFromQuery({ period: 'custom', from: '2026-05-01' })).toEqual(current)
    expect(periodFromQuery({ period: 'custom', from: '2026-05-02', to: '2026-05-01' })).toEqual(
      current,
    )
  })

  it('survives the round trip through the query', () => {
    const custom = { preset: 'custom', from: '2026-03-01', to: '2026-03-31' }
    expect(periodFromQuery(periodToQuery(custom))).toEqual(custom)
    expect(periodToQuery({ preset: 'currentYear' })).toEqual({})
  })
})

describe('hasDayProblem', () => {
  it('flags a day without a record or without a measured or proxied value', () => {
    expect(hasDayProblem({ day: '2026-01-01', state: null })).toBe(true)
    const day = (quality) => ({ day: '2026-01-01', state: 'SETTLED', components: { EIT: quality } })
    expect(hasDayProblem(day('MISSING'))).toBe(true)
    expect(hasDayProblem(day('ESTIMATED'))).toBe(true)
    expect(hasDayProblem(day('PROXY'))).toBe(false)
    expect(hasDayProblem(day('MEASURED'))).toBe(false)
  })

  it('expects nothing before the facility is in operation', () => {
    expect(hasDayProblem({ day: '2026-01-01', state: null }, '2026-02-01')).toBe(false)
  })
})

describe('gapSummary', () => {
  it('is empty for a complete facility', () => {
    const summary = gapSummary(
      gapMap({
        slots: [
          slot('eed.edc', 'METERED', { primaryBindings: 1 }),
          slot('eed.win', 'NOT_APPLICABLE'),
        ],
        definitionSet: { dataPoints: [point('E_DC', 'eed.edc', true)] },
        days: [{ day: '2026-01-01', state: 'SETTLED', components: { EIT: 'MEASURED' } }],
      }),
    )
    expect(summary).toEqual({
      slots: [],
      declarations: [],
      parameters: [],
      daysLacking: 0,
      daysWithoutRecord: 0,
      daysTotal: 1,
    })
  })

  it('says why a required quantity has no source', () => {
    const undeclared = { profile: null, effective: { state: 'ABSENT', expectedBindings: 0 } }
    const tags = ['eed.edc', 'eed.eit', 'eed.win', 'eed.reuse', 'eed.res_os']
    const texts = problemTexts(
      gapMap({
        slots: [
          slot('eed.edc', 'ABSENT', undeclared),
          slot('eed.eit', 'ABSENT', { ...undeclared, bindings: [{}, {}] }),
          slot('eed.win', 'ABSENT'),
          slot('eed.reuse', 'PROXIED'),
          slot('eed.res_os', 'METERED'),
        ],
        definitionSet: { dataPoints: tags.map((tag) => point(tag, tag, false)) },
      }),
    )
    expect(texts).toEqual({
      'eed.edc': ['Not declared in the metering profile.'],
      'eed.eit': [
        '2 meters are tagged, but the metering profile does not declare the quantity as metered.',
      ],
      'eed.win': ['Declared as absent.'],
      'eed.reuse': ['Declared as proxied, but no proxy is in force.'],
      'eed.res_os': ['Declared as metered, but no meter counts.'],
    })
  })

  it('blames the deducted slot when only that one has no source', () => {
    const texts = problemTexts(
      gapMap({
        slots: [
          slot('eed.edc', 'METERED', { primaryBindings: 1 }),
          slot('eed.reuse_upgrade', 'ABSENT'),
        ],
        definitionSet: { dataPoints: [point('E_DC', 'eed.edc', false, 'eed.reuse_upgrade')] },
      }),
    )
    expect(Object.keys(texts)).toEqual(['eed.reuse_upgrade'])
  })

  it('leaves out an absent quantity no data point needs, and data points of the ledger', () => {
    const map = gapMap({
      slots: [slot('power.feed', 'ABSENT', { profile: null })],
      definitionSet: {
        dataPoints: [{ id: 'E_RES_PPA', slot: null, ledger: 'PPA', satisfied: false }],
      },
    })
    expect(gapSummary(map).slots).toEqual([])
  })

  it('merges everything wrong with one slot and keeps the codes', () => {
    const { slots } = gapSummary(
      gapMap({
        slots: [
          slot('eed.win_fre', 'METERED', {
            effective: { state: 'METERED', expectedBindings: 3 },
            issues: ['PROFILE_CONTRADICTION'],
            primaryBindings: 1,
            bindings: [{ samples: { observed: 0 } }, { samples: null }],
            rejected: [{ reason: 'NO_UNIT' }, { reason: 'NO_UNIT' }],
          }),
        ],
      }),
    )
    expect(slots).toHaveLength(1)
    expect(slots[0].problems).toEqual([
      { text: kpiText('issue', 'PROFILE_CONTRADICTION'), code: 'PROFILE_CONTRADICTION' },
      { text: '3 meters expected, 1 found.' },
      { text: '2 meters rejected: The metric has no unit.', code: 'NO_UNIT' },
      { text: '1 meter has no samples in the period.' },
    ])
  })

  it('names provider inputs that nothing supplies, and only those the provider needs', () => {
    const context = (tag, extra) =>
      slot(tag, 'ABSENT', { profile: null, effective: null, context: true, ...extra })
    const map = gapMap({
      slots: [
        context('env.temp.outdoor', { requiredByProvider: true }),
        context('power.out', { requiredByProvider: true, primaryBindings: 1 }),
        context('power.feed', { requiredByProvider: false }),
      ],
      modelParameters: [
        { name: 'loss.a', missing: true, values: [] },
        { name: 'site.base', missing: false, values: [{ value: 1 }] },
      ],
    })
    expect(problemTexts(map)).toEqual({
      'env.temp.outdoor': ['The KPI provider needs this input, but no metric supplies it.'],
    })
    expect(gapSummary(map).parameters).toEqual(['loss.a'])
    expect(gapSummary(gapMap()).parameters).toEqual([])
  })

  it('counts lacking days from the entry into operation', () => {
    const summary = gapSummary(
      gapMap({
        engine: { clipDay: '2026-01-02' },
        days: [
          { day: '2026-01-01', state: null },
          { day: '2026-01-02', state: null },
          { day: '2026-01-03', state: 'SETTLED', components: { WIN: 'MISSING' } },
          { day: '2026-01-04', state: 'SETTLED', components: { WIN: 'ESTIMATED' } },
        ],
      }),
    )
    expect(summary).toMatchObject({ daysLacking: 2, daysTotal: 3 })
  })
})
