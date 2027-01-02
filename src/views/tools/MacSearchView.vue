<script setup>
/**
 * Takes over from the Ctrl+K palette when a prefix search matches more than it can show.
 * `?mac=` is the state, and shares the palette's cache entry (same query key).
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import EmptyState from '@/components/common/EmptyState.vue'
import ConnectionPointTable from '@/components/search/ConnectionPointTable.vue'
import { useMacAddressSearch } from '@/queries/useFindQueries'
import { parseMacQuery } from '@/utils/macAddress'
import { macSearchTarget } from '@/utils/routeTargets'

/** Mirrors the API default in findApi.js. */
const SEARCH_LIMIT = 100

const route = useRoute()
const router = useRouter()

/** Everything downstream reads this, not the input box. */
const activeMac = computed(() => (typeof route.query.mac === 'string' ? route.query.mac : ''))

const searchText = ref(activeMac.value)
watch(activeMac, (value) => {
  searchText.value = value
})

const parsed = computed(() => parseMacQuery(searchText.value))

function submit() {
  const text = searchText.value.trim()
  if (!text) return
  // Normalized like the palette does, so both share one cache entry.
  const mac = parsed.value.isMac ? parsed.value.normalized : text
  if (mac === activeMac.value) return
  router.replace(macSearchTarget(mac))
}

const { data: hits, isFetching, error, refetch } = useMacAddressSearch(activeMac)

const hitCount = computed(() => hits.value?.length ?? 0)

/** The server caps at SEARCH_LIMIT with no offset param, so a full page may be truncated. */
const isTruncated = computed(() => hitCount.value >= SEARCH_LIMIT)
</script>

<template>
  <div class="mac-search-view">
    <div class="section-toolbar">
      <label for="mac-search-input" class="search-label">Search string</label>
      <InputText
        id="mac-search-input"
        v-model="searchText"
        placeholder="MAC address or its first part, e.g. 00:50:56"
        class="search-input"
        autocomplete="off"
        @keydown.enter="submit"
      />
      <Button
        label="Search"
        icon="pi pi-search"
        size="small"
        :loading="isFetching"
        @click="submit"
      />
      <div class="toolbar-actions">
        <span v-if="activeMac && !isFetching" class="item-count">
          {{ $plural(hitCount, 'match', 'matches') }}
          <template v-if="isTruncated"> (server limit)</template>
        </span>
        <Button
          v-tooltip.bottom="'Refresh'"
          icon="pi pi-refresh"
          size="small"
          severity="secondary"
          text
          rounded
          aria-label="Refresh"
          :disabled="!activeMac"
          @click="refetch()"
        />
      </div>
    </div>

    <EmptyState
      v-if="!activeMac"
      icon="pi pi-search"
      title="Search the network for a MAC address"
      message="Enter a full address or its first part to find which switch port a device is connected to."
      class="search-prompt"
    />

    <ConnectionPointTable
      v-else
      :hits="hits ?? []"
      :loading="isFetching"
      :error="error"
      storage-key="mac-search"
      empty-message="No devices found with that MAC address."
      class="search-table"
      @retry="refetch()"
    />
  </div>
</template>

<style scoped>
.mac-search-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  margin: -1rem;
}

.section-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  border-bottom: 1px solid var(--p-surface-border);
  background: var(--p-surface-card);
}

.search-label {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.search-input {
  width: 340px;
}

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-left: auto;
}

.item-count {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.search-table {
  flex: 1;
  min-height: 0;
}

.search-prompt {
  flex: 1;
}
</style>
