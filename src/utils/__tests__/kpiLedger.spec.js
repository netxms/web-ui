import { describe, expect, it } from 'vitest'
import { frozenYears, frozenYearsNote, ledgerYears, volumeRows } from '../kpiLedger'

const entry = (periodFrom, periodTo, supersededBy = null) => ({
  periodFrom,
  periodTo,
  supersededBy,
})

describe('kpiLedger', () => {
  it('offers every year a current entry covers, and those always offered', () => {
    const entries = [entry('2023-07-01', '2025-06-30'), entry('2019-01-01', '2019-12-31', 1)]
    expect(ledgerYears(entries, [2026, 2026])).toEqual([2026, 2025, 2024, 2023])
  })

  it('names the frozen years of the entry as it was and as it becomes', () => {
    const snapshots = [
      { year: 2023, status: 'FROZEN' },
      { year: 2024, status: 'FROZEN' },
      { year: 2025, status: 'BLOCKED' },
    ]
    const before = entry('2023-01-01', '2023-12-31')
    const after = entry('2024-01-01', '2025-12-31')
    expect(frozenYears(snapshots, [before, after])).toEqual([2023, 2024])
    expect(frozenYears(snapshots, [null, after])).toEqual([2024])
    expect(frozenYears(undefined, [before])).toEqual([])
    expect(frozenYearsNote([])).toBe('')
    expect(frozenYearsNote([2024])).toContain('snapshot of 2024 is frozen')
  })

  it('lists volumes that are not zero, a negative adjustment included', () => {
    const rows = volumeRows({ ERES_PPA: 1000, ERES_PPA_NC: 0, ERES_GOO: 0, ERES_OS_ADJ: -50 })
    expect(rows.map(({ id, volume, nc }) => [id, volume, nc])).toEqual([
      ['ERES_PPA', '1,000.0', '0.0'],
      ['ERES_OS_ADJ', '-50.0', ''],
    ])
  })
})
