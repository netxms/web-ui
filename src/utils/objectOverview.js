import { formatDateTime } from '@/utils/timeFormat'
import { firmwareInventoryFields } from '@/utils/nodeFirmware'

// GeoLocation types (legacy org.netxms.base.GeoLocation); 0 is unset.
const GEO_MANUAL = 1
const GEO_SOURCES = { 1: 'Manual', 2: 'GPS', 3: 'Network' }

const ADDRESS_PARTS = ['streetAddress', 'district', 'city', 'region', 'postcode', 'country']

/** Legacy PostalAddress.getAddressLine order. */
export function postalAddressLine(address) {
  if (!address) return ''
  return ADDRESS_PARTS.map((part) => address[part])
    .filter(Boolean)
    .join(', ')
}

function coordinatesText(geo) {
  return `${geo.latitude.toFixed(6)}, ${geo.longitude.toFixed(6)}`
}

/** Legacy counts the units down from the position unless the rack numbers top to bottom. */
function rackUnitsText(placement, topBottomNumbering) {
  const { position, height } = placement
  const first = topBottomNumbering ? position : position - height + 1
  const last = topBottomNumbering ? position + height - 1 : position
  return first === last ? `unit ${first}` : `units ${first}-${last}`
}

/**
 * Rows of the Overview's location section: legacy's Location card (coordinates, source,
 * accuracy, postal address, rack) plus the SNMP sysLocation that legacy shows under Inventory.
 *
 * @param {object} object - adapted object document
 * @param {{ rack?: object|null }} [options] - the rack document named by the placement
 * @returns {Array<{ key: string, label: string, value: string, monospace?: boolean,
 *   target?: object }>}
 */
export function locationFields(object, { rack = null } = {}) {
  if (!object) return []
  const rows = []
  const geo = object.geoLocation
  if (geo?.type) {
    rows.push({
      key: 'coordinates',
      label: 'Coordinates',
      value: coordinatesText(geo),
      monospace: true,
    })
    if (geo.type !== GEO_MANUAL) {
      rows.push({ key: 'source', label: 'Source', value: GEO_SOURCES[geo.type] ?? 'Other' })
      if (geo.accuracy > 0) {
        rows.push({ key: 'accuracy', label: 'Accuracy', value: `${geo.accuracy} m` })
      }
    }
  }
  const address = postalAddressLine(object.postalAddress)
  if (address) rows.push({ key: 'postalAddress', label: 'Postal Address', value: address })

  const placement = object.physicalPlacement
  if (rack?.class === 'Rack' && placement?.containerId === rack.id && placement.position > 0) {
    rows.push({
      key: 'rack',
      label: 'Rack',
      value: `${rack.name} (${rackUnitsText(placement, rack.topBottomNumbering)})`,
      target: rack,
    })
  }
  if (object.sysLocation) {
    rows.push({ key: 'sysLocation', label: 'SNMP Location', value: object.sysLocation })
  }
  return rows
}

/**
 * The Ping row's chips. Loss above 0 warns, total loss is an error. Jitter comes only with the
 * document's statistics, not with the internal metric reads of older servers.
 *
 * @param {{ average: number|null, packetLoss: number|null, jitter?: number }|null} statistics
 * @returns {Array<{ key: string, label: string, value: string, tone: 'warn'|'danger'|null }>}
 */
export function icmpChips(statistics) {
  if (!statistics) return []
  const chips = []
  if (Number.isFinite(statistics.average)) {
    chips.push({ key: 'average', label: 'Avg', value: `${statistics.average} ms`, tone: null })
  }
  if (Number.isFinite(statistics.packetLoss)) {
    const loss = statistics.packetLoss
    chips.push({
      key: 'packetLoss',
      label: 'Loss',
      value: `${loss}%`,
      tone: loss >= 100 ? 'danger' : loss > 0 ? 'warn' : null,
    })
  }
  if (Number.isFinite(statistics.jitter)) {
    chips.push({ key: 'jitter', label: 'Jitter', value: `${statistics.jitter} ms`, tone: null })
  }
  return chips
}

/**
 * Legacy Overview "Inventory" rows of a node, in legacy's order around the console's own (Sub
 * Type, Driver next to the node type). Empty values are left out.
 *
 * `wrap`: 'dots' for a name or OID that may only wrap after a dot, 'none' for an opaque id
 * kept on one line (ellipsis, full value in a tooltip).
 *
 * @param {object} node - adapted node document
 * @returns {Array<{ key: string, label: string, value: string, monospace?: boolean,
 *   wrap?: 'dots'|'none' }>}
 */
