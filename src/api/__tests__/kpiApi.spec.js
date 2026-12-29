import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../client', () => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), del: vi.fn() }))

import { del, get, post, put } from '../client'
import {
  addKpiLedgerEntry,
  addKpiProxy,
  computeMissingKpiDays,
  deleteKpiProfileRecord,
  endKpiProxy,
  getKpiDailyRecords,
  getKpiGapMap,
  getKpiStatus,
  getKpiWindow,
  rebuildKpiMetrics,
  setKpiProfileRecord,
  supersedeKpiLedgerEntry,
  supersedeKpiProxy,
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

  it('addresses the daily records and the computations', () => {
    const days = { from: '2026-01-01', to: '2026-01-31' }
    getKpiDailyRecords(7, days)
    computeMissingKpiDays(7, days)
    rebuildKpiMetrics(7)
    expect(get.mock.calls[0][0]).toBe('/v1/objects/7/kpi/records?from=2026-01-01&to=2026-01-31')
    expect(post.mock.calls).toEqual([
      ['/v1/objects/7/kpi/compute', days],
      ['/v1/objects/7/kpi/resync'],
    ])
  })

  it('names the superseded proxy in the path', () => {
    post.mockClear()
    const proxy = { slot: 'eed.reuse', dailyQuantity: 640 }
    addKpiProxy(7, proxy)
    supersedeKpiProxy(7, 5, proxy)
    endKpiProxy(7, 5, '2026-06-30')
    expect(post.mock.calls).toEqual([
      ['/v1/objects/7/kpi/proxies', proxy],
      ['/v1/objects/7/kpi/proxies/5/supersede', proxy],
      ['/v1/objects/7/kpi/proxies/5/end', { lastDay: '2026-06-30' }],
    ])
  })

  it('names the superseded ledger entry in the path', () => {
    post.mockClear()
    const entry = { kind: 'PPA', quantity: 1000 }
    addKpiLedgerEntry(7, entry)
    supersedeKpiLedgerEntry(7, 3, entry)
    expect(post.mock.calls).toEqual([
      ['/v1/objects/7/kpi/ledger', entry],
      ['/v1/objects/7/kpi/ledger/3/supersede', entry],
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
