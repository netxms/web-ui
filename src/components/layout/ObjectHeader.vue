<script setup>
import Button from 'primevue/button'
import Message from 'primevue/message'
import { ref, computed } from 'vue'
import ActionContextMenu from '@/components/actions/ActionContextMenu.vue'
import ObjectIcon from '@/components/objects/ObjectIcon.vue'
import { useNavTarget } from '@/composables/useNavTarget'
import { useTextTruncation } from '@/composables/useTextTruncation'
import { useWidthSteps } from '@/composables/useWidthSteps'
import { useObject } from '@/queries/useObjectQueries'
import { anchorEventAt } from '@/utils/menuAnchor'
import { withItemsFirst } from '@/utils/menuItems'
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

const headerRef = ref(null)
const nameRef = ref(null)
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

// By the header's own width: below 48rem the chips keep only their icon (status its dot), below
// 32rem the promoted buttons move to the top of the Actions menu.
const { isMedium, isNarrow } = useWidthSteps(headerRef)

const { isTruncated: nameTruncated, fullWidth: nameFullWidth } = useTextTruncation(
  nameRef,
  () => props.object?.name,
)
// The name keeps 8rem, or all of itself when shorter.
const nameStyle = computed(() =>
  nameFullWidth.value > 0 ? { minWidth: `min(8rem, ${nameFullWidth.value}px)` } : null,
)

const shownActions = computed(() => (isNarrow.value ? [] : props.actions))
const menuItems = computed(() =>
  isNarrow.value ? withItemsFirst(props.toolsMenuItems, props.actions) : props.toolsMenuItems,
)

// The chip's soft tint vanishes at dot size, so the dot takes the status color itself.
const statusStyle = computed(() => {
  const info = statusInfo.value
  if (!info) return null
  return { background: isMedium.value ? info.color : info.bgColor, color: info.textColor }
})

const decommissionedHint = computed(() => {
  const schedule = deletionScheduleText(props.object)
  return isMedium.value ? `Decommissioned. ${schedule}` : schedule
})

// Deleted or no longer readable while on screen: the views keep the last copy read, as a last
// look, and the header's actions go off.
const { data: document, error } = useObject(() => props.object?.id)
const gone = computed(() => objectGoneReason(document.value, error.value))
const goneLabel = computed(() => (gone.value === 'deleted' ? 'Deleted' : 'No access'))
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
    <div ref="headerRef" class="object-header" :class="{ 'object-header--medium': isMedium }">
      <div class="object-header-info">
        <ObjectIcon
          v-if="object.class"
          :object="object"
          :size="16"
          :inactive="object.status === 6"
          class="object-header-icon"
        />
        <span
          ref="nameRef"
          v-tooltip.bottom="nameTruncated ? object.name : null"
          class="object-header-name"
          :style="nameStyle"
        >
          {{ object.name }}
        </span>
        <!-- Folded, a label stays for screen readers and moves to the tooltip. -->
        <span
          v-if="gone"
          v-tooltip.bottom="isMedium ? goneLabel : null"
          class="object-header-chip object-header-gone"
        >
          <i :class="gone === 'deleted' ? 'pi pi-trash' : 'pi pi-lock'" />
          <span :class="{ 'sr-only': isMedium }">{{ goneLabel }}</span>
        </span>
        <span
          v-else-if="statusInfo"
          v-tooltip.bottom="isMedium ? statusLabel : null"
          class="object-header-chip object-header-status"
          :style="statusStyle"
        >
          <span :class="{ 'sr-only': isMedium }">{{ statusLabel }}</span>
        </span>
        <span
          v-if="isInMaintenance"
          v-tooltip.bottom="'Object is in maintenance mode'"
          class="object-header-chip object-header-maintenance"
        >
          <i class="pi pi-wrench" />
          <span :class="{ 'sr-only': isMedium }">Maintenance</span>
        </span>
        <span
          v-if="decommissioned"
          v-tooltip.bottom="decommissionedHint"
          class="object-header-chip object-header-decommissioned"
        >
          <i class="pi pi-calendar-times" />
          <span :class="{ 'sr-only': isMedium }">Decommissioned</span>
        </span>
      </div>

      <div class="object-header-actions">
        <Button
          v-for="action in shownActions"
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
          v-if="menuItems.length > 0"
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
        <ActionContextMenu ref="actionsMenu" :items="menuItems" />
      </div>
    </div>
    <Message v-if="gone" severity="warn" :closable="false" class="object-gone-banner">
      <div class="object-gone-content">
        <span>
          {{ GONE_TEXT[gone] }} What you see is the last copy the console read, and nothing here can
          be changed.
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

.object-header-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.125rem 0.5rem;
  border-radius: 0.25rem;
  flex-shrink: 0;
}

.object-header-maintenance {
  background: var(--p-orange-100);
  color: var(--p-orange-700);
}

.object-header-decommissioned,
.object-header-gone {
  background: color-mix(in srgb, var(--p-text-muted-color) 16%, transparent);
  color: var(--p-text-color);
}

.object-header--medium .object-header-chip {
  padding: 0.25rem 0.3125rem;
}

.object-header--medium .object-header-status {
  width: 0.75rem;
  height: 0.75rem;
  padding: 0;
  border-radius: 50%;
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
