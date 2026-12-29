import { describe, it, expect } from 'vitest'
import {
  capabilityGroups,
  deviceBackupRows,
  icmpChips,
  inventoryFields,
  locationFields,
  postalAddressLine,
  servicePorts,
  stateRows,
  timeZoneText,
} from '../objectOverview'

const RACK = { id: 40, class: 'Rack', name: 'R-07', topBottomNumbering: false }

function rows(list) {
  return list.map((r) => [r.label, r.value])
}

describe('postalAddressLine', () => {
  it('joins the parts in legacy order and skips empty ones', () => {
    expect(
      postalAddressLine({
        country: 'Latvia',
        region: '',
        city: 'Riga',
        district: 'Centrs',
        streetAddress: 'Brivibas 1',
        postcode: 'LV-1010',
      }),
    ).toBe('Brivibas 1, Centrs, Riga, LV-1010, Latvia')
    expect(postalAddressLine(null)).toBe('')
  })
})

describe('locationFields', () => {
  it('is empty for an object without any location', () => {
    expect(locationFields({ geoLocation: null, postalAddress: {}, sysLocation: '' })).toEqual([])
    expect(locationFields(null)).toEqual([])
  })

  it('shows manual coordinates without source or accuracy', () => {
    const fields = locationFields({
      geoLocation: { type: 1, latitude: 56.95, longitude: 24.1, accuracy: 0 },
    })
    expect(rows(fields)).toEqual([['Coordinates', '56.950000, 24.100000']])
  })

  it('adds the source and the accuracy of a reported position', () => {
    const fields = locationFields({
      geoLocation: { type: 2, latitude: 1, longitude: 2, accuracy: 15 },
    })
    expect(rows(fields).slice(1)).toEqual([
      ['Source', 'GPS'],
      ['Accuracy', '15 m'],
    ])
    expect(rows(locationFields({ geoLocation: { type: 7, latitude: 0, longitude: 0 } }))[1]).toEqual(
      ['Source', 'Other'],
    )
  })

  it('names the rack and the units, counted as the rack numbers them', () => {
    const node = { physicalPlacement: { containerId: 40, position: 12, height: 2 } }
    expect(rows(locationFields(node, { rack: RACK }))).toEqual([['Rack', 'R-07 (units 11-12)']])
    expect(
      rows(locationFields(node, { rack: { ...RACK, topBottomNumbering: true } })),
    ).toEqual([['Rack', 'R-07 (units 12-13)']])
    const oneUnit = { physicalPlacement: { containerId: 40, position: 5, height: 1 } }
    expect(locationFields(oneUnit, { rack: RACK })[0].value).toBe('R-07 (unit 5)')
  })

  it('leaves out a rack that is not the placement container, or a chassis', () => {
    const node = { physicalPlacement: { containerId: 41, position: 3, height: 1 } }
    expect(locationFields(node, { rack: RACK })).toEqual([])
    expect(
      locationFields(
        { physicalPlacement: { containerId: 40, position: 3, height: 1 } },
        { rack: { ...RACK, class: 'Chassis' } },
      ),
    ).toEqual([])
  })

  it('puts the SNMP sysLocation last', () => {
    const fields = locationFields({
      postalAddress: { city: 'Riga' },
      sysLocation: 'DC-Alpha / Row 3',
    })
    expect(rows(fields)).toEqual([
      ['Postal Address', 'Riga'],
      ['SNMP Location', 'DC-Alpha / Row 3'],
    ])
  })
})

