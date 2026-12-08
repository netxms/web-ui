// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  ZONE_INHERITED,
  objectZone,
  zoneMoveOptions,
  wirelessDomainZoneOptions,
  wirelessDomainZonePatch,
  zoneLabel,
} from '../zoneDisplay'

const ZONES = new Map([
  [100, 'DMZ'],
  [0, 'Default'],
])

describe('zoneLabel', () => {
  it('names the zone before its UIN', () => {
    expect(zoneLabel(100, ZONES)).toBe('DMZ (100)')
    expect(zoneLabel(0, ZONES)).toBe('Default (0)')
  })

  it('falls back to the bare UIN for a zone the list lacks', () => {
    expect(zoneLabel(7, ZONES)).toBe('7')
    expect(zoneLabel(7, undefined)).toBe('7')
  })
})

describe('objectZone', () => {
  const DMZ = { id: 520, class: 'Zone', uin: 100, name: 'DMZ' }
  const DEFAULT = { id: 4, class: 'Zone', uin: 0, name: 'Default' }
  const BY_UIN = new Map([
    [100, DMZ],
    [0, DEFAULT],
  ])

  it("says a wireless domain inherits its controller's zone", () => {
    expect(objectZone({ class: 'WirelessDomain', zoneUIN: ZONE_INHERITED }, BY_UIN)).toEqual({
      text: 'Inherited from wireless controller',
    })
    expect(objectZone({ class: 'WirelessDomain', zoneUIN: 100 }, BY_UIN)).toEqual({
      uin: 100,
      zone: DMZ,
    })
  })

  it('names the zone an inheriting domain takes from its controllers', () => {
    const domain = { class: 'WirelessDomain', zoneUIN: ZONE_INHERITED }
    expect(objectZone({ ...domain, effectiveZoneUIN: 100 }, BY_UIN)).toEqual({
      uin: 100,
      zone: DMZ,
      after: ', inherited from wireless controller',
    })
    expect(objectZone({ ...domain, effectiveZoneUIN: ZONE_INHERITED }, BY_UIN)).toEqual({
      text: 'None: no wireless controller, or controllers in different zones',
    })
  })

  it('shows zone 0 like any other', () => {
    expect(objectZone({ class: 'Node', zoneUIN: 0 }, BY_UIN)).toEqual({ uin: 0, zone: DEFAULT })
  })

  it('keeps the UIN of a zone the list lacks', () => {
    expect(objectZone({ class: 'Node', zoneUIN: 7 }, BY_UIN)).toEqual({ uin: 7, zone: null })
    expect(objectZone({ class: 'Node', zoneUIN: 7 }, undefined)).toEqual({ uin: 7, zone: null })
  })

  it('is null without a zone on the document', () => {
    expect(objectZone({ class: 'WirelessDomain', zoneUIN: null }, BY_UIN)).toBeNull()
    expect(objectZone({ class: 'Container' }, BY_UIN)).toBeNull()
    expect(objectZone(null, BY_UIN)).toBeNull()
  })
})

describe('wirelessDomainZoneOptions', () => {
  it('offers inherit first, then the zones by UIN', () => {
    expect(wirelessDomainZoneOptions(ZONE_INHERITED, ZONES)).toEqual([
      { value: -1, label: 'Inherit from wireless controller' },
      { value: 0, label: 'Default (0)' },
      { value: 100, label: 'DMZ (100)' },
    ])
  })

  it('keeps a stored zone the list lacks, in its UIN order', () => {
    expect(wirelessDomainZoneOptions(50, ZONES).map((o) => o.label)).toEqual([
      'Inherit from wireless controller',
      'Default (0)',
      '50',
      'DMZ (100)',
    ])
  })

  it('offers inherit alone while the zone list is empty', () => {
    expect(wirelessDomainZoneOptions(ZONE_INHERITED, new Map())).toHaveLength(1)
  })
})

describe('wirelessDomainZonePatch', () => {
  const orig = { class: 'WirelessDomain', zoneUIN: -1 }

  it('sends a changed zone', () => {
    expect(wirelessDomainZonePatch({ ...orig, zoneUIN: 100 }, orig)).toEqual({ zoneUIN: 100 })
    expect(wirelessDomainZonePatch({ ...orig, zoneUIN: -1 }, { ...orig, zoneUIN: 0 })).toEqual({
      zoneUIN: -1,
    })
  })

  it('sends nothing when unchanged, absent, or for another class', () => {
    expect(wirelessDomainZonePatch({ ...orig }, orig)).toEqual({})
    expect(wirelessDomainZonePatch({ class: 'WirelessDomain', zoneUIN: null }, orig)).toEqual({})
    expect(wirelessDomainZonePatch({ class: 'Node', zoneUIN: 5 }, { zoneUIN: 0 })).toEqual({})
  })
})

describe('zoneMoveOptions', () => {
  it('offers every zone but the current one, by UIN', () => {
    expect(zoneMoveOptions(0, ZONES)).toEqual([{ value: 100, label: 'DMZ (100)' }])
    expect(zoneMoveOptions(null, ZONES).map((o) => o.value)).toEqual([0, 100])
  })
})
