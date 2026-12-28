import { pollSwitchesOf } from '@/utils/pollSwitches'

const sectionComponents = {
  general: () => import('@/components/properties/sections/GeneralSection.vue'),
  'access-rights': () => import('@/components/properties/sections/AccessControlSection.vue'),
  'auto-bind': () => import('@/components/properties/sections/AutoBindSection.vue'),
  'auto-apply-rules': () => import('@/components/properties/sections/AutoApplyRulesSection.vue'),
  'custom-attributes': () => import('@/components/properties/sections/CustomAttributesSection.vue'),
  'dashboards-maps': () => import('@/components/properties/sections/DashboardsMapsSection.vue'),
  'external-resources': () =>
    import('@/components/properties/sections/ExternalResourcesSection.vue'),
  location: () => import('@/components/properties/sections/LocationSection.vue'),
  'map-appearance': () => import('@/components/properties/sections/MapAppearanceSection.vue'),
  'responsible-users': () => import('@/components/properties/sections/ResponsibleUsersSection.vue'),
  'status-calculation': () =>
    import('@/components/properties/sections/StatusCalculationSection.vue'),
  'trusted-objects': () => import('@/components/properties/sections/TrustedObjectsSection.vue'),
  communication: () => import('@/components/properties/sections/CommunicationSection.vue'),
  polling: () => import('@/components/properties/sections/PollingSection.vue'),
  'interface-polling': () => import('@/components/properties/sections/InterfacePollingSection.vue'),
  'poll-switches': () => import('@/components/properties/sections/PollSwitchesSection.vue'),
  'object-auto-bind': () => import('@/components/properties/sections/ObjectAutoBindSection.vue'),
  'dci-auto-bind': () => import('@/components/properties/sections/DciAutoBindSection.vue'),
  'instance-discovery': () =>
    import('@/components/properties/sections/InstanceDiscoverySection.vue'),
  'expected-capabilities': () => import('@/components/properties/sections/PlaceholderSection.vue'),
  'port-stop-list': () => import('@/components/properties/sections/PlaceholderSection.vue'),
  'rack-chassis': () => import('@/components/properties/sections/RackChassisSection.vue'),
  facility: () => import('@/components/properties/sections/FacilitySection.vue'),
  'kpi-metering-profile': () =>
    import('@/components/properties/sections/KpiMeteringProfileSection.vue'),
  'kpi-declarations': () => import('@/components/properties/sections/KpiDeclarationsSection.vue'),
  'power-domain': () => import('@/components/properties/sections/PowerDomainSection.vue'),
  'cooling-zone': () => import('@/components/properties/sections/CoolingZoneSection.vue'),
  room: () => import('@/components/properties/sections/RoomSection.vue'),
  rack: () => import('@/components/properties/sections/RackSection.vue'),
  elements: () => import('@/components/properties/sections/DashboardElementsSection.vue'),
  'object-context': () =>
    import('@/components/properties/sections/DashboardObjectContextSection.vue'),
  'wireless-domain-zone': () =>
    import('@/components/properties/sections/WirelessDomainZoneSection.vue'),
}

const COMMON_SECTIONS = [
  {
    id: 'general',
    label: 'General',
    icon: 'pi pi-info-circle',
    group: 'Basic',
  },
  {
    id: 'access-rights',
    label: 'Access Rights',
    icon: 'pi pi-lock',
    group: 'Basic',
  },
  {
    id: 'custom-attributes',
    label: 'Custom Attributes',
    icon: 'pi pi-tags',
    group: 'Basic',
  },
  {
    id: 'location',
    label: 'Location',
    icon: 'pi pi-map-marker',
    group: 'Basic',
  },
  {
    id: 'map-appearance',
    label: 'Map Appearance',
    icon: 'pi pi-image',
    group: 'Display',
  },
  {
    id: 'dashboards-maps',
    label: 'Dashboards & Maps',
    icon: 'pi pi-th-large',
    group: 'Display',
  },
  {
    id: 'external-resources',
    label: 'External Resources',
    icon: 'pi pi-external-link',
    group: 'Display',
  },
  {
    id: 'responsible-users',
    label: 'Responsible Users',
    icon: 'pi pi-users',
    group: 'Advanced',
  },
  {
    id: 'status-calculation',
    label: 'Status Calculation',
    icon: 'pi pi-calculator',
    group: 'Advanced',
  },
  {
    id: 'trusted-objects',
    label: 'Trusted Objects',
    icon: 'pi pi-shield',
    group: 'Advanced',
  },
]