describe('servicePorts', () => {
  const NODE = {
    agentPort: 4700,
    snmpPort: 161,
    ssh: { port: 22 },
    netconf: { port: 830 },
    vnc: { port: 5900 },
    modbus: { tcpPort: 1502 },
    etherNetIp: { port: 44818 },
    bacnet: { port: 47808 },
  }
  const ports = (capabilities) =>
    rows(servicePorts({ ...NODE, capabilities }).map((p) => ({ label: p.label, value: p.port })))

  it('lists only the services detected on the node', () => {
    expect(ports({ isSsh: true, isModbusTcp: true, isSnmp: false })).toEqual([
      ['SSH', 22],
      ['Modbus', 1502],
    ])
    expect(
      ports({
        isNativeAgent: true,
        isSnmp: true,
        isNetconf: true,
        isEthernetIp: true,
        isBACnet: true,
      }),
    ).toEqual([
      ['Agent', 4700],
      ['SNMP', 161],
      ['NETCONF', 830],
      ['EtherNet/IP', 44818],
      ['BACnet', 47808],
    ])
  })

  it('lists VNC once, reached directly or through the agent', () => {
    expect(ports({ isLocalVnc: true })).toEqual([['VNC', 5900]])
    expect(ports({ isVnc: true, isLocalVnc: true })).toEqual([['VNC', 5900]])
  })

  it('is empty when no service is detected', () => {
    expect(ports({ isBridge: true })).toEqual([])
    expect(servicePorts({ ...NODE })).toEqual([])
    expect(servicePorts(null)).toEqual([])
  })
})

describe('icmpChips', () => {
  it('shows average and loss, toned by loss', () => {
    expect(icmpChips({ average: 12, packetLoss: 0 })).toEqual([
      { key: 'average', label: 'Avg', value: '12 ms', tone: null },
      { key: 'packetLoss', label: 'Loss', value: '0%', tone: null },
    ])
    expect(icmpChips({ average: 12, packetLoss: 5 })[1].tone).toBe('warn')
    expect(icmpChips({ average: 0, packetLoss: 100 })[1].tone).toBe('danger')
  })

  it('skips what is missing', () => {
    expect(icmpChips(null)).toEqual([])
    expect(icmpChips({ average: null, packetLoss: 3 }).map((c) => c.key)).toEqual(['packetLoss'])
  })
})

describe('stateRows', () => {
  const names = { 7: 'alice' }
  const userName = (id) => names[id] ?? null

  it('names who started maintenance, or falls back to the id', () => {
    expect(rows(stateRows({ isInMaintenanceMode: true, maintenanceInitiator: 7 }, userName))).toEqual(
      [['Maintenance By', 'alice']],
    )
    expect(stateRows({ isInMaintenanceMode: true, maintenanceInitiator: 9 }, userName)[0].value).toBe(
      '[9]',
    )
  })

  it('says when maintenance is only scheduled', () => {
    expect(rows(stateRows({ isMaintenanceScheduled: true }, userName))).toEqual([
      ['Maintenance', 'Scheduled'],
    ])
  })

  it('lists down-since and boot time when the node has them', () => {
    const labels = stateRows(
      { downSince: '2026-11-30T10:00:00Z', bootTime: '2026-11-01T08:00:00Z' },
      userName,
    ).map((r) => r.label)
    expect(labels).toEqual(['Down Since', 'Boot Time'])
    expect(stateRows({}, userName)).toEqual([])
  })
})

describe('timeZoneText', () => {
  it('shows an own zone as it is, an inherited one with its source', () => {
    expect(timeZoneText({ timeZone: 'Europe/Riga', timeZoneSource: 0 }, null)).toBe('Europe/Riga')
    expect(timeZoneText({ timeZone: 'Europe/Riga', timeZoneSource: 7 }, 'Office')).toBe(
      'Europe/Riga (inherited from Office)',
    )
    expect(timeZoneText({ timeZone: 'Europe/Riga', timeZoneSource: 7 }, null)).toBe(
      'Europe/Riga (inherited)',
    )
    expect(timeZoneText({ timeZone: null }, null)).toBeNull()
  })
})

