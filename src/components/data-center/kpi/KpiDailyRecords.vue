<script setup>
/** Stored daily values of the KPI components, with the details of a selected day. */
import { computed, nextTick, ref, watch } from 'vue'
import Button from 'primevue/button'
import AppTable from '@/components/common/AppTable.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import KpiDayFindings from './KpiDayFindings.vue'
import KpiQuality from './KpiQuality.vue'
import KpiQueryError from './KpiQueryError.vue'
import { useKpiGapMap } from '@/queries/useKpiQueries'
import { downloadCsv, safeFilename, toCsv } from '@/utils/csvExport'
import {
  COMPONENTS,
  NO_VALUE,
  componentDigits,
  componentUnit,
  formatBounds,
  formatEitBasis,
  formatNumber,
  formatShare,
  kpiText,
} from '@/utils/kpiDisplay'
import { formatDateTime } from '@/utils/timeFormat'

const props = defineProps({
  facilityId: { type: Number, required: true },
  facilityName: { type: String, default: '' },
  /** The server's daily records; null while not read */
  records: { type: Array, default: null },
  error: { type: [Object, Error], default: null },
  loading: { type: Boolean, default: false },
})

defineEmits(['retry'])

const COMPONENT_IDS = new Set(COMPONENTS.map((c) => c.id))
const COLUMNS = [
  { id: 'day', field: 'day', label: 'Day', width: 105 },
  { id: 'state', field: 'state', label: 'State', width: 105 },
  ...COMPONENTS.map((c) => ({
    id: c.id,
    field: c.id,
    label: c.short,
    width: 130,
  })),
]

const rows = computed(() =>
  props.records
    .map((record) => ({
      id: record.day,
      day: record.day,
      state: kpiText('dayState', record.state),
      ...Object.fromEntries(
        COMPONENTS.map((c) => {
          const component = record.components[c.id]
          return [
            c.id,
            {
              text:
                component?.value == null ? '' : formatNumber(component.value, componentDigits(c)),
              quality: component?.quality === 'MEASURED' ? null : component?.quality,
            },
          ]
        }),
      ),
    }))
    .toReversed(),
)

const selectedDay = ref(null)
const record = computed(() => props.records?.find((r) => r.day === selectedDay.value) ?? null)
const details = ref(null)

async function toggleDay(row) {
  selectedDay.value = selectedDay.value === row.id ? null : row.id
  await nextTick()
  details.value?.scrollIntoView({ block: 'nearest' })
}

const rowClass = (row) => ({
  'kd-row--clickable': true,
  'kd-row--selected': row.id === selectedDay.value,
})

const DETAIL_COLUMNS = [
  { id: 'label', field: 'label', label: 'Component', width: 220 },
  { id: 'value', field: 'value', label: 'Value', width: 150 },
  { id: 'quality', field: 'quality', label: 'Quality', width: 110 },
  { id: 'bounds', field: 'bounds', label: 'Bounds', width: 190 },
  { id: 'completeness', field: 'completeness', label: 'Completeness', width: 110 },
]

const detailRows = computed(() =>
  COMPONENTS.filter((c) => record.value?.components[c.id]).map((c) => {
    const component = record.value.components[c.id]
    const digits = componentDigits(c)
    return {
      id: c.id,
      label: c.label,
      value:
        component.value == null
          ? NO_VALUE
          : `${formatNumber(component.value, digits)} ${componentUnit(c)}`,
      quality: component.quality,
      bounds: formatBounds(component, digits),
      completeness: formatShare(component.completeness),
    }
  }),
)
const basisText = computed(() => formatEitBasis(record.value?.components.EIT?.basis))

/** Findings come from the gap map, which unlike the records names the metrics. */
const findings = useKpiGapMap(
  () => (record.value ? props.facilityId : null),
  () => ({ from: selectedDay.value, to: selectedDay.value }),
)
watch(
  () => findings.data.value,
  async (gapMap) => {
    if (!gapMap) return
    await nextTick()
    details.value?.scrollIntoView({ block: 'nearest' })
  },
)

