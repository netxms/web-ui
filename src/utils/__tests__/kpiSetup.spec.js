// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  addedDays,
  changedProxyDays,
  configurableSlots,
  declarationsAround,
  declarationValueText,
  defaultEffectiveDay,
  explicitRange,
  profileStateOptions,
  proxyState,
  proxyVersions,
  summingLevelOptions,
} from '../kpiSetup'
import catalog from '../../../mocks/v1/kpi/catalog.json'

const slot = (tag) => catalog.slots.find((s) => s.tag === tag)
const values = (options) => options.map((option) => option.value)

describe('metering profile options', () => {
  it('offers only levels the server accepts, a power domain always with its type', () => {
    expect(values(summingLevelOptions(slot('eed.edc')))).toEqual([
      'NONE',
      'Facility',
      'PowerDomain/GRID_ENTRY',
    ])
    const eit = summingLevelOptions(slot('eed.eit'))
    expect(values(eit)).not.toContain('PowerDomain')
    expect(eit).toHaveLength(1 + 1 + 6 + 1)
    expect(eit.at(-1)).toEqual({
      value: 'Rack',
      label: 'Rack',
      level: { class: 'Rack', domainType: null },
    })
  })

  it('does not offer "Not applicable" for energy every facility has', () => {
    expect(values(profileStateOptions(slot('eed.eit')))).not.toContain('NOT_APPLICABLE')
    expect(values(profileStateOptions(slot('eed.edc')))).not.toContain('NOT_APPLICABLE')
    expect(values(profileStateOptions(slot('eed.reuse')))).toContain('NOT_APPLICABLE')
  })

  it('leaves out slots without a profile', () => {
    expect(configurableSlots([{ tier: 'FIRST_CLASS' }, { tier: 'DEFERRED' }])).toHaveLength(1)
    expect(configurableSlots(undefined)).toEqual([])
  })
})

describe('declarations', () => {
  const records = [
    { effectiveFrom: '2027-01-01', value: 'c' },
    { effectiveFrom: '2025-01-01', value: 'a' },
    { effectiveFrom: '2026-01-01', value: 'b' },
  ]

  it('finds the value in force on a day and the one after it', () => {
    const around = declarationsAround(records, '2026-01-01')
    expect([around.current.value, around.next.value]).toEqual(['b', 'c'])
    expect(declarationsAround(records, '2024-12-31').current).toBeNull()
    expect(declarationsAround(records, '2028-01-01').next).toBeNull()
  })

  it('starts a first value with the year and a changed one today', () => {
    const now = new Date(2026, 11, 28)
    expect(defaultEffectiveDay(null, now)).toBe('2026-01-01')
    expect(defaultEffectiveDay(records[0], now)).toBe('2026-12-28')
  })

  it('shows codes as texts and declared text as it is', () => {
    expect(declarationValueText('YES_NO', 'YES')).toBe('Yes')
    expect(declarationValueText('TEXT', 'YES')).toBe('YES')
    expect(declarationValueText('EMISSION_FACTOR', '92.5')).toMatch(/^92[.,]5 g CO2eq\/kWh$/)
  })

  it('tells when an entry into operation adds days before the known ones', () => {
    expect(addedDays('2026-04', '2026-03-15')).toEqual({ from: '2026-03-15', to: '2026-03-31' })
    expect(addedDays('2026-01', '2025-12')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(addedDays('2026-04-01', '2026-04')).toBeNull()
    expect(addedDays('2026-04', '2026-05')).toBeNull()
    expect(addedDays('DESIGN:2027', '2026-05')).toBeNull()
    expect(addedDays(null, '2026-05')).toBeNull()
  })
})

describe('proxies', () => {
  const proxy = { dailyQuantity: 48, validFrom: '2026-02-01', validTo: null }

  it('tells which days a change affects', () => {
    const changed = (change, previous = proxy) =>
      changedProxyDays(previous, { ...previous, ...change })
    expect(changedProxyDays(null, proxy)).toEqual({ from: '2026-02-01', to: null })
    expect(changed({ validTo: '2026-06-30' })).toEqual({ from: '2026-07-01', to: null })
    const ended = { ...proxy, validTo: '2026-06-30' }
    expect(changed({ validTo: '2026-02-28' }, ended)).toEqual({
      from: '2026-03-01',
      to: '2026-06-30',
    })
    expect(changed({ validTo: null }, ended)).toEqual({ from: '2026-07-01', to: null })
    expect(changed({ validTo: '2026-06-30' }, ended)).toBeNull()
    expect(changed({ justification: 'Better wording' })).toBeNull()
    expect(changed({ dailyQuantity: 50 }, ended)).toEqual({ from: '2026-02-01', to: '2026-06-30' })
    expect(changed({ validFrom: '2026-01-15', validTo: '2026-03-31' }, ended)).toEqual({
      from: '2026-01-15',
      to: '2026-06-30',
    })
  })

  it('counts the last day as in force', () => {
    const state = (day) => proxyState({ ...proxy, validTo: '2026-06-30' }, day)
    expect(['2026-01-31', '2026-02-01', '2026-06-30', '2026-07-01'].map(state)).toEqual([
      'UPCOMING',
      'IN_FORCE',
      'IN_FORCE',
      'ENDED',
    ])
  })

  it('follows the versions of one proxy only', () => {
    const proxies = [
      { id: 1, supersededBy: 3 },
      { id: 2, supersededBy: null },
      { id: 3, supersededBy: 4 },
      { id: 4, supersededBy: null },
    ]
    expect(proxyVersions(proxies, proxies[3]).map((p) => p.id)).toEqual([4, 3, 1])
  })
})

describe('explicitRange', () => {
  it('names the days an open range stands for', () => {
    expect(explicitRange({}, new Date(2026, 11, 28))).toEqual({
      from: '2026-01-01',
      to: '2026-12-27',
    })
    expect(explicitRange({}, new Date(2027, 0, 1))).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    })
  })
})
