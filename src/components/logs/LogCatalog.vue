<script setup>
import { computed, ref } from 'vue'
import AppLink from '@/components/common/AppLink.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import QueryErrorState from '@/components/common/QueryErrorState.vue'
import SmartFilterInput from '@/components/common/SmartFilterInput.vue'
import { getLogCatalogEntry, groupLogsByFamily } from '@/config/logCatalog'
import { logTarget } from '@/utils/routeTargets'
import { useWorkingState } from '@/composables/useWorkingState'
import '@/assets/styles/catalog-page.css'

const props = defineProps({
  logs: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  error: { type: [Object, Error], default: null },
})

defineEmits(['retry'])

const filter = ref({ text: '', tokens: [] })

useWorkingState('catalog', { view: { filter } })

const matching = computed(() => {
  const search = filter.value.text.trim().toLowerCase()
  if (!search) return props.logs
  return props.logs.filter((log) => {
    const entry = getLogCatalogEntry(log.name)
    return (
      entry.label.toLowerCase().includes(search) ||
      log.name.toLowerCase().includes(search) ||
      (log.description ?? '').toLowerCase().includes(search)
    )
  })
})

const families = computed(() => groupLogsByFamily(matching.value))
</script>

<template>
  <div class="catalog-page">
    <header class="catalog-header">
      <div class="catalog-heading">
        <h1 class="catalog-title">Logs</h1>
        <p class="catalog-subtitle">
          Query any server log. Pick one to open the explorer, or search across all of them.
        </p>
      </div>
      <SmartFilterInput v-model="filter" placeholder="Search logs..." class="catalog-search" />
    </header>

    <QueryErrorState v-if="error" :error="error" @retry="$emit('retry')" />

    <div v-else-if="loading" class="catalog-grid">
      <div v-for="n in 8" :key="n" class="catalog-card catalog-card--skeleton" />
    </div>

    <EmptyState
      v-else-if="families.length === 0"
      icon="pi pi-search"
      :title="filter.text ? 'No logs match your search' : 'No logs available'"
      :message="
        filter.text
          ? 'Try a different term, or clear the search to see every log.'
          : 'Your account has no access to any server log. Ask an administrator for the relevant view rights.'
      "
    />

    <template v-else>
      <section v-for="family in families" :key="family.id" class="catalog-family">
        <h2 class="family-title">{{ family.label }}</h2>
        <div class="catalog-grid">
          <AppLink
            v-for="log in family.logs"
            :key="log.name"
            :to="logTarget(log.name)"
            class="catalog-card"
          >
            <div class="catalog-card-head">
              <i :class="[getLogCatalogEntry(log.name).icon, 'catalog-card-icon']" />
              <span class="catalog-card-title">{{ getLogCatalogEntry(log.name).label }}</span>
            </div>
            <p class="catalog-card-description">{{ log.description || 'No description available.' }}</p>
          </AppLink>
        </div>
      </section>
    </template>
  </div>
</template>
