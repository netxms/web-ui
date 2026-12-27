import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../client', () => ({ get: vi.fn() }))

import { get } from '../client'
import { getKpiGapMap, getKpiStatus, getKpiWindow } from '../kpiApi'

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
})
