import { describe, expect, it } from 'vitest'
import { compareWindows, frozenByText, snapshotFileName, snapshotYears } from '../kpiSnapshots'

const info = (id, reportingYear, version) => ({ id, reportingYear, version })
const value = (v, spread = 0) => ({
  value: v,
  undefined: null,
  lower: v - spread,
  upper: v + spread,
})

function kpiWindow(extra = {}) {
  return {
    dayFrom: '2025-01-01',
    dayTo: '2025-12-31',
    setId: 'EED-2026',
    setVersion: '2',
    kpis: { REF: value(0.49), PUE: value(1.4), NEW: value(1) },
    components: { WIN: { value: 5.1234, quality: 'MEASURED', completeness: 1 } },
    quantities: { E_DC: value(1000) },
    classApplicable: true,
    pueClass: { value: 'C' },
    ledgerEntryIds: [10, 3],
    ...extra,
  }
}

describe('snapshotYears', () => {
  it('names the state of each year, the latest year and version first', () => {
    const rows = snapshotYears({
      snapshots: [info(1, 2024, 1), info(2, 2024, 2), info(3, 2025, 1), info(4, 2019, 1)],
      years: [
        { year: 2022, status: 'BLOCKED', firstUnsettledDay: null },
        { year: 2023, status: 'NONE' },
        { year: 2024, status: 'FROZEN', stale: true },
        { year: 2025, status: 'FROZEN', stale: false },
        { year: 2026, status: 'BLOCKED', firstUnsettledDay: '2026-12-25' },
      ],
    })
    expect(rows.map((row) => [row.year, row.state, row.freezable])).toEqual([
      [2026, 'NOT_READY', false],
      [2025, 'FROZEN', true],
      [2024, 'OUTDATED', true],
      [2023, 'READY', true],
      [2022, 'NOT_IN_OPERATION', false],
      [2019, 'FROZEN', false],
    ])
    expect(rows[2].latest.id).toBe(2)
    expect(rows[2].versions.map((v) => v.id)).toEqual([2, 1])
    expect(snapshotYears(undefined)).toEqual([])
  })
})

describe('compareWindows', () => {
  const differing = (a, b) =>
    compareWindows(a, b)
      .filter((row) => row.differs)
      .map(({ field, snapshot, other, difference }) => [field, snapshot, other, difference])

  it('finds no difference in equal windows, whatever the order of ledger entries', () => {
    expect(differing(kpiWindow(), kpiWindow({ ledgerEntryIds: [3, 10] }))).toEqual([])
  })

  it('gives the difference of numbers, and both texts of anything else', () => {
    const other = kpiWindow({
      kpis: { REF: value(0.6123), PUE: value(1.3), NEW: value(1.0001) },
      pueClass: { value: 'B' },
      quantities: { E_DC: { value: null, undefined: 'MISSING_INPUT' } },
    })
    expect(differing(kpiWindow(), other)).toEqual([
      ['PUE', '1.400', '1.300', '−0.100'],
      ['REF', '0.490', '0.612', '+0.122'],
      ['PUE class', 'Class C', 'Class B', ''],
      ['E_DC', '1,000.000', 'Missing input', ''],
    ])
  })

  it('shows changed bounds of an equal value without a difference', () => {
    const other = kpiWindow({ kpis: { REF: value(0.49, 0.01), PUE: value(1.4), NEW: value(1) } })
    expect(differing(kpiWindow(), other)).toEqual([['REF', '0.490', '0.490 (0.480 – 0.500)', '']])
  })

  it('accepts a snapshot without emissions, as older servers froze it', () => {
    const other = kpiWindow({ carbon: { cue: value(0.13), gridFactors: [{ factor: 92.5 }] } })
    expect(differing(kpiWindow(), other)).toEqual([
      ['CUE (kgCO₂eq/kWh)', '', '0.130', ''],
      ['Grid emission factor (gCO₂eq/kWh)', '', '92.5', ''],
    ])
  })
})

it('names who froze a snapshot, and its file', () => {
  const users = [{ id: 1, name: 'admin' }]
  expect([0, 1, 5].map((id) => frozenByText(id, users))).toEqual([
    'automatically',
    'by admin',
    'by [5]',
  ])
  expect(snapshotFileName(7, info(4, 2025, 2))).toBe('kpi-snapshot-7-2025-v2.json')
})