describe('capabilityGroups', () => {
  const entry = (key, label, active) => ({ key, label, active })
  const entries = [
    entry('isSnmp', 'SNMP', true),
    entry('isBridge', 'Bridge', true),
    entry('isRouter', 'Router', true),
    entry('isNativeAgent', 'Agent', false),
    entry('isLldp', 'LLDP', true),
    entry('hasVlans', 'VLANs', true),
    entry('isCdp', 'CDP', false),
    entry('futureFlag', 'Future Flag', true),
  ]
  const shape = (groups) => groups.map((g) => [g.label, g.items.map((i) => i.label)])

  it('groups the active ones, sorted by name, and leaves empty groups out', () => {
    expect(shape(capabilityGroups(entries))).toEqual([
      ['Access', ['SNMP']],
      ['Role', ['Bridge', 'Router']],
      ['Network', ['LLDP', 'VLANs']],
      ['Other', ['Future Flag']],
    ])
  })

  it('adds the inactive ones after the active ones in each group', () => {
    expect(shape(capabilityGroups(entries, { includeInactive: true })).slice(0, 3)).toEqual([
      ['Access', ['SNMP', 'Agent']],
      ['Role', ['Bridge', 'Router']],
      ['Network', ['LLDP', 'VLANs', 'CDP']],
    ])
  })
})

describe('icmpChips jitter', () => {
  it('adds jitter when the document carries it', () => {
    const chips = icmpChips({ average: 4, packetLoss: 0, jitter: 2 })
    expect(chips.map((c) => [c.label, c.value])).toEqual([
      ['Avg', '4 ms'],
      ['Loss', '0%'],
      ['Jitter', '2 ms'],
    ])
  })
})

describe('inventoryFields', () => {
  it("lists the node's hardware and agent identity in legacy's order, leaving out empty ones", () => {
    const fields = inventoryFields({
      type: 'physical',
      hypervisorType: '',
      vendor: 'MikroTik',
      productName: 'CRS328',
      serialNumber: 'HE30A1',
      driverName: 'MIKROTIK',
      hardwareId: '0a1b2c',
      agentVersion: '6.0.1',
      agentId: '7f3e-01',
      ospfRouterId: '10.0.0.1',
    })
    expect(fields.map((f) => f.label)).toEqual([
      'Node Type',
      'Vendor',
      'Product Name',
      'Serial Number',
      'Driver',
      'Hardware ID',
      'Agent Version',
      'Agent ID',
      'OSPF Router ID',
    ])
    expect(fields.find((f) => f.key === 'agentId').monospace).toBe(true)
  })
})

describe('deviceBackupRows', () => {
  it('says whether the node is registered, and the last job when the server sends it', () => {
    const node = {
      capabilities: { registeredForBackup: true },
      lastConfigBackupJobStatus: 'failed',
      lastConfigBackupJobTime: '2026-12-03T10:00:00Z',
      lastConfigBackupJobMessage: 'Login failed',
    }
    const list = deviceBackupRows(node)
    expect(list.map((r) => r.label)).toEqual([
      'Registered',
      'Last Job Status',
      'Last Job Time',
      'Failure Reason',
    ])
    expect(list[0].value).toBe('Yes')
    expect(list[1]).toMatchObject({ value: 'Failed', tone: 'danger' })
    expect(list[3].value).toBe('Login failed')
  })

  it('shows only Registered for a server that does not send the job', () => {
    expect(rows(deviceBackupRows({ capabilities: {} }))).toEqual([['Registered', 'No']])
  })
})

describe('stateRows from the node document', () => {
  it('adds last agent contact, a network path problem and EtherNet/IP texts', () => {
    const labels = stateRows(
      {
        capabilities: { isNativeAgent: true },
        lastAgentCommTime: '2026-12-03T10:00:00Z',
        networkPathCheck: { reason: 'routerDown', description: 'Router gw-01 is down' },
        cipStateText: 'Operational',
        cipStatusText: 'Owned',
        cipExtendedStatusText: null,
      },
      () => null,
    ).map((r) => r.label)
    expect(labels).toEqual([
      'Last Agent Contact',
      'Network Path Problem',
      'Device State',
      'Device Status',
    ])
  })

  it('leaves out the agent contact of a node without the agent', () => {
    const list = stateRows({ lastAgentCommTime: '2026-12-03T10:00:00Z', capabilities: {} }, () => null)
    expect(list).toEqual([])
  })
})
