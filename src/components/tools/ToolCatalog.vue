<script setup>
import { computed, ref } from 'vue'
import AppLink from '@/components/common/AppLink.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import SmartFilterInput from '@/components/common/SmartFilterInput.vue'
import { toolTarget } from '@/utils/routeTargets'
import { groupToolsByFamily } from '@/views/tools/toolRegistry'
import { useWorkingState } from '@/composables/useWorkingState'
import '@/assets/styles/catalog-page.css'

const props = defineProps({
  tools: { type: Array, default: () => [] },
})

const filter = ref({ text: '', tokens: [] })

useWorkingState('catalog', { view: { filter } })

const matching = computed(() => {
  const search = filter.value.text.trim().toLowerCase()
  if (!search) return props.tools
  return props.tools.filter(
    (tool) =>
      tool.label.toLowerCase().includes(search) || tool.description.toLowerCase().includes(search),
  )
})

const families = computed(() => groupToolsByFamily(matching.value))
</script>

<template>
  <div class="catalog-page">
    <header class="catalog-header">
      <div class="catalog-heading">
        <h1 class="catalog-title">Tools</h1>
        <p class="catalog-subtitle">
          Searches and explorers that work across the whole infrastructure rather than one object.
        </p>
      </div>
      <SmartFilterInput v-model="filter" placeholder="Search tools..." class="catalog-search" />
    </header>

    <EmptyState
      v-if="matching.length === 0"
      icon="pi pi-search"
      :title="filter.text ? 'No tools match your search' : 'No tools available'"
      :message="
        filter.text
          ? 'Try a different term, or clear the search to see every tool.'
          : 'Your account has no access to any of the tools in this perspective.'
      "
    />

    <template v-else>
      <section v-for="family in families" :key="family.id" class="catalog-family">
        <h2 class="family-title">{{ family.label }}</h2>
        <div class="catalog-grid">
          <AppLink
            v-for="tool in family.tools"
            :key="tool.id"
            :to="toolTarget(tool.id)"
            class="catalog-card"
            :class="{ 'catalog-card--planned': !tool.component }"
          >
            <div class="catalog-card-head">
              <i :class="[tool.icon, 'catalog-card-icon']" />
              <span class="catalog-card-title">{{ tool.label }}</span>
              <span v-if="!tool.component" class="catalog-card-chip">Planned</span>
            </div>
            <p class="catalog-card-description">{{ tool.description }}</p>
          </AppLink>
        </div>
      </section>
    </template>
  </div>
</template>