const AUTO_BIND_SECTION = {
  id: 'auto-bind',
  label: 'Automatic Bind Rules',
  icon: 'pi pi-bolt',
  group: 'Advanced',
}

const AUTO_APPLY_RULES_SECTION = {
  id: 'auto-apply-rules',
  label: 'Automatic Apply Rules',
  icon: 'pi pi-bolt',
  group: 'Advanced',
}

const BUSINESS_SERVICE_POLLING_SECTION = {
  id: 'poll-switches',
  label: 'Polling',
  icon: 'pi pi-sync',
  group: 'Advanced',
}

const OBJECT_AUTO_BIND_SECTION = {
  id: 'object-auto-bind',
  label: 'Object Auto Bind',
  icon: 'pi pi-bolt',
  group: 'Advanced',
}

const DCI_AUTO_BIND_SECTION = {
  id: 'dci-auto-bind',
  label: 'DCI Auto Bind',
  icon: 'pi pi-bolt',
  group: 'Advanced',
}

const INSTANCE_DISCOVERY_SECTION = {
  id: 'instance-discovery',
  label: 'Instance Discovery',
  icon: 'pi pi-search',
  group: 'Advanced',
}

const TEMPLATE_BASE_SECTIONS = [
  {
    id: 'general',
    label: 'General',
    icon: 'pi pi-info-circle',
    group: 'Basic',
  },
  {
    id: 'access-rights',
    label: 'Access Rights',
    icon: 'pi pi-lock',
    group: 'Basic',
  },
  {
    id: 'custom-attributes',
    label: 'Custom Attributes',
    icon: 'pi pi-tags',
    group: 'Basic',
  },
  {
    id: 'external-resources',
    label: 'External Resources',
    icon: 'pi pi-external-link',
    group: 'Display',
  },
  {
    id: 'responsible-users',
    label: 'Responsible Users',
    icon: 'pi pi-users',
    group: 'Advanced',
  },
  {
    id: 'trusted-objects',
    label: 'Trusted Objects',
    icon: 'pi pi-shield',
    group: 'Advanced',
  },
]

const ASSET_BASE_SECTIONS = [
  {
    id: 'general',
    label: 'General',
    icon: 'pi pi-info-circle',
    group: 'Basic',
  },
  {
    id: 'access-rights',
    label: 'Access Rights',
    icon: 'pi pi-lock',
    group: 'Basic',
  },
  {
    id: 'custom-attributes',
    label: 'Custom Attributes',
    icon: 'pi pi-tags',
    group: 'Basic',
  },
  {
    id: 'external-resources',
    label: 'External Resources',
    icon: 'pi pi-external-link',
    group: 'Display',
  },
  {
    id: 'map-appearance',
    label: 'Map Appearance',
    icon: 'pi pi-image',
    group: 'Display',
  },
  {
    id: 'responsible-users',
    label: 'Responsible Users',
    icon: 'pi pi-users',
    group: 'Advanced',
  },
  {
    id: 'trusted-objects',
    label: 'Trusted Objects',
    icon: 'pi pi-shield',
    group: 'Advanced',
  },
]

const BUSINESS_SERVICE_BASE_SECTIONS = [
  {
    id: 'general',
    label: 'General',
    icon: 'pi pi-info-circle',
    group: 'Basic',
  },
  {
    id: 'access-rights',
    label: 'Access Rights',
    icon: 'pi pi-lock',
    group: 'Basic',
  },
  {
    id: 'custom-attributes',
    label: 'Custom Attributes',
    icon: 'pi pi-tags',
    group: 'Basic',
  },
  {
    id: 'external-resources',
    label: 'External Resources',
    icon: 'pi pi-external-link',
    group: 'Display',
  },
  {
    id: 'map-appearance',
    label: 'Map Appearance',
    icon: 'pi pi-image',
    group: 'Display',
  },
  {
    id: 'responsible-users',
    label: 'Responsible Users',
    icon: 'pi pi-users',
    group: 'Advanced',
  },
  {
    id: 'status-calculation',
    label: 'Status Calculation',
    icon: 'pi pi-calculator',
    group: 'Advanced',
  },
  {
    id: 'trusted-objects',
    label: 'Trusted Objects',
    icon: 'pi pi-shield',
    group: 'Advanced',
  },
]

const CONTAINER_SECTIONS = [
  AUTO_BIND_SECTION,
  {
    id: 'port-stop-list',
    label: 'Port Stop List',
    icon: 'pi pi-ban',
    group: 'Advanced',
  },
]

