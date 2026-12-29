<script setup>
/**
 * Every version of a proxy or ledger entry, the current one first.
 *
 * @slot summary {{ version: object }} - amount and period of a version
 * @slot details {{ version: object }}
 */
import Dialog from 'primevue/dialog'
import { useUserDirectory } from '@/queries/useUserQueries'
import { formatDateTime } from '@/utils/timeFormat'

const props = defineProps({
  visible: { type: Boolean, required: true },
  header: { type: String, required: true },
  subject: { type: String, default: '' },
  versions: { type: Array, default: () => [] },
})

defineEmits(['update:visible'])

const { users } = useUserDirectory({ enabled: () => props.visible })

function userName(id) {
  return users.value.find((user) => user.id === id)?.name ?? `[${id}]`
}
</script>

<template>
  <Dialog
    :visible="visible"
    :header="header"
    modal
    :style="{ width: '40rem' }"
    @update:visible="$emit('update:visible', false)"
  >
    <div class="kpi-form">
      <p class="kpi-form__subject">{{ subject }}</p>
      <ol class="kvh-versions">
        <li v-for="(version, i) in versions" :key="version.id">
          <p class="kvh-summary"><slot name="summary" :version="version" /></p>
          <slot name="details" :version="version" />
          <p class="kvh-justification">{{ version.justification }}</p>
          <p class="kpi-form__note">
            {{ i === 0 ? 'Current version' : 'Replaced' }}, declared
            {{ formatDateTime(version.createdAt) }} by {{ userName(version.createdBy) }}
          </p>
        </li>
      </ol>
    </div>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />

<style scoped>
.kvh-versions {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.kvh-versions li {
  display: grid;
  gap: 0.25rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--p-content-border-color);
}

.kvh-summary,
.kvh-justification {
  margin: 0;
  overflow-wrap: anywhere;
}

.kvh-summary {
  font-weight: 600;
}

.kvh-justification {
  white-space: pre-line;
}
</style>
