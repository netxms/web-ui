<script setup>
/** Every version of one proxy, the current one first. */
import { computed } from 'vue'
import Dialog from 'primevue/dialog'
import { useUserDirectory } from '@/queries/useUserQueries'
import { formatDailyQuantity, formatValidity, kpiText, slotLabel } from '@/utils/kpiDisplay'
import { formatDateTime } from '@/utils/timeFormat'

const props = defineProps({
  visible: { type: Boolean, required: true },
  versions: { type: Array, default: () => [] },
  unit: { type: String, default: null },
})

defineEmits(['update:visible'])

const { users } = useUserDirectory({ enabled: () => props.visible })

function userName(id) {
  return users.value.find((user) => user.id === id)?.name ?? `[${id}]`
}

const current = computed(() => props.versions[0] ?? null)
</script>

<template>
  <Dialog
    :visible="visible"
    header="Proxy History"
    modal
    :style="{ width: '40rem' }"
    @update:visible="$emit('update:visible', false)"
  >
    <div v-if="current" class="kpi-form">
      <p class="kpi-form__subject" :title="current.slot">
        {{ slotLabel(current.slot) }}, {{ kpiText('proxyKind', current.kind).toLowerCase() }}
      </p>
      <ol class="kph-versions">
        <li v-for="version in versions" :key="version.id">
          <p class="kph-amount">
            {{ formatDailyQuantity(version.dailyQuantity, unit) }} per day,
            {{ formatValidity(version) }}
          </p>
          <p class="kph-justification">{{ version.justification }}</p>
          <p class="kpi-form__note">
            {{ version === current ? 'Current version' : 'Replaced' }}, declared
            {{ formatDateTime(version.createdAt) }} by {{ userName(version.createdBy) }}
          </p>
        </li>
      </ol>
    </div>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />

<style scoped>
.kph-versions {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.kph-versions li {
  display: grid;
  gap: 0.25rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--p-content-border-color);
}

.kph-amount,
.kph-justification {
  margin: 0;
  overflow-wrap: anywhere;
}

.kph-amount {
  font-weight: 600;
}

.kph-justification {
  white-space: pre-line;
}
</style>