// Legacy shows it on every data collection target but Cluster. A Node has all the protocol
// settings; the other classes have a web service proxy (and a few class fields).
const COMMUNICATION_SECTION = {
  id: 'communication',
  label: 'Communication',
  icon: 'pi pi-wifi',
  group: 'Network',
}

const NODE_SECTIONS = [
  COMMUNICATION_SECTION,
  {
    id: 'polling',
    label: 'Polling',
    icon: 'pi pi-sync',
    group: 'Network',
  },
  {
    id: 'expected-capabilities',
    label: 'Expected Capabilities',
    icon: 'pi pi-check-square',
    group: 'Network',
  },
]

// Legacy shows its Polling page on these too. The WebAPI takes only the status and configuration
// poll switches for them, those of the poll types the class accepts (a mobile device: none).
const POLL_SWITCHES_SECTION = {
  id: 'poll-switches',
  label: 'Polling',
  icon: 'pi pi-sync',
  group: 'Network',
  isVisible: ({ object }) => pollSwitchesOf(object).length > 0,
}

// Its own id: the Node section of the same name edits a different document.
const INTERFACE_POLLING_SECTION = {
  id: 'interface-polling',
  label: 'Polling',
  icon: 'pi pi-sync',
  group: 'Network',
}

// The server rejects physicalPlacement for any class but Node and Chassis (400).
const PLACEMENT_SECTION = {
  id: 'rack-chassis',
  label: 'Rack / Chassis',
  icon: 'pi pi-server',
  group: 'Network',
}

const CLUSTER_SECTIONS = [POLL_SWITCHES_SECTION, AUTO_BIND_SECTION]

const NETWORK_MAP_GROUP_SECTIONS = COMMON_SECTIONS.filter(
  (s) => s.id !== 'location' && s.id !== 'dashboards-maps',
)

const DASHBOARD_GROUP_SECTIONS = COMMON_SECTIONS.filter(
  (s) => s.id !== 'location' && s.id !== 'dashboards-maps' && s.id !== 'status-calculation',
)

const DASHBOARD_ELEMENTS_SECTION = {
  id: 'elements',
  label: 'Elements',
  icon: 'pi pi-th-large',
  group: 'Basic',
}

const OBJECT_CONTEXT_SECTION = {
  id: 'object-context',
  label: 'Object Context',
  icon: 'pi pi-sitemap',
  group: 'Advanced',
}

const DASHBOARD_SECTIONS = [
  { id: 'general', label: 'General', icon: 'pi pi-info-circle', group: 'Basic' },
  DASHBOARD_ELEMENTS_SECTION,
  { id: 'access-rights', label: 'Access Rights', icon: 'pi pi-lock', group: 'Basic' },
  { id: 'custom-attributes', label: 'Custom Attributes', icon: 'pi pi-tags', group: 'Basic' },
  {
    id: 'external-resources',
    label: 'External Resources',
    icon: 'pi pi-external-link',
    group: 'Display',
  },
  { id: 'map-appearance', label: 'Map Appearance', icon: 'pi pi-image', group: 'Display' },
  OBJECT_CONTEXT_SECTION,
  AUTO_BIND_SECTION,
  { id: 'responsible-users', label: 'Responsible Users', icon: 'pi pi-users', group: 'Advanced' },
  { id: 'trusted-objects', label: 'Trusted Objects', icon: 'pi pi-shield', group: 'Advanced' },
]

const dataCenterSection = (id, label, icon) => ({ id, label, icon, group: 'Data Center' })

const DATA_CENTER_EXTRA_SECTIONS = {
  Facility: [
    dataCenterSection('facility', 'Facility', 'pi pi-building'),
    dataCenterSection('kpi-metering-profile', 'Metering Profile', 'pi pi-gauge'),
    dataCenterSection('kpi-declarations', 'Declarations', 'pi pi-file-edit'),
    COMMUNICATION_SECTION,
    AUTO_BIND_SECTION,
  ],
  PowerDomain: [
    dataCenterSection('power-domain', 'Power Domain', 'pi pi-bolt'),
    COMMUNICATION_SECTION,
    AUTO_BIND_SECTION,
  ],
  CoolingZone: [
    dataCenterSection('cooling-zone', 'Cooling Zone', 'pi pi-cloud'),
    COMMUNICATION_SECTION,
    AUTO_BIND_SECTION,
  ],
  Room: [
    dataCenterSection('room', 'Room', 'pi pi-th-large'),
    COMMUNICATION_SECTION,
    AUTO_BIND_SECTION,
  ],
  Rack: [dataCenterSection('rack', 'Rack', 'pi pi-server'), COMMUNICATION_SECTION],
}

