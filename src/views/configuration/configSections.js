/**
 * Items are alphabetical by label within each group (enforced by configSections.spec.js).
 *
 * `requiredRight` is the system right needed to *read* a section, as a `usePermissions().can`
 * key; an array means any one suffices. Values match the `checkSystemAccessRights` call in the
 * server's WebAPI handler; a wrong key hides a section the user could have used. No
 * `requiredRight` means readable by everyone; the section then gates its own write controls.
 *
 * `requiredComponent` (a `SERVER_COMPONENTS` id the server must have registered) hides a
 * section outright and keeps it out of `RestrictedDisclosure`, since no grant would bring it
 * back. No section uses it today.
 */

export const menuGroups = [
  {
    label: 'System',
    items: [
      // Skills list accepts MANAGE_AI_SKILLS or USE_AI_ASSISTANT. Not component-gated: only chat
      // returns 503 without an AI provider, and this is where the assistant gets configured.
      {
        id: 'ai-assistant',
        label: 'AI Assistant',
        description: 'Operators, scheduled tasks, skills, memory and prompts of the AI assistant.',
        icon: 'pi pi-microchip',
        requiredRight: ['useAiAssistant', 'manageAiSkills'],
      },
      // Every handler checks SYSTEM_ACCESS_SERVER_CONFIG.
      {
        id: 'server-config',
        label: 'Server Configuration',
        description: 'Server configuration variables, grouped by area.',
        icon: 'pi pi-sliders-h',
        requiredRight: 'configureServer',
      },
      {
        id: 'ssh-keys',
        label: 'SSH Keys',
        description: 'Key pairs the server uses to sign in to devices over SSH.',
        icon: 'pi pi-key',
        requiredRight: 'sshKeyConfiguration',
      },
      {
        id: 'two-factor-auth',
        label: 'Two-Factor Auth',
        description: 'Methods users can enroll in for a second sign-in factor.',
        icon: 'pi pi-shield',
        requiredRight: 'manage2faMethods',
      },
      {
        id: 'users-groups',
        label: 'Users & Groups',
        description: 'Accounts, groups and their system rights.',
        icon: 'pi pi-users',
        requiredRight: 'manageUsers',
      },
      {
        id: 'web-service-definitions',
        label: 'Web Service Definitions',
        description: 'Requests the server sends to external web services to collect data.',
        icon: 'pi pi-globe',
        requiredRight: 'webServiceDefinitions',
      },
    ],
  },
  {
    label: 'Objects',
    items: [
      // SYSTEM_ACCESS_MANAGE_AM_SCHEMA, bit 49
      {
        id: 'asset-management-schema',
        label: 'Asset Management Schema',
        description: 'Attributes that describe hardware and other assets.',
        icon: 'pi pi-database',
        requiredRight: 'amAttributeManage',
      },
      {
        id: 'dci-summary-tables',
        label: 'DCI Summary Tables',
        description: 'Tables that show the same data collection items across many objects.',
        icon: 'pi pi-table',
        requiredRight: 'manageSummaryTbls',
      },
      {
        id: 'geographical-areas',
        label: 'Geographical Areas',
        description: "Areas a device's reported location is checked against.",
        icon: 'pi pi-map',
        requiredRight: 'manageGeoAreas',
      },
      {
        id: 'image-library',
        label: 'Image Library',
        description: 'Images for map backgrounds, object icons and dashboards.',
        icon: 'pi pi-images',
        requiredRight: 'manageImageLib',
      },
      {
        id: 'object-categories',
        label: 'Object Categories',
        description: 'Categories that give objects their own icons on maps.',
        icon: 'pi pi-th-large',
        requiredRight: 'objectCategories',
      },
      {
        id: 'object-queries',
        label: 'Object Queries',
        description: 'Saved queries that select objects with a script.',
        icon: 'pi pi-search',
        requiredRight: 'manageObjectQueries',
      },
      // The list is ACL-filtered per user; MANAGE_TOOLS only gates create/update/delete.
      {
        id: 'object-tools',
        label: 'Object Tools',
        description: 'Commands, URLs and reports users can run on an object.',
        icon: 'pi pi-wrench',
      },
    ],
  },
  {
    label: 'Automation',
    items: [
      // MANAGE_ACTIONS or EPP
      {
        id: 'actions',
        label: 'Actions',
        description: 'Commands, messages and scripts that event processing rules can run.',
        icon: 'pi pi-bolt',
        requiredRight: ['manageActions', 'manageEpp'],
      },
      // Gated on EPP, not on the event-database rights.
      {
        id: 'alarm-categories',
        label: 'Alarm Categories',
        description: 'Categories that group alarms and decide who may see them.',
        icon: 'pi pi-tag',
        requiredRight: 'manageEpp',
      },
      {
        id: 'chat-bots',
        label: 'Chat Bots',
        description: 'Bots that connect the server to chat platforms.',
        icon: 'pi pi-comments',
        requiredRight: 'configureServer',
      },
      {
        id: 'event-forwarders',
        label: 'Event Forwarders',
        description: 'Send events on to external systems through forwarder drivers.',
        icon: 'pi pi-share-alt',
        requiredRight: 'configureServer',
      },
      // Anyone granted read on a single chain through its access list may read the registry;
      // the static right only shortcuts the check for administrators.
      {
        id: 'epp',
        label: 'Event Processing',
        description: 'Rules that decide which events raise alarms, run actions and notify people.',
        icon: 'pi pi-sitemap',
        requiredRight: 'manageEpp',
        runtimeRight: 'eppChainAccess',
      },
      // VIEW_EVENT_DB, EDIT_EVENT_DB or EPP
      {
        id: 'event-templates',
        label: 'Event Templates',
        description: 'Every event the server knows, with its severity and message.',
        icon: 'pi pi-bell',
        requiredRight: ['viewEventDb', 'editEventDb', 'manageEpp'],
      },
      {
        id: 'log-parsers',
        label: 'Log Parsers',
        description: 'Rules that turn syslog, Windows event and OpenTelemetry records into events.',
        icon: 'pi pi-file-edit',
        requiredRight: 'configureServer',
      },
      // Listing needs the right; reading one table does not.
      {
        id: 'mapping-tables',
        label: 'Mapping Tables',
        description: 'Key-value tables that scripts and thresholds can look up.',
        icon: 'pi pi-arrow-right-arrow-left',
        requiredRight: 'manageMappingTbls',
      },
      {
        id: 'notification-channels',
        label: 'Notification Channels',
        description: 'Ways to send notifications: email, SMS, chat and more.',
        icon: 'pi pi-megaphone',
        requiredRight: 'configureServer',
      },
      {
        id: 'persistent-storage',
        label: 'Persistent Storage',
        description: 'Values that scripts keep between runs and server restarts.',
        icon: 'pi pi-database',
        requiredRight: 'persistentStorage',
      },
      // ALL, USER or OWN scheduled tasks
      {
        id: 'scheduled-tasks',
        label: 'Scheduled Tasks',
        description: 'Tasks the server runs at a set time or on a schedule.',
        icon: 'pi pi-clock',
        requiredRight: ['allScheduledTasks', 'userScheduledTasks', 'ownScheduledTasks'],
      },
      {
        id: 'script-library',
        label: 'Script Library',
        description: 'Shared scripts that other scripts, rules and thresholds can call.',
        icon: 'pi pi-code',
        requiredRight: 'manageScripts',
      },
    ],
  },
  {
    label: 'Network',
    items: [
      // List, bind and unbind all check MANAGE_AGENT_TUNNELS.
      {
        id: 'agent-tunnels',
        label: 'Agent Tunnels',
        description: 'Agents connected through a tunnel, bound to a node or waiting.',
        icon: 'pi pi-arrows-h',
        requiredRight: 'manageAgentTunnels',
      },
      // No WebAPI endpoint yet: both render ComingSoonSection.
      {
        id: 'network-credentials',
        label: 'Network Credentials',
        description: 'SNMP and SSH credentials, agent secrets and ports the server tries, by zone.',
        icon: 'pi pi-id-card',
        requiredRight: 'configureServer',
      },
      {
        id: 'network-discovery',
        label: 'Network Discovery',
        description: 'Where and how the server looks for new devices.',
        icon: 'pi pi-globe',
        requiredRight: 'configureServer',
      },
      {
        id: 'snmp-trap-mappings',
        label: 'SNMP Traps',
        description: 'How incoming SNMP traps become events.',
        icon: 'pi pi-inbox',
        requiredRight: 'configureTrap',
      },
    ],
  },
]

