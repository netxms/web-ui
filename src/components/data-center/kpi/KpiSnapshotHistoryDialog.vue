<script setup>
/** Every version of a year's snapshot with the reason it was frozen for, the latest first. */
import Dialog from 'primevue/dialog'
import AppLink from '@/components/common/AppLink.vue'
import { useUserDirectory } from '@/queries/useUserQueries'
import { definitionSetText, frozenByText } from '@/utils/kpiSnapshots'
import { formatDateTime } from '@/utils/timeFormat'

const props = defineProps({
  visible: { type: Boolean, required: true },
  year: { type: Number, default: null },
  /** @type {import('vue').PropType<import('@/api/kpiApi').KpiSnapshotInfo[]>} */
  versions: { type: Array, default: () => [] },
  /** @type {import('vue').PropType<(id: number) => object>} */
  snapshotTarget: { type: Function, required: true },
})

defineEmits(['update:visible'])

const { users } = useUserDirectory({ enabled: () => props.visible })
</script>

<template>
  <Dialog
    :visible="visible"
    :header="`Annual Snapshot ${year}: Versions`"
    modal
    :style="{ width: '40rem' }"
    @update:visible="$emit('update:visible', false)"
  >
    <ol class="ksh-versions">
      <li v-for="(version, i) in versions" :key="version.id">
        <p class="ksh-title">
          <AppLink
            :to="snapshotTarget(version.id)"
            class="ksh-link"
            @activate="$emit('update:visible', false)"
          >
            Version {{ version.version }}
          </AppLink>
          {{ i === 0 ? '(latest)' : '(superseded)' }}
        </p>
        <p v-if="version.reason" class="ksh-reason">{{ version.reason }}</p>
        <p class="kpi-form__note">
          Frozen {{ formatDateTime(version.frozenAt) }} {{ frozenByText(version.frozenBy, users) }},
          definition set {{ definitionSetText(version) }}
        </p>
      </li>
    </ol>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />

<style scoped>
.ksh-versions {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ksh-versions li {
  display: grid;
  gap: 0.25rem;
}

.ksh-versions li + li {
  padding-top: 0.75rem;
  border-top: 1px solid var(--p-content-border-color);
}

.ksh-title,
.ksh-reason {
  margin: 0;
  overflow-wrap: anywhere;
}

.ksh-title {
  font-weight: 600;
}

.ksh-reason {
  white-space: pre-line;
}

.ksh-link {
  color: var(--p-primary-color);
}

.ksh-link:hover {
  text-decoration: underline;
}
</style>
