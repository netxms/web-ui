<script setup>
import { computed, ref } from 'vue'
import AppLink from '@/components/common/AppLink.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import RestrictedDisclosure from '@/components/common/RestrictedDisclosure.vue'
import SmartFilterInput from '@/components/common/SmartFilterInput.vue'
import { useWorkingState } from '@/composables/useWorkingState'
import { configTarget } from '@/utils/routeTargets'
import '@/assets/styles/catalog-page.css'

const props = defineProps({
  /** Permitted sections, `{ label, items }` per group; an item may carry `planned`. */
  groups: { type: Array, default: () => [] },
  /** Sections withheld by permission, for the disclosure. */
  hidden: { type: Array, default: () => [] },
})

const filter = ref({ text: '', tokens: [] })

useWorkingState('catalog', { view: { filter } })

const matching = computed(() => {
  const search = filter.value.text.trim().toLowerCase()
  if (!search) return props.groups
  return props.groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.label.toLowerCase().includes(search) ||
          (item.description ?? '').toLowerCase().includes(search),
      ),
    }))
    .filter((group) => group.items.length > 0)
})
</script>

<template>
  <div class="catalog-page">
    <header class="catalog-header">
      <div class="catalog-heading">
        <h1 class="catalog-title">Configuration</h1>
        <p class="catalog-subtitle">
          Server settings, users, automation and network setup. Pick a section to open it.
        </p>
      </div>
      <SmartFilterInput v-model="filter" placeholder="Search sections..." class="catalog-search" />
    </header>

    <EmptyState
      v-if="matching.length === 0"
      icon="pi pi-search"
      :title="filter.text ? 'No sections match your search' : 'No sections available'"
      :message="
        filter.text
          ? 'Try a different term, or clear the search to see every section.'
          : 'Your account has no access to any configuration section.'
      "
    />

    <template v-else>
      <section v-for="group in matching" :key="group.label" class="catalog-family">
        <h2 class="family-title">{{ group.label }}</h2>
        <div class="catalog-grid">
          <AppLink
            v-for="item in group.items"
            :key="item.id"
            :to="configTarget(item.id)"
            class="catalog-card"
            :class="{ 'catalog-card--planned': item.planned }"
          >
            <div class="catalog-card-head">
              <i :class="[item.icon, 'catalog-card-icon']" />
              <span class="catalog-card-title">{{ item.label }}</span>
              <span v-if="item.planned" class="catalog-card-chip">Planned</span>
            </div>
            <p class="catalog-card-description">{{ item.description }}</p>
          </AppLink>
        </div>
      </section>
    </template>

    <RestrictedDisclosure :items="hidden" noun="section" />
  </div>
</template>