const allSections = menuGroups.flatMap((g) => g.items)

export function getSectionLabel(sectionId) {
  return allSections.find((s) => s.id === sectionId)?.label ?? sectionId
}

export function getSectionIcon(sectionId) {
  return allSections.find((s) => s.id === sectionId)?.icon ?? 'pi pi-box'
}

/**
 * A `runtimeRight` names a gate only the server can resolve (a per-object access list). It is
 * an alternative to the static right, consulted only after that fails. An unresolved gate
 * (absent or `null`) counts as permitted, so a late answer does not flash a permission error.
 *
 * @param {{ requiredRight?: string|string[], runtimeRight?: string }} item
 * @param {Record<string, boolean>} can - the `can` map from usePermissions()
 * @param {Record<string, boolean|null>} [runtime] - resolved runtime gates, by key
 * @returns {boolean}
 */
export function isSectionPermitted(item, can, runtime) {
  const required = item?.requiredRight
  if (required) {
    const keys = Array.isArray(required) ? required : [required]
    if (keys.some((key) => can?.[key])) return true
  }
  const gate = item?.runtimeRight
  if (gate) return runtime?.[gate] !== false
  return !required
}

/**
 * Unlike an unresolved permission gate, an unresolved component reads as unavailable: the list
 * is empty until `/v1/server-info` lands (see `useServerComponents`).
 *
 * @param {{ requiredComponent?: string }} item
 * @param {string[]} [components] - `server-info.components`
 * @returns {boolean}
 */
