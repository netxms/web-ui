<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import RestrictedDisclosure from '@/components/common/RestrictedDisclosure.vue'
import SidebarFilter from '@/components/layout/SidebarFilter.vue'
import SidebarHeader from '@/components/layout/SidebarHeader.vue'
import { useNavTarget } from '@/composables/useNavTarget'
import { useWorkingState } from '@/composables/useWorkingState'
import { isPlainLeftClick, resolveHref } from '@/utils/navigation'
import { configTarget } from '@/utils/routeTargets'
import '@/assets/styles/sidebar-menu.css'

/** Keep structurally identical to the Logs sidebar (shared `sidebar-menu.css`). */
const props = defineProps({
  /** Permitted sections, `{ label, items }` per group. */
  groups: { type: Array, default: () => [] },
  /** Sections withheld by permission, for the disclosure. */
  hidden: { type: Array, default: () => [] },
  activeSection: { type: String, default: null },
})

const router = useRouter()
const { navBindings } = useNavTarget()
const filter = ref({ text: '', tokens: [] })

useWorkingState('tree', { view: { filter } })

const overviewHref = resolveHref(configTarget())

function openOverview(event) {
  if (!isPlainLeftClick(event)) return
  event.preventDefault()
  router.push(configTarget())
}

// `navBindings` handles only modified and middle clicks.
function openSection(id) {
  router.push(configTarget(id))
}

const filteredGroups = computed(() => {
  const search = filter.value.text.trim().toLowerCase()
  if (!search) return props.groups
  return props.groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.label.toLowerCase().includes(search)),
    }))
    .filter((group) => group.items.length > 0)
})
</script>

<template>
  <div class="sidebar-menu">
    <SidebarHeader title="Configuration">
      <template #actions>
        <Button
          v-tooltip.bottom="'All sections'"
          as="a"
          :href="overviewHref"
          icon="pi pi-th-large"
          text
          severity="secondary"
          size="small"
          aria-label="All sections"
          @click="openOverview"
        />
      </template>
    </SidebarHeader>
    <SidebarFilter v-model="filter" placeholder="Filter sections..." />

    <nav class="sidebar-menu-list">
      <div v-for="group in filteredGroups" :key="group.label" class="menu-group">
        <div class="menu-group-label">{{ group.label }}</div>
        <div
          v-for="item in group.items"
          :key="item.id"
          class="menu-item"
          :class="{ active: activeSection === item.id }"
          :data-tour="`config-section-${item.id}`"
          role="link"
          :aria-current="activeSection === item.id ? 'page' : undefined"
          v-bind="navBindings(configTarget(item.id), () => openSection(item.id))"
        >
          <i :class="item.icon" class="menu-item-icon" />
          <span class="menu-item-label">{{ item.label }}</span>
        </div>
      </div>
      <p v-if="filteredGroups.length === 0" class="menu-empty">No sections match.</p>
    </nav>

    <RestrictedDisclosure :items="hidden" noun="section" />
  </div>
</template>
