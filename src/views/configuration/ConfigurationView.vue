<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import ConfigurationCatalog from '@/components/configuration/ConfigurationCatalog.vue'
import ConfigurationSidebar from '@/components/configuration/ConfigurationSidebar.vue'
import RestrictedState from '@/components/common/RestrictedState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useServerComponents } from '@/composables/useServerComponents'
import { labelForComponent } from '@/config/serverComponents'
import { useEppChains } from '@/queries/useEppQueries'
import {
  visibleGroups,
  hiddenSections,
  isSectionPermitted,
  isSectionAvailable,
  requiredRightForSection,
  requiredComponentForSection,
  getSectionLabel,
} from './configSections'

/**
 *   /configuration              overview of every section the account may read, no sidebar
 *   /configuration/:sectionId   the section, with the section list in the sidebar
 */
const route = useRoute()
const { can } = usePermissions()
const { components } = useServerComponents()

const activeSection = computed(() => route.params.sectionId || null)

// Event Processing is also readable through a per-chain access list, which only the server can
// resolve; only accounts lacking the right ask.
const { data: eppChainsData, isFetching: isFetchingEppChains } = useEppChains({
  enabled: computed(() => !can.value.manageEpp),
})

const runtimeGates = computed(() => {
  if (can.value.manageEpp) return { eppChainAccess: true }
  // `null` while outstanding: the section stays listed until the server refuses it.
  if (eppChainsData.value === undefined)
    return { eppChainAccess: isFetchingEppChains.value ? null : false }
  return { eppChainAccess: eppChainsData.value.length > 0 }
})

const hidden = computed(() => hiddenSections(can.value, runtimeGates.value, components.value))

// A missing component means absent, not forbidden. The synchronous router guard cannot see
// `components`, so the view answers for it.
const missingComponent = computed(() => {
  const required = requiredComponentForSection(activeSection.value)
  return isSectionAvailable({ requiredComponent: required }, components.value) ? null : required
})

// Runtime gates are left out: such a section renders its own restricted state from the server.
const activeSectionPermitted = computed(() =>
  isSectionPermitted({ requiredRight: requiredRightForSection(activeSection.value) }, can.value),
)

/** First right of the active section's requirement, for the locked state's copy. */
const activeSectionRight = computed(() => {
  const required = requiredRightForSection(activeSection.value)
  return (Array.isArray(required) ? required[0] : required) ?? ''
})

// Permission filtering first, so a text filter can never surface a forbidden section.
const permittedGroups = computed(() =>
  visibleGroups(can.value, runtimeGates.value, components.value),
)

const sectionComponents = {
  'object-tools': defineAsyncComponent(() => import('./sections/ObjectToolsSection.vue')),
  'server-config': defineAsyncComponent(() => import('./sections/ServerConfigSection.vue')),
  'users-groups': defineAsyncComponent(() => import('./sections/UsersGroupsSection.vue')),
  'two-factor-auth': defineAsyncComponent(() => import('./sections/TwoFactorAuthSection.vue')),
  'dci-summary-tables': defineAsyncComponent(
    () => import('./sections/DciSummaryTablesSection.vue'),
  ),
  epp: defineAsyncComponent(() => import('./sections/EppSection.vue')),
  actions: defineAsyncComponent(() => import('./sections/ActionsSection.vue')),
  'event-templates': defineAsyncComponent(() => import('./sections/EventTemplatesSection.vue')),
  'notification-channels': defineAsyncComponent(
    () => import('./sections/NotificationChannelsSection.vue'),
  ),
  'chat-bots': defineAsyncComponent(() => import('./sections/ChatBotsSection.vue')),
  'event-forwarders': defineAsyncComponent(() => import('./sections/EventForwardersSection.vue')),
  'image-library': defineAsyncComponent(() => import('./sections/ImageLibrarySection.vue')),
  'geographical-areas': defineAsyncComponent(
    () => import('./sections/GeographicalAreasSection.vue'),
  ),
  'script-library': defineAsyncComponent(() => import('./sections/ScriptLibrarySection.vue')),
  'persistent-storage': defineAsyncComponent(
    () => import('./sections/PersistentStorageSection.vue'),
  ),
  'mapping-tables': defineAsyncComponent(() => import('./sections/MappingTablesSection.vue')),
  'snmp-trap-mappings': defineAsyncComponent(
    () => import('./sections/SnmpTrapMappingsSection.vue'),
  ),
  'agent-tunnels': defineAsyncComponent(() => import('./sections/AgentTunnelsSection.vue')),
  'log-parsers': defineAsyncComponent(() => import('./sections/LogParsersSection.vue')),
  'scheduled-tasks': defineAsyncComponent(() => import('./sections/ScheduledTasksSection.vue')),
  'ssh-keys': defineAsyncComponent(() => import('./sections/SshKeysSection.vue')),
  'web-service-definitions': defineAsyncComponent(
    () => import('./sections/WebServiceDefinitionsSection.vue'),
  ),
  'object-categories': defineAsyncComponent(() => import('./sections/ObjectCategoriesSection.vue')),
  'alarm-categories': defineAsyncComponent(() => import('./sections/AlarmCategoriesSection.vue')),
  'ai-assistant': defineAsyncComponent(() => import('./sections/AiAssistantSection.vue')),
  'asset-management-schema': defineAsyncComponent(
    () => import('./sections/AssetManagementSchemaSection.vue'),
  ),
}

const fallbackComponent = defineAsyncComponent(() => import('./sections/ComingSoonSection.vue'))

const catalogGroups = computed(() =>
  permittedGroups.value.map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item, planned: !sectionComponents[item.id] })),
  })),
)

const activeSectionComponent = computed(
  () => sectionComponents[activeSection.value] || fallbackComponent,
)
</script>

<template>
  <Teleport v-if="activeSection" defer to="#sidebar-content">
    <ConfigurationSidebar
      :groups="permittedGroups"
      :hidden="hidden"
      :active-section="activeSection"
    />
  </Teleport>

  <ConfigurationCatalog v-if="!activeSection" :groups="catalogGroups" :hidden="hidden" />

  <div v-else class="configuration-view">
    <!-- Availability first: no grant of rights fixes a missing component. -->
    <EmptyState
      v-if="missingComponent"
      icon="pi pi-server"
      :title="`${getSectionLabel(activeSection)} is not available on this server`"
      :message="`This server is not running the ${labelForComponent(missingComponent)} component.`"
    />
    <!-- The in-place case: a redirect landing here, or rights revoked while open. -->
    <RestrictedState
      v-else-if="!activeSectionPermitted"
      :right="activeSectionRight"
      :title="`${getSectionLabel(activeSection)} unavailable`"
    />
    <component :is="activeSectionComponent" v-else />
  </div>
</template>

<style scoped>
.configuration-view {
  display: flex;
  flex-direction: column;
  height: calc(100% + 1rem);
  margin: -1rem;
}
</style>