export function isSectionAvailable(item, components) {
  const required = item?.requiredComponent
  if (!required) return true
  return Array.isArray(components) && components.includes(required)
}

/**
 * Groups left empty are removed.
 *
 * @param {Record<string, boolean>} can
 * @param {Record<string, boolean|null>} [runtime]
 * @param {string[]} [components] - `server-info.components`
 */
export function visibleGroups(can, runtime, components) {
  return menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (i) => isSectionAvailable(i, components) && isSectionPermitted(i, can, runtime),
      ),
    }))
    .filter((group) => group.items.length > 0)
}

/**
 * Sections withheld by permission, for the "hidden by your permissions" disclosure. Sections
 * missing a server component are not listed, so this is not the complement of `visibleGroups`.
 *
 * @param {Record<string, boolean>} can
 * @param {Record<string, boolean|null>} [runtime]
 * @param {string[]} [components] - `server-info.components`
 */
export function hiddenSections(can, runtime, components) {
  return allSections.filter(
    (item) => isSectionAvailable(item, components) && !isSectionPermitted(item, can, runtime),
  )
}

/**
 * Tells "not available on this server" apart from "not permitted" on a direct navigation.
 *
 * @param {string} id
 * @returns {string|null}
 */
export function requiredComponentForSection(id) {
  return allSections.find((s) => s.id === id)?.requiredComponent ?? null
}

/**
 * For the router guard. Unknown ids return null so a bad URL reaches the view's own handling. A
 * section with a `runtimeRight` also returns null: the guard cannot wait on the server, so the
 * section renders its own restricted state.
 *
 * @param {string} id
 * @returns {string|string[]|null}
 */
export function requiredRightForSection(id) {
  const section = allSections.find((s) => s.id === id)
  if (!section || section.runtimeRight) return null
  return section.requiredRight ?? null
}