export function inventoryFields(node) {
  const d = node ?? {}
  return [
    { key: 'type', label: 'Node Type', value: d.type },
    { key: 'subType', label: 'Sub Type', value: d.subType },
    { key: 'hypervisorType', label: 'Hypervisor Type', value: d.hypervisorType },
    { key: 'hypervisorInfo', label: 'Hypervisor Information', value: d.hypervisorInfo },
    { key: 'vendor', label: 'Vendor', value: d.vendor },
    { key: 'productName', label: 'Product Name', value: d.productName },
    { key: 'productCode', label: 'Product Code', value: d.productCode },
    { key: 'productVersion', label: 'Product Version', value: d.productVersion },
    { key: 'serialNumber', label: 'Serial Number', value: d.serialNumber },
    { key: 'driverName', label: 'Driver', value: d.driverName },
    ...firmwareInventoryFields(d.firmware),
    {
      key: 'hardwareId',
      label: 'Hardware ID',
      value: d.hardwareId,
      monospace: true,
      wrap: 'none',
    },
    { key: 'agentVersion', label: 'Agent Version', value: d.agentVersion },
    { key: 'agentId', label: 'Agent ID', value: d.agentId, monospace: true, wrap: 'none' },
    { key: 'platformName', label: 'Platform', value: d.platformName },
    { key: 'sysName', label: 'System Name', value: d.sysName, wrap: 'dots' },
    { key: 'sysDescription', label: 'System Description', value: d.sysDescription },
    { key: 'sysContact', label: 'Contact', value: d.sysContact },
    {
      key: 'snmpObjectId',
      label: 'SNMP OID',
      value: d.snmpObjectId,
      monospace: true,
      wrap: 'dots',
    },
    { key: 'ospfRouterId', label: 'OSPF Router ID', value: d.ospfRouterId, monospace: true },
  ].filter((f) => f.value)
}

const BACKUP_JOB_STATUS = { successful: 'Successful', failed: 'Failed', unknown: 'Unknown' }

/**
 * Legacy Overview "Device Backup" rows. The job rows need a server from netxms df9076064b on.
 *
 * @param {object} node - adapted node document
 * @returns {Array<{ key: string, label: string, value: string, tone?: 'danger' }>}
 */
export function deviceBackupRows(node) {
  if (!node) return []
  const rows = [
    {
      key: 'registered',
      label: 'Registered',
      value: node.capabilities?.registeredForBackup ? 'Yes' : 'No',
    },
  ]
  const status = node.lastConfigBackupJobStatus
  if (status !== undefined) {
    rows.push({
      key: 'status',
      label: 'Last Job Status',
      value: BACKUP_JOB_STATUS[status] ?? BACKUP_JOB_STATUS.unknown,
      ...(status === 'failed' ? { tone: 'danger' } : {}),
    })
  }
  const time = formatDateTime(node.lastConfigBackupJobTime)
  if (time) rows.push({ key: 'time', label: 'Last Job Time', value: time })
  if (node.lastConfigBackupJobMessage) {
    rows.push({ key: 'message', label: 'Failure Reason', value: node.lastConfigBackupJobMessage })
  }
  return rows
}

/**
 * Legacy Overview "State" rows the health strip does not already carry.
 *
 * @param {object} object - adapted object document
 * @param {(id: number) => string|null} userName - user directory lookup
 * @returns {Array<{ key: string, label: string, value: string }>}
 */
export function stateRows(object, userName) {
  if (!object) return []
  const rows = []
  if (object.isInMaintenanceMode) {
    const id = object.maintenanceInitiator
    rows.push({
      key: 'maintenanceInitiator',
      label: 'Maintenance By',
      value: userName(id) ?? `[${id}]`,
    })
  } else if (object.isMaintenanceScheduled) {
    rows.push({ key: 'maintenance', label: 'Maintenance', value: 'Scheduled' })
  }
  const downSince = formatDateTime(object.downSince)
  if (downSince) rows.push({ key: 'downSince', label: 'Down Since', value: downSince })
  const bootTime = formatDateTime(object.bootTime)
  if (bootTime) rows.push({ key: 'bootTime', label: 'Boot Time', value: bootTime })
  const agentContact = object.capabilities?.isNativeAgent
    ? formatDateTime(object.lastAgentCommTime)
    : null
  if (agentContact) {
    rows.push({ key: 'lastAgentContact', label: 'Last Agent Contact', value: agentContact })
  }
  if (object.networkPathCheck?.description) {
    rows.push({
      key: 'networkPath',
      label: 'Network Path Problem',
      value: object.networkPathCheck.description,
    })
  }
  // EtherNet/IP texts; the server sends them only for an EtherNet/IP device.
  for (const [key, label] of [
    ['cipStateText', 'Device State'],
    ['cipStatusText', 'Device Status'],
    ['cipExtendedStatusText', 'Extended Device Status'],
  ]) {
    if (object[key]) rows.push({ key, label, value: object[key] })
  }
  return rows
}

