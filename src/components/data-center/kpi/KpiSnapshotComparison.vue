<script setup>
/** Fields of a snapshot beside those of the current data or of another version of the year. */
import { computed, ref, useId } from 'vue'
import { useRouter } from 'vue-router'
import Checkbox from 'primevue/checkbox'
import Select from 'primevue/select'
import AppTable from '@/components/common/AppTable.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import KpiQueryError from './KpiQueryError.vue'
import { useKpiSnapshot, useKpiWindow } from '@/queries/useKpiQueries'
import { compareWindows } from '@/utils/kpiSnapshots'

const props = defineProps({
  facilityId: { type: Number, required: true },
  /** @type {import('vue').PropType<import('@/api/kpiApi').KpiSnapshotInfo>} */
  snapshot: { type: Object, required: true },
  /** KPI window in the content of the snapshot */
  frozenWindow: { type: Object, required: true },
  /** `'current'`, or id of another snapshot */
  comparedWith: { type: [String, Number], required: true },
  /** All versions of the year */
  versions: { type: Array, required: true },
  /** @type {import('vue').PropType<(id: number, compare: string|number) => object>} */
  snapshotTarget: { type: Function, required: true },
})

const router = useRouter()

const withCurrent = computed(() => props.comparedWith === 'current')
// Under the snapshot's own definition set, so that only changes of data show.
const current = useKpiWindow(
  () => (withCurrent.value ? props.facilityId : null),
  () => ({
    from: `${props.snapshot.reportingYear}-01-01`,
    to: `${props.snapshot.reportingYear}-12-31`,
    definitionSet: props.snapshot.setId,
  }),
)
const version = useKpiSnapshot(
  () => props.facilityId,
  () => (withCurrent.value ? null : props.comparedWith),
)
const source = computed(() => (withCurrent.value ? current : version))
const other = computed(() => (withCurrent.value ? current.data.value : version.data.value?.window))

const options = computed(() => [
  { value: 'current', label: 'Current data' },
  ...props.versions
    .filter(({ id }) => id !== props.snapshot.id)
    .map(({ id, version: number }) => ({ value: id, label: `Version ${number}` })),
])
const otherLabel = computed(
  () => options.value.find(({ value }) => value === props.comparedWith)?.label ?? 'Other snapshot',
)

const showAll = ref(false)
const showAllId = useId()

const allRows = computed(() => (other.value ? compareWindows(props.frozenWindow, other.value) : []))
const differing = computed(() => allRows.value.filter((row) => row.differs))
const rows = computed(() => (showAll.value ? allRows.value : differing.value))

const columns = computed(() => [
  { id: 'group', field: 'group', label: 'Group', width: 140 },
  { id: 'field', field: 'field', label: 'Field', width: 270 },
  {
    id: 'snapshot',
    field: 'snapshot',
    label: `Version ${props.snapshot.version}`,
    width: 190,
  },
  { id: 'other', field: 'other', label: otherLabel.value, width: 190 },
  { id: 'difference', field: 'difference', label: 'Difference', width: 110 },
])

const rowClass = (row) => (showAll.value && row.differs ? 'ksc-row--differs' : '')

function compareWith(value) {
  router.replace(props.snapshotTarget(props.snapshot.id, value))
}
</script>

<template>
  <div class="kpi-comparison">
    <div class="ksc-head">
      <label class="ksc-control">
        Compare with
        <Select
          :model-value="comparedWith"
          :options="options"
          option-value="value"
          option-label="label"
          size="small"
          aria-label="Compare with"
          @update:model-value="compareWith"
        />
      </label>
      <span class="ksc-control">
        <Checkbox v-model="showAll" :input-id="showAllId" binary />
        <label :for="showAllId">Show equal fields</label>
      </span>
      <span v-if="other" class="ksc-note">
        {{ differing.length }} of {{ allRows.length }} fields differ
      </span>
    </div>

    <KpiQueryError
      v-if="source.error.value"
      :error="source.error.value"
      :retrying="source.isFetching.value"
      @retry="source.refetch()"
    />
    <LoadingState v-else-if="!other" />
    <AppTable v-else :columns="columns" :rows="rows" :row-class="rowClass" resize-fit>
      <template #cell="{ col, row }">
        <span class="ksc-cell">{{ row[col.field] }}</span>
      </template>
      <template #empty>No differences.</template>
    </AppTable>
  </div>
</template>

<style scoped>
.kpi-comparison {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}

.ksc-head,
.ksc-control {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.ksc-head {
  gap: 0.5rem 1.25rem;
}

.ksc-note {
  color: var(--p-text-muted-color);
}

.ksc-cell {
  white-space: normal;
  font-variant-numeric: tabular-nums;
}

.kpi-comparison :deep(.ksc-row--differs) {
  background: var(--netxms-status-warning-bg);
}
</style>
