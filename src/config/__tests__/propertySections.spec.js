// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { getSectionsForClass } from '../propertySections'

function ids(objectClass) {
  return getSectionsForClass(objectClass).map((s) => s.id)
}

function placementSection(objectClass) {
  return getSectionsForClass(objectClass).find((s) => s.id === 'rack-chassis')
}

describe('rack-chassis section visibility', () => {
  it('is offered on a Node', () => {
    expect(ids('Node')).toContain('rack-chassis')
  })

  it('is offered on a Chassis, which can itself be racked', () => {
    expect(ids('Chassis')).toContain('rack-chassis')
  })

  it.each(['MobileDevice', 'Sensor', 'Cluster', 'AccessPoint', 'Container'])(
    'is not offered on %s, which the placement endpoint rejects with 400',
    (objectClass) => {
      expect(ids(objectClass)).not.toContain('rack-chassis')
    },
  )

  it('resolves the real section component, not the placeholder', () => {
    const section = placementSection('Node')
    expect(typeof section.component).toBe('function')
    expect(String(section.component)).toContain('RackChassisSection')
  })

  it('offers the same section object to Node and Chassis', () => {
    expect(placementSection('Chassis')).toEqual(placementSection('Node'))
  })
})

describe('communication section visibility', () => {
  it.each([
    'Node',
    'Chassis',
    'MobileDevice',
    'Sensor',
    'AccessPoint',
    'Collector',
    'Circuit',
    'Rack',
    'Facility',
    'PowerDomain',
    'CoolingZone',
    'Room',
  ])('is offered on %s, a data collection target', (objectClass) => {
    expect(ids(objectClass)).toContain('communication')
  })

  it.each(['Cluster', 'Template', 'Container', 'Interface', 'Dashboard'])(
    'is not offered on %s, as in legacy',
    (objectClass) => {
      expect(ids(objectClass)).not.toContain('communication')
    },
  )

  it('keeps auto-bind on a Cluster', () => {
    expect(ids('Cluster')).toContain('auto-bind')
  })
})

// Dev builds only; Vitest runs with import.meta.env.DEV set.
describe('data center sections', () => {
  it.each([
    ['Facility', 'facility'],
    ['PowerDomain', 'power-domain'],
    ['CoolingZone', 'cooling-zone'],
    ['Room', 'room'],
  ])('gives %s its class section and auto bind, as legacy', (objectClass, sectionId) => {
    expect(ids(objectClass)).toEqual(expect.arrayContaining([sectionId, 'auto-bind']))
  })

  it('gives a facility its metering profile and declarations, as legacy', () => {
    const list = ids('Facility')
    const at = list.indexOf('facility')
    expect(list.slice(at, at + 3)).toEqual(['facility', 'kpi-metering-profile', 'kpi-declarations'])
    expect(ids('PowerDomain')).not.toContain('kpi-declarations')
  })

  it('gives a rack its cabinet section', () => {
    expect(ids('Rack')).toContain('rack')
  })

  it('puts the class section right after the Basic group', () => {
    const sections = getSectionsForClass('Room')
    const firstOther = sections.findIndex((s) => s.group !== 'Basic')
    expect(sections[firstOther].id).toBe('room')
  })
})

describe('business service prototype sections', () => {
  it('keys the prototype pages by the class name the server sends', () => {
    expect(ids('BusinessServiceProto')).toEqual(
      expect.arrayContaining(['object-auto-bind', 'dci-auto-bind', 'instance-discovery']),
    )
  })

  it('offers Polling on business services only, as legacy does', () => {
    expect(ids('BusinessService')).toContain('poll-switches')
    expect(ids('BusinessServiceProto')).not.toContain('poll-switches')
  })
})

describe('Polling on data collection targets other than a node', () => {
  const sectionIds = (objectClass, flags) =>
    getSectionsForClass(objectClass, { object: { polling: { flags } } }).map((s) => s.id)

  it.each(['Sensor', 'Cluster'])(
    'gives a %s its poll switches, not the node Polling and Expected Capabilities pages',
    (objectClass) => {
      const list = sectionIds(objectClass, {
        disableStatusPoll: false,
        disableConfigurationPoll: false,
      })
      expect(list).toContain('poll-switches')
      expect(list).not.toContain('polling')
      expect(list).not.toContain('expected-capabilities')
    },
  )

  it('gives an access point its configuration poll switch', () => {
    expect(sectionIds('AccessPoint', { disableConfigurationPoll: false })).toContain(
      'poll-switches',
    )
  })

  it('gives a mobile device no Polling page: it takes no polls', () => {
    const list = sectionIds('MobileDevice', {})
    expect(list).not.toContain('poll-switches')
    expect(list).not.toContain('polling')
    expect(list).not.toContain('expected-capabilities')
  })

  it('leaves the switches out for a server that does not name them', () => {
    expect(sectionIds('Sensor', {})).not.toContain('poll-switches')
  })
})

describe('wireless domain zone section', () => {
  const zoneIds = (context) =>
    getSectionsForClass('WirelessDomain', context)
      .filter((s) => s.id === 'wireless-domain-zone')
      .map((s) => s.group)

  it('is offered with zoning on when the domain carries a zone, in the Network group', () => {
    expect(zoneIds({ object: { zoneUIN: -1 }, zoningEnabled: true })).toEqual(['Network'])
  })

  it('is left out with zoning off, on an older server, or without a context', () => {
    expect(zoneIds({ object: { zoneUIN: -1 }, zoningEnabled: false })).toEqual([])
    expect(zoneIds({ object: { zoneUIN: null }, zoningEnabled: true })).toEqual([])
    expect(zoneIds()).toEqual([])
  })

  it('resolves the real section component', () => {
    const section = getSectionsForClass('WirelessDomain', {
      object: { zoneUIN: 0 },
      zoningEnabled: true,
    }).find((s) => s.id === 'wireless-domain-zone')
    expect(String(section.component)).toContain('WirelessDomainZoneSection')
  })
})