/**
 * Legacy Overview "Time zone": the zone, and where it is inherited from.
 *
 * @param {object} object - adapted object document
 * @param {string|null} sourceName - name of the object it is inherited from, once known
 * @returns {string|null}
 */
export function timeZoneText(object, sourceName) {
  if (!object?.timeZone) return null
  if (!object.timeZoneSource) return object.timeZone
  return sourceName
    ? `${object.timeZone} (inherited from ${sourceName})`
    : `${object.timeZone} (inherited)`
}

const SERVICE_PORTS = [
  { key: 'agent', label: 'Agent', capabilities: ['isNativeAgent'], port: (o) => o.agentPort },
  { key: 'snmp', label: 'SNMP', capabilities: ['isSnmp'], port: (o) => o.snmpPort },
  { key: 'ssh', label: 'SSH', capabilities: ['isSsh'], port: (o) => o.ssh?.port },
  { key: 'netconf', label: 'NETCONF', capabilities: ['isNetconf'], port: (o) => o.netconf?.port },
  { key: 'vnc', label: 'VNC', capabilities: ['isVnc', 'isLocalVnc'], port: (o) => o.vnc?.port },
  {
    key: 'modbus',
    label: 'Modbus',
    capabilities: ['isModbusTcp'],
    port: (o) => o.modbus?.tcpPort,
  },
  {
    key: 'etherNetIp',
    label: 'EtherNet/IP',
    capabilities: ['isEthernetIp'],
    port: (o) => o.etherNetIp?.port,
  },
  { key: 'bacnet', label: 'BACnet', capabilities: ['isBACnet'], port: (o) => o.bacnet?.port },
]

/**
 * Ports of the services detected on a node. The document has a configured port for every
 * protocol, detected or not.
 *
 * @param {object} object - adapted object document
 * @returns {Array<{ key: string, label: string, port: number }>}
 */
export function servicePorts(object) {
  if (!object) return []
  return SERVICE_PORTS.filter(({ capabilities }) =>
    capabilities.some((key) => object.capabilities?.[key]),
  )
    .map(({ key, label, port }) => ({ key, label, port: port(object) }))
    .filter((entry) => entry.port)
}

// What a capability says about the node; keys not listed here fall into "Other".
const CAPABILITY_GROUPS = [
  {
    key: 'access',
    label: 'Access',
    members: [
      'isNativeAgent',
      'isSnmp',
      'isSsh',
      'isVnc',
      'isLocalVnc',
      'isNetconf',
      'isSmclp',
      'isEthernetIp',
      'isModbusTcp',
      'isProfinet',
      'isBACnet',
    ],
  },
  {
    key: 'role',
    label: 'Role',
    members: [
      'isRouter',
      'isBridge',
      'isWifiController',
      'isWifiAp',
      'isDhcpServer',
      'isPrinter',
      'isLocalMgmt',
    ],
  },
  {
    key: 'network',
    label: 'Network',
    members: ['isLldp', 'isCdp', 'isNdp', 'isOspf', 'isVrrp', 'isStp', 'hasVlans', 'is8021x'],
  },
  {
    key: 'deviceData',
    label: 'Device Data',
    members: [
      'hasEntityMib',
      'emulatedEntityMib',
      'hasIfxTable',
      'lldpV2Mib',
      'snmpGetBulk',
      'deviceView',
      'registeredForBackup',
    ],
  },
  {
    key: 'agent',
    label: 'Agent Features',
    members: [
      'hasUserAgent',
      'hasFileManager',
      'hasServiceManager',
      'hasWinPdh',
      'hasAgentIfxCounters',
      'isNewPolicyTypes',
    ],
  },
]

const GROUP_OF = new Map(
  CAPABILITY_GROUPS.flatMap((group) => group.members.map((key) => [key, group.key])),
)

const byLabel = (a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' })

/**
 * Capabilities by group, each sorted by name (legacy lists them alphabetically). Active ones come
 * first, so showing the inactive ones does not move them. Empty groups are left out.
 *
 * @param {Array<{ key: string, label: string, active: boolean }>} entries
 * @param {{ includeInactive?: boolean }} [options]
 * @returns {Array<{ key: string, label: string, items: Array<object> }>}
 */
export function capabilityGroups(entries, { includeInactive = false } = {}) {
  const groups = [...CAPABILITY_GROUPS, { key: 'other', label: 'Other' }].map((group) => {
    const members = entries.filter((entry) => (GROUP_OF.get(entry.key) ?? 'other') === group.key)
    const active = members.filter((entry) => entry.active).sort(byLabel)
    const inactive = includeInactive
      ? members.filter((entry) => !entry.active).sort(byLabel)
      : []
    return { key: group.key, label: group.label, items: [...active, ...inactive] }
  })
  return groups.filter((group) => group.items.length > 0)
}