/** Full precision, every value beside its quality. */
function exportCsv() {
  const columns = [
    { field: 'day', label: 'Day' },
    { field: 'state', label: 'State' },
    ...COMPONENTS.flatMap((c) => [
      { field: c.id, label: `${c.label} (${componentUnit(c)})` },
      { field: `${c.id}.quality`, label: `${c.label}, quality` },
    ]),
  ]
  const lines = props.records.map(({ day, state, components }) => ({
    day,
    state: kpiText('dayState', state),
    ...Object.fromEntries(
      Object.entries(components).flatMap(([id, { value, quality }]) => [
        [id, value],
        [`${id}.quality`, kpiText('quality', quality)],
      ]),
    ),
  }))
  const name = [props.facilityName, 'daily KPI records', lines[0].day, lines.at(-1).day]
  downloadCsv(safeFilename(name.join(' ')), toCsv(lines, columns))
}
</script>

<template>
  <KpiQueryError v-if="error" :error="error" :retrying="loading" @retry="$emit('retry')" />
  <LoadingState v-else-if="!records" />

  <div v-else class="kpi-daily-records">
    <div class="kd-head">
      <span class="kd-muted">{{ $plural(records.length, 'day') }}, energy in kWh, water in m³</span>
      <Button
        label="Export to CSV"
        icon="pi pi-file-export"
        size="small"
        severity="secondary"
        text
        :disabled="!records.length"
        @click="exportCsv"
      />
    </div>
    <AppTable
      :columns="COLUMNS"
      :rows="rows"
      :row-class="rowClass"
      :page-size="25"
      resize-fit
      @row-click="toggleDay"
    >
      <template #cell="{ col, row }">
        <span v-if="COMPONENT_IDS.has(col.id)" class="kd-value">
          {{ row[col.id].text }}
          <KpiQuality :quality="row[col.id].quality" />
        </span>
        <template v-else>{{ row[col.field] }}</template>
      </template>
      <template #empty>No day of this period has a record.</template>
    </AppTable>

    <section v-if="record" ref="details" class="kd-details" aria-labelledby="kd-day">
      <h3 id="kd-day" class="kd-title">
        {{ record.day }}
        <span class="kd-muted">
          {{ kpiText('dayState', record.state) }}, computed {{ formatDateTime(record.computedAt) }}
        </span>
      </h3>
      <AppTable :columns="DETAIL_COLUMNS" :rows="detailRows" resize-fit>
        <template #cell="{ col, row }">
          <KpiQuality v-if="col.id === 'quality'" :quality="row.quality" />
          <template v-else>{{ row[col.field] }}</template>
        </template>
      </AppTable>
      <p v-if="basisText" class="kd-muted">IT energy measured at: {{ basisText }}</p>

      <h4 class="kd-subtitle">Findings</h4>
      <KpiQueryError
        v-if="findings.error.value"
        :error="findings.error.value"
        :retrying="findings.isFetching.value"
        @retry="findings.refetch()"
      />
      <LoadingState v-else-if="!findings.data.value" />
      <KpiDayFindings v-else :gap-map="findings.data.value" :day="record.day" />
    </section>
    <p v-else-if="records.length" class="kd-muted">Select a day to see its details.</p>
  </div>
</template>

<style scoped>
.kpi-daily-records,
.kd-details {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.5rem;
}

.kd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.kd-muted {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 400;
  color: var(--p-text-muted-color);
}

.kd-value {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}

.kpi-daily-records :deep(td) {
  font-variant-numeric: tabular-nums;
}

.kd-details {
  margin-top: 0.75rem;
  padding: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
}

.kd-title {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
}

.kd-subtitle {
  margin: 0.25rem 0 0;
  font-size: 0.8125rem;
  font-weight: 600;
}

.kpi-daily-records :deep(.kd-row--clickable) {
  cursor: pointer;
}

.kpi-daily-records :deep(.kd-row--selected) {
  background: var(--p-highlight-background);
}
</style>
