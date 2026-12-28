<script setup>
/** What the facility declares about itself: the value of each key in force today. */
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import AppTable from '@/components/common/AppTable.vue'
import KpiDeclarationDialog from './KpiDeclarationDialog.vue'
import KpiDeclarationHistoryDialog from './KpiDeclarationHistoryDialog.vue'
import { useKpiCatalog, useKpiDeclarations } from '@/queries/useKpiQueries'
import { kpiText, toDay } from '@/utils/kpiDisplay'
import { declarationValueText, declarationsAround } from '@/utils/kpiSetup'

const props = defineProps({
  facilityId: { type: Number, required: true },
  canManage: { type: Boolean, default: false },
})

/** @event changed {{ key: string, value: string, previous: string|null }} */
const emit = defineEmits(['changed'])

const catalog = useKpiCatalog()
const declarations = useKpiDeclarations(() => props.facilityId)

const error = computed(() => declarations.error.value ?? catalog.error.value)
const loading = computed(() => declarations.isLoading.value || catalog.isLoading.value)

const COLUMNS = [
  { id: 'label', field: 'label', label: 'Declaration', width: 240 },
  { id: 'value', field: 'value', label: 'Value today', width: 240 },
  { id: 'from', field: 'from', label: 'Effective from', width: 120 },
  { id: 'later', field: 'later', label: 'Next value', width: 220 },
  { id: 'actions', field: 'actions', label: '', width: 90 },
]

const recordsOf = (key) => (declarations.data.value ?? []).filter((record) => record.key === key)

const rows = computed(() => {
  if (!declarations.data.value) return []
  const today = toDay(new Date())
  return (catalog.data.value?.declarationKeys ?? []).map(({ key, format }) => {
    const records = recordsOf(key)
    const { current, next } = declarationsAround(records, today)
    return {
      id: key,
      label: kpiText('declaration', key),
      declared: !!current,
      value: current ? declarationValueText(format, current.value) : 'Not declared',
      from: current?.effectiveFrom ?? '',
      later: next ? `${declarationValueText(format, next.value)} from ${next.effectiveFrom}` : '',
      hasHistory: records.length > 0,
    }
  })
})

const activeKey = ref(null)
const editVisible = ref(false)
const historyVisible = ref(false)

const activeDefinition = computed(
  () => catalog.data.value?.declarationKeys.find((d) => d.key === activeKey.value) ?? null,
)
const activeRecords = computed(() => recordsOf(activeKey.value))

function declare(row) {
  activeKey.value = row.id
  editVisible.value = true
}

function showHistory(row) {
  activeKey.value = row.id
  historyVisible.value = true
}

function openRow(row) {
  if (props.canManage) declare(row)
  else if (row.hasHistory) showHistory(row)
}

const rowClass = (row) => (props.canManage || row.hasHistory ? 'kpi-setup-table__row' : '')
</script>

<template>
  <div class="kpi-setup-table">
    <AppTable
      :columns="COLUMNS"
      :rows="rows"
      :loading="loading"
      :error="error"
      :row-class="rowClass"
      resize-fit
      @row-click="openRow"
      @retry="error === catalog.error.value ? catalog.refetch() : declarations.refetch()"
    >
      <template #cell="{ col, row }">
        <span v-if="col.id === 'label'" :title="row.id">{{ row.label }}</span>
        <span
          v-else-if="col.id === 'value'"
          :class="{ 'kpi-setup-table__missing': !row.declared }"
          >{{ row.value }}</span
        >
        <span v-else-if="col.id === 'actions'" class="kpi-setup-table__actions">
          <Button
            v-if="canManage"
            icon="pi pi-pencil"
            text
            size="small"
            severity="secondary"
            :aria-label="`Declare ${row.label}`"
            @click.stop="declare(row)"
          />
          <Button
            icon="pi pi-history"
            text
            size="small"
            severity="secondary"
            :disabled="!row.hasHistory"
            :aria-label="`History of ${row.label}`"
            @click.stop="showHistory(row)"
          />
        </span>
        <template v-else>{{ row[col.field] }}</template>
      </template>
    </AppTable>

    <KpiDeclarationDialog
      v-model:visible="editVisible"
      :facility-id="facilityId"
      :definition="activeDefinition"
      :records="activeRecords"
      @saved="emit('changed', $event)"
    />
    <KpiDeclarationHistoryDialog
      v-model:visible="historyVisible"
      :definition="activeDefinition"
      :records="activeRecords"
    />
  </div>
</template>

<style src="./kpiSetupTable.css" scoped />
