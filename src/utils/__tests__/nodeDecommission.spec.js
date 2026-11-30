import { describe, it, expect } from 'vitest'
import {
  buildDecommissionRequest,
  isDecommissioned,
  isDecommissionFormValid,
} from '@/utils/nodeDecommission'

describe('isDecommissioned', () => {
  it('reads state.decommissioned from the node document', () => {
    expect(isDecommissioned({ state: { decommissioned: true } })).toBe(true)
    expect(isDecommissioned({ state: { decommissioned: false } })).toBe(false)
  })

  it('is false for a summary without state, and for no object', () => {
    expect(isDecommissioned({ id: 1, class: 'Node', status: 6 })).toBe(false)
    expect(isDecommissioned(null)).toBe(false)
    expect(isDecommissioned(undefined)).toBe(false)
  })
})

describe('buildDecommissionRequest', () => {
  it('leaves expirationTime out for the server default', () => {
    const date = new Date('2027-01-15T10:00:00Z')
    expect(buildDecommissionRequest({ mode: 'default', date, clearIpAddresses: false })).toEqual({
      clearIpAddresses: false,
    })
  })

  it('sends a picked date as ISO 8601', () => {
    const date = new Date('2027-01-15T10:00:00Z')
    expect(buildDecommissionRequest({ mode: 'date', date, clearIpAddresses: true })).toEqual({
      expirationTime: '2027-01-15T10:00:00.000Z',
      clearIpAddresses: true,
    })
  })

  it('always sends clearIpAddresses as a boolean', () => {
    expect(buildDecommissionRequest({ mode: 'default', date: null })).toEqual({
      clearIpAddresses: false,
    })
  })
})

describe('isDecommissionFormValid', () => {
  const now = Date.parse('2026-12-01T12:00:00Z')

  it('accepts the server default without a date', () => {
    expect(isDecommissionFormValid({ mode: 'default', date: null }, now)).toBe(true)
  })

  it('needs a future date in date mode', () => {
    expect(isDecommissionFormValid({ mode: 'date', date: null }, now)).toBe(false)
    expect(isDecommissionFormValid({ mode: 'date', date: new Date(now) }, now)).toBe(false)
    expect(isDecommissionFormValid({ mode: 'date', date: new Date(now - 1000) }, now)).toBe(false)
    expect(isDecommissionFormValid({ mode: 'date', date: new Date(now + 60_000) }, now)).toBe(true)
  })
})
