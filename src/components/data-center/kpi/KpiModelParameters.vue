<script setup>
/** Parameters of the KPI provider's model, entered as one set for each fit of the model. */
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import AppTable from '@/components/common/AppTable.vue'
import KpiModelParametersDialog from './KpiModelParametersDialog.vue'
import KpiModelParametersEndDialog from './KpiModelParametersEndDialog.vue'
import KpiVersionHistoryDialog from './KpiVersionHistoryDialog.vue'
import { useKpiCatalog, useKpiModelParameterSets, useKpiStatus } from '@/queries/useKpiQueries'
import { kpiText, parameterObjectText } from '@/utils/kpiDisplay'
import {
  isEndOfParameters,
  parameterSetState,
  parameterValuesText,
  versionChain,
} from '@/utils/kpiSetup'
import { flattenUnique } from '@/utils/statusMapObjects'

const props = defineProps({
  /** Node of the object tree */
  facility: { type: Object, required: true },
  canManage: { type: Boolean, default: false },
})

/** @event changed {{ from: string, to: string|null }} - days whose values depend on the change */
const emit = defineEmits(['changed'])

const catalog = useKpiCatalog()
const status = useKpiStatus(() => props.facility.id)
const parameterSets = useKpiModelParameterSets(() => props.facility.id)

const error = computed(() => parameterSets.error.value ?? catalog.error.value)
const loading = computed(() => parameterSets.isLoading.value || catalog.isLoading.value)
const sets = computed(() => parameterSets.data.value ?? [])

const COLUMNS = [
  { id: 'object', field: 'object', label: 'Object', width: 160 },
  { id: 'values', field: 'values', label: 'Values', width: 300 },
  { id: 'state', field: 'state', label: 'State', width: 90 },
  { id: 'effectiveFrom', field: 'effectiveFrom', label: 'First day', width: 105 },
  { id: 'provider', field: 'provider', label: 'KPI provider', width: 160 },
  { id: 'justification', field: 'justification', label: 'Justification', width: 240 },
]
const columns = computed(() => [
  ...COLUMNS,
  { id: 'actions', field: 'actions', label: '', width: props.canManage ? 130 : 60 },
])

const providers = computed(() =>
  (catalog.data.value?.providers ?? []).filter((p) => p.modelParameters?.length),
)
const domains = computed(() =>
  flattenUnique(props.facility.children)
    .filter((object) => object.class === 'PowerDomain')
    .sort((a, b) => a.name.localeCompare(b.name)),
)

const providerOf = (id) => catalog.data.value?.providers.find((p) => p.id === id)
const valuesText = (set) =>
  isEndOfParameters(set)
    ? 'None, ends the previous set'
    : parameterValuesText(set.values, providerOf(set.providerId)?.modelParameters ?? [])

const STATE_ORDER = ['IN_FORCE', 'UPCOMING', 'ENDED']

const rows = computed(() =>
  sets.value
    .filter((set) => !set.supersededBy)
    .map((set) => ({ set, state: parameterSetState(set) }))
    .sort(
      (a, b) =>
        STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) ||
        (a.set.objectId ?? 0) - (b.set.objectId ?? 0) ||
        b.set.effectiveFrom.localeCompare(a.set.effectiveFrom),
    )
    .map(({ set, state }) => ({
      id: set.id,
      set,
      object: parameterObjectText(set),
      values: valuesText(set),
      state: kpiText('parameterSetState', state),
      ended: state === 'ENDED',
      canEnd: state !== 'ENDED' && !isEndOfParameters(set),
      effectiveFrom: set.effectiveFrom,
      provider: providerOf(set.providerId)?.displayName ?? set.providerId,
      justification: set.justification,
    })),
)

const active = ref(null)
const editVisible = ref(false)
const endVisible = ref(false)
const historyVisible = ref(false)

const versions = computed(() => (active.value ? versionChain(sets.value, active.value) : []))

function add() {
  active.value = null
  editVisible.value = true
}

function replace(row) {
  active.value = row.set
  editVisible.value = true
}

function end(row) {
  active.value = row.set
  endVisible.value = true
}

function showHistory(row) {
  active.value = row.set
  historyVisible.value = true
}

/** Daily records use only the parameters of the facility's own provider. */
function onSaved(providerId, days) {
  if (days && providerId === status.data.value?.providerId) emit('changed', days)
}

defineExpose({ add })
</script>

<template>
  <div class="kpi-setup-table">
    <AppTable
      :columns="columns"
      :rows="rows"
      :loading="loading"
      :error="error"
      :row-class="() => 'kpi-setup-table__row'"
      resize-fit
      @row-click="canManage ? replace($event) : showHistory($event)"
      @retry="error === catalog.error.value ? catalog.refetch() : parameterSets.refetch()"
    >
      <template #cell="{ col, row }">
        <span v-if="col.id === 'state'" :class="{ 'kpi-setup-table__missing': row.ended }">{{
          row.state
        }}</span>
        <span v-else-if="col.id === 'values'" :title="row.values">{{ row.values }}</span>
        <span v-else-if="col.id === 'actions'" class="kpi-setup-table__actions">
          <template v-if="canManage">
            <Button
              icon="pi pi-pencil"
              text
              size="small"
              severity="secondary"
              :aria-label="`Replace model parameters of ${row.object} from ${row.effectiveFrom}`"
              title="Replace"
              @click.stop="replace(row)"
            />
            <Button
              v-if="row.canEnd"
              icon="pi pi-stop-circle"
              text
              size="small"
              severity="secondary"
              :aria-label="`End model parameters of ${row.object} from ${row.effectiveFrom}`"
              title="End"
              @click.stop="end(row)"
            />
          </template>
          <Button
            icon="pi pi-history"
            text
            size="small"
            severity="secondary"
            :aria-label="`History of model parameters of ${row.object} from ${row.effectiveFrom}`"
            title="History"
            @click.stop="showHistory(row)"
          />
        </span>
        <template v-else>{{ row[col.field] }}</template>
      </template>
      <template #empty>No model parameters entered.</template>
    </AppTable>

    <template v-if="canManage">
      <KpiModelParametersDialog
        v-model:visible="editVisible"
        :facility-id="facility.id"
        :parameter-set="active"
        :sets="sets"
        :providers="providers"
        :default-provider="status.data.value?.providerId"
        :domains="domains"
        @saved="onSaved"
      />
      <KpiModelParametersEndDialog
        v-model:visible="endVisible"
        :facility-id="facility.id"
        :parameter-set="active"
        :sets="sets"
        @saved="onSaved"
      />
    </template>
    <KpiVersionHistoryDialog
      v-model:visible="historyVisible"
      header="Model Parameters History"
      :subject="active ? parameterObjectText(active) : ''"
      :versions="versions"
    >
      <template #summary="{ version }">
        {{ valuesText(version) }}, from {{ version.effectiveFrom }}
      </template>
    </KpiVersionHistoryDialog>
  </div>
</template>

<style src="./kpiSetupTable.css" scoped />
