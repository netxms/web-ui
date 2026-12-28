import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../client', () => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), del: vi.fn() }))

import { del, get, put } from '../client'
import {
  deleteKpiProfileRecord,
  getKpiGapMap,
  getKpiStatus,
  getKpiWindow,
  setKpiProfileRecord,
} from '../kpiApi'

describe('kpiApi', () => {
  beforeEach(() => get.mockClear())

  it('sends the days of the range', () => {
    getKpiWindow(7, { from: '2026-01-01', to: '2026-01-31' })
    expect(get).toHaveBeenCalledWith(
      '/v1/objects/7/kpi/window?from=2026-01-01&to=2026-01-31',
      undefined,
    )
  })

  it('leaves an open range to the server', () => {
    getKpiGapMap(7, {})
    getKpiStatus(7)
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/v1/objects/7/kpi/gap-map',
      '/v1/objects/7/kpi',
    ])
  })

  it('names the slot of a profile record in the path', () => {
    const record = { slot: 'eed.eit', state: 'ABSENT' }
    setKpiProfileRecord(7, record)
    deleteKpiProfileRecord(7, 'eed.eit')
    const path = '/v1/objects/7/kpi/metering-profile/eed.eit'
    expect(put).toHaveBeenCalledWith(path, record)
    expect(del).toHaveBeenCalledWith(path)
  })
})
