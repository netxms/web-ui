<script setup>
import Button from 'primevue/button'
import Message from 'primevue/message'
import { ref, computed } from 'vue'
import ActionContextMenu from '@/components/actions/ActionContextMenu.vue'
import ObjectIcon from '@/components/objects/ObjectIcon.vue'
import { useNavTarget } from '@/composables/useNavTarget'
import { useObject } from '@/queries/useObjectQueries'
import { anchorEventAt } from '@/utils/menuAnchor'
import { getStatusInfo } from '@/utils/objectUtils'
import { GONE_TEXT, objectGoneReason } from '@/utils/objectGone'
import { objectTarget } from '@/utils/routeTargets'
import { deletionScheduleText, isDecommissioned } from '@/utils/nodeDecommission'

const props = defineProps({
  object: {
    type: Object,
    default: null,
  },
  /** Resolved items flagged `primary`; an entry with `items` opens a dropdown. */
  actions: {
    type: Array,
    default: () => [],
  },
  toolsMenuItems: {
    type: Array,
    default: () => [],
  },
})

const actionsMenu = ref(null)
const promotedMenu = ref(null)
const promotedMenuItems = ref([])

const statusInfo = computed(() => {
  if (props.object?.status == null) return null
  return getStatusInfo(props.object.status)
})

const statusLabel = computed(() => {
  return props.object?.statusText ?? statusInfo.value?.label ?? ''
})

const isInMaintenance = computed(() => props.object?.isInMaintenanceMode ?? false)
const decommissioned = computed(() => isDecommissioned(props.object))

// Deleted or no longer readable while on screen: the views keep the last copy read, as a last
// look, and the header's actions go off.
const { data: document, error } = useObject(() => props.object?.id)
const gone = computed(() => objectGoneReason(document.value, error.value))
const { data: parent } = useObject(() => (gone.value ? document.value?.parents?.[0] : null))
const parentTarget = computed(() => (parent.value ? objectTarget(parent.value) : null))
const { linkBindings } = useNavTarget()

// PrimeVue ContextMenu positions from pointer coordinates, so anchor it to the button.
function showBelow(menuRef, event) {
  menuRef.value?.show(anchorEventAt(event.currentTarget, event))
}

function handleActionClick(action, event) {
  if (action.disabled) return
  if (action.items?.length) {
    promotedMenuItems.value = action.items
    showBelow(promotedMenu, event)
    return
  }
  action.command?.({ originalEvent: event, item: action })
}

function showActionsMenu(event) {
  showBelow(actionsMenu, event)
}
</script>

<template>
  <template v-if="object">
    <div class="object-header">
      <div class="object-header-info">
        <ObjectIcon
          v-if="object.class"
          :object="object"
          :size="16"
          :inactive="object.status === 6"
          class="object-header-icon"
        />
        <span class="object-header-name">{{ object.name }}</span>
        <span v-if="gone" class="object-header-gone">
          <i :class="gone === 'deleted' ? 'pi pi-trash' : 'pi pi-lock'" />
          {{ gone === 'deleted' ? 'Deleted' : 'No access' }}
        </span>
        <span
          v-else-if="statusInfo"
          class="object-header-status"
          :style="{ background: statusInfo.bgColor, color: statusInfo.textColor }"
        >
          {{ statusLabel }}
        </span>
        <span
          v-if="isInMaintenance"
          v-tooltip.bottom="'Object is in maintenance mode'"
          class="object-header-maintenance"
        >
          <i class="pi pi-wrench" />
          Maintenance
        </span>
        <span
          v-if="decommissioned"
          v-tooltip.bottom="deletionScheduleText(object)"
          class="object-header-decommissioned"
        >
          <i class="pi pi-calendar-times" />
          Decommissioned
        </span>
      </div>

      <div class="object-header-actions">
        <Button
          v-for="action in actions"
          :key="action.id"
          v-tooltip.bottom="action.label"
          :icon="action.icon"
          :disabled="!!gone || action.disabled"
          :aria-haspopup="action.items?.length ? 'true' : undefined"
          :aria-label="action.label"
          text
          severity="secondary"
          size="small"
          @click="handleActionClick(action, $event)"
        />
        <ActionContextMenu ref="promotedMenu" :items="promotedMenuItems" />

        <Button
          v-if="toolsMenuItems.length > 0"
          label="Actions"
          icon="pi pi-chevron-down"
          icon-pos="right"
          text
          severity="secondary"
          size="small"
          class="object-header-actions-button"
          aria-haspopup="true"
          :disabled="!!gone"
          @click="showActionsMenu"
        />
        <ActionContextMenu ref="actionsMenu" :items="toolsMenuItems" />
      </div>
    </div>
    <Message v-if="gone" severity="warn" :closable="false" class="object-gone-banner">
      <div class="object-gone-content">
        <span>
          {{ GONE_TEXT[gone] }} What you see is the last copy the console read, and nothing here
          can be changed.
        </span>
        <Button
          v-if="parentTarget"
          as="a"
          v-bind="linkBindings(parentTarget)"
          :label="`Go to ${parent.name}`"
          icon="pi pi-arrow-right"
          icon-pos="right"
          size="small"
          severity="secondary"
          outlined
        />
      </div>
    </Message>
  </template>
  <div v-else class="object-header object-header-empty">
    <span class="object-header-placeholder">Select an object to view details</span>
  </div>
</template>

<style scoped>
.object-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--p-surface-border);
  background: var(--p-surface-card);
  min-height: 2.75rem;
}

.object-header-empty {
  justify-content: center;
}

.object-header-placeholder {
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
}

.object-header-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.object-header-icon {
  color: var(--p-text-muted-color);
  flex-shrink: 0;
}

.object-header-name {
  font-weight: 600;
  font-size: 0.9375rem;
  color: var(--p-text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.object-header-status {
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.125rem 0.5rem;
  border-radius: 0.25rem;
  flex-shrink: 0;
}

.object-header-maintenance {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.125rem 0.5rem;
  border-radius: 0.25rem;
  flex-shrink: 0;
  background: var(--p-orange-100);
  color: var(--p-orange-700);
}

.object-header-decommissioned {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.125rem 0.5rem;
  border-radius: 0.25rem;
  flex-shrink: 0;
  background: color-mix(in srgb, var(--p-text-muted-color) 16%, transparent);
  color: var(--p-text-color);
}

.object-header-gone {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.125rem 0.5rem;
  border-radius: 0.25rem;
  flex-shrink: 0;
  background: color-mix(in srgb, var(--p-text-muted-color) 16%, transparent);
  color: var(--p-text-color);
}

.object-gone-banner {
  flex-shrink: 0;
  margin: 0.5rem 1rem 0;
}

.object-gone-content {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
}

.object-header-actions {
  display: flex;
  align-items: center;
  gap: 0.125rem;
  flex-shrink: 0;
}

.object-header-actions-button {
  margin-left: 0.25rem;
  font-size: 0.8125rem;
}

.object-header-actions-button :deep(.p-button-icon) {
  font-size: 0.6875rem;
}
</style>
