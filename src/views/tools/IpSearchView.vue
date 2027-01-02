<script setup>
/** `?ip=&zone=` is the state; the zone is absent for the default one. */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import EmptyState from '@/components/common/EmptyState.vue'
import ConnectionPointTable from '@/components/search/ConnectionPointTable.vue'
import { useIpAddressSearch } from '@/queries/useFindQueries'
import { useZoneNames } from '@/queries/useObjectQueries'
import { useZoningEnabled } from '@/queries/useServerQueries'
import { ipSearchTarget } from '@/utils/routeTargets'

const route = useRoute()
const router = useRouter()

/** Everything downstream reads these, not the input fields. */
const activeIp = computed(() => (typeof route.query.ip === 'string' ? route.query.ip : ''))
const activeZone = computed(() => Number(route.query.zone) || 0)

const searchText = ref(activeIp.value)
const zoneUin = ref(activeZone.value)
watch([activeIp, activeZone], ([ip, zone]) => {
  searchText.value = ip
  zoneUin.value = zone
})

const zoningEnabled = useZoningEnabled()
const zoneNames = useZoneNames({ enabled: zoningEnabled })
const zoneOptions = computed(() =>
  [...zoneNames.value.entries()]
    .filter(([uin]) => Number.isFinite(uin))
    .map(([uin, name]) => ({ value: uin, label: `${name} (${uin})` }))
    .sort((a, b) => a.value - b.value),
)

const { data: hits, isFetching, error, refetch } = useIpAddressSearch(activeIp, activeZone)

function submit() {
  const text = searchText.value.trim()
  if (!text) return
  if (text === activeIp.value && zoneUin.value === activeZone.value) {
    refetch()
    return
  }
  router.replace(ipSearchTarget(text, zoneUin.value))
}
</script>

<template>
  <div class="ip-search-view">
    <div class="section-toolbar">
      <label for="ip-search-input" class="search-label">IP address</label>
      <InputText
        id="ip-search-input"
        v-model="searchText"
        placeholder="IPv4 or IPv6 address, e.g. 10.0.10.43"
        class="search-input"
        autocomplete="off"
        @keydown.enter="submit"
      />
      <template v-if="zoningEnabled && zoneOptions.length > 0">
        <label for="ip-search-zone" class="search-label">Zone</label>
        <Select
          v-model="zoneUin"
          input-id="ip-search-zone"
          aria-label="Zone"
          :options="zoneOptions"
          option-label="label"
          option-value="value"
          class="zone-input"
        />
      </template>
      <Button
        label="Search"
        icon="pi pi-search"
        size="small"
        :loading="isFetching"
        @click="submit"
      />
    </div>

    <EmptyState
      v-if="!activeIp"
      icon="pi pi-search"
      title="Search the network for an IP address"
      message="Enter an address to find the device that uses it and the switch port it is connected to."
      class="search-prompt"
    />

    <ConnectionPointTable
      v-else
      :hits="hits ?? []"
      :loading="isFetching"
      :error="error"
      storage-key="ip-search"
      empty-message="No devices found with that IP address."
      class="search-table"
      @retry="refetch()"
    />
  </div>
</template>

<style scoped>
.ip-search-view {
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

.zone-input {
  min-width: 200px;
}

.search-table {
  flex: 1;
  min-height: 0;
}

.search-prompt {
  flex: 1;
}
</style>