// Legacy shows it only with zoning on. A server older than zones on wireless domains sends no
// `zoneUIN` and ignores the key on PATCH.
const WIRELESS_DOMAIN_ZONE_SECTION = {
  id: 'wireless-domain-zone',
  label: 'Zone',
  icon: 'pi pi-map-marker',
  group: 'Network',
  isVisible: ({ object, zoningEnabled }) => zoningEnabled && object?.zoneUIN != null,
}

const CLASS_EXTRA_SECTIONS = {
  Node: [...NODE_SECTIONS, PLACEMENT_SECTION],
  Chassis: [COMMUNICATION_SECTION, PLACEMENT_SECTION],
  Interface: [INTERFACE_POLLING_SECTION],
  Container: CONTAINER_SECTIONS,
  Cluster: CLUSTER_SECTIONS,
  MobileDevice: [COMMUNICATION_SECTION],
  Sensor: [COMMUNICATION_SECTION, POLL_SWITCHES_SECTION],
  AccessPoint: [COMMUNICATION_SECTION, POLL_SWITCHES_SECTION],
  NetworkMap: [AUTO_BIND_SECTION],
  Collector: [COMMUNICATION_SECTION, AUTO_BIND_SECTION],
  Circuit: [COMMUNICATION_SECTION, AUTO_BIND_SECTION],
  WirelessDomain: [WIRELESS_DOMAIN_ZONE_SECTION],
  ...DATA_CENTER_EXTRA_SECTIONS,
}

const CLASS_SECTIONS_OVERRIDE = {
  NetworkMapGroup: NETWORK_MAP_GROUP_SECTIONS,
  DashboardGroup: DASHBOARD_GROUP_SECTIONS,
  NetworkMapRoot: NETWORK_MAP_GROUP_SECTIONS,
  DashboardRoot: DASHBOARD_GROUP_SECTIONS,
  Dashboard: DASHBOARD_SECTIONS,
  TemplateRoot: TEMPLATE_BASE_SECTIONS,
  TemplateGroup: TEMPLATE_BASE_SECTIONS,
  Template: [...TEMPLATE_BASE_SECTIONS, AUTO_APPLY_RULES_SECTION],
  Asset: ASSET_BASE_SECTIONS,
  AssetGroup: ASSET_BASE_SECTIONS,
  AssetRoot: ASSET_BASE_SECTIONS,
  BusinessServiceRoot: BUSINESS_SERVICE_BASE_SECTIONS,
  BusinessService: [
    ...BUSINESS_SERVICE_BASE_SECTIONS,
    BUSINESS_SERVICE_POLLING_SECTION,
    OBJECT_AUTO_BIND_SECTION,
    DCI_AUTO_BIND_SECTION,
  ],
  BusinessServiceProto: [
    ...BUSINESS_SERVICE_BASE_SECTIONS,
    OBJECT_AUTO_BIND_SECTION,
    DCI_AUTO_BIND_SECTION,
    INSTANCE_DISCOVERY_SECTION,
  ],
}

export const GROUP_ORDER = ['Basic', 'Data Center', 'Network', 'Display', 'Advanced']

/**
 * A section with `isVisible` is left out unless `context` is given and the check passes.
 *
 * @param {string} objectClass
 * @param {{ object: object, zoningEnabled: boolean }} [context]
 */
export function getSectionsForClass(objectClass, context = null) {
  const override = CLASS_SECTIONS_OVERRIDE[objectClass]
  const extra = CLASS_EXTRA_SECTIONS[objectClass] ?? []
  const allSections = (override ? [...override] : [...COMMON_SECTIONS, ...extra]).filter(
    (s) => !s.isVisible || (context != null && s.isVisible(context)),
  )

  const groupIndex = (s) => {
    const idx = GROUP_ORDER.indexOf(s.group)
    return idx === -1 ? GROUP_ORDER.length : idx
  }
  allSections.sort((a, b) => groupIndex(a) - groupIndex(b))

  return allSections.map((section) => ({
    ...section,
    component: sectionComponents[section.id],
  }))
}

/**
 * @param {Array} sections
 * @returns {Array<{ label: string, sections: Array }>}
 */
export function groupSections(sections) {
  const groups = []
  const seen = new Set()

  for (const section of sections) {
    if (!seen.has(section.group)) {
      seen.add(section.group)
      groups.push({
        label: section.group,
        sections: sections.filter((s) => s.group === section.group),
      })
    }
  }

  return groups
}
