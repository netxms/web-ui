<script setup>
/**
 * Contracted energy entered by the operator, and what it counts for in a reporting year.
 * Superseded versions are in the history.
 */
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Select from 'primevue/select'
import AppTable from '@/components/common/AppTable.vue'
import KpiLedgerEntryDialog from './KpiLedgerEntryDialog.vue'
import KpiLedgerWithdrawDialog from './KpiLedgerWithdrawDialog.vue'
import KpiVersionHistoryDialog from './KpiVersionHistoryDialog.vue'
import { useKpiLedger, useKpiLedgerQualification } from '@/queries/useKpiQueries'
import { NO_VALUE, formatContribution, formatNumber, kpiText } from '@/utils/kpiDisplay'
import { coversYear, isWithdrawn, ledgerYears, volumeRows } from '@/utils/kpiLedger'
import { versionChain } from '@/utils/kpiSetup'

const props = defineProps({
  facilityId: { type: Number, required: true },
  canManage: { type: Boolean, default: false },
  year: { type: Number, required: true },
})

const emit = defineEmits(['update:year'])

const ledger = useKpiLedger(() => props.facilityId)
const qualification = useKpiLedgerQualification(
  () => props.facilityId,
  () => props.year,
)

const error = computed(() => ledger.error.value ?? qualification.error.value)
const loading = computed(() => ledger.isLoading.value || qualification.isLoading.value)

const entries = computed(() => ledger.data.value ?? [])
const years = computed(() => ledgerYears(entries.value, [props.year, new Date().getFullYear()]))

const columns = computed(() => [
  { id: 'kind', field: 'kind', label: 'Entry', width: 220 },
  { id: 'period', field: 'period', label: 'Period', width: 185 },
  { id: 'quantity', field: 'quantity', label: 'Quantity', width: 105 },
  { id: 'counted', field: 'counted', label: `In ${props.year}`, width: 105 },
  { id: 'countsAs', field: 'countsAs', label: 'Counts as', width: 125 },
  { id: 'remark', field: 'remark', label: 'Remark', width: 200 },
  { id: 'actions', field: 'actions', label: '', width: props.canManage ? 130 : 60 },
])

const rows = computed(() => {
  const contributions = new Map(
    (qualification.data.value?.contributions ?? []).map((c) => [c.entry.id, c]),
  )
  return entries.value
    .filter((entry) => !entry.supersededBy && coversYear(entry, props.year))
    .map((entry) => {
      const withdrawn = isWithdrawn(entry)
      const contribution = withdrawn ? null : contributions.get(entry.id)
      return {
        id: entry.id,
        entry,
        withdrawn,
        kind: `${kpiText('ledgerKind', entry.kind)} [${entry.id}]`,
        details: [kpiText('energyType', entry.energyType), entry.externalRef]
          .filter(Boolean)
          .join(', '),
        quantity: withdrawn ? NO_VALUE : formatNumber(entry.quantity),
        period: `${entry.periodFrom} – ${entry.periodTo}`,
        counted: contribution?.qualifies ? formatNumber(contribution.windowVolume) : NO_VALUE,
        countsAs: contribution ? formatContribution(contribution) : '',
        remark: withdrawn
          ? 'Withdrawn'
          : contribution
            ? kpiText('ledgerReason', contribution.reason)
            : '',
      }
    })
    .sort((a, b) => a.withdrawn - b.withdrawn || a.id - b.id)
})

const VOLUME_COLUMNS = [
  { id: 'kind', field: 'kind', label: 'Kind', width: 215 },
  { id: 'energyType', field: 'energyType', label: 'Energy', width: 95 },
  { id: 'volume', field: 'volume', label: 'Counted', width: 140 },
  { id: 'nc', field: 'nc', label: 'Meeting the stricter (NC) requirements', width: 320 },
]
const volumes = computed(() => volumeRows(qualification.data.value?.volumes))

/** Days before the entry into operation count for nothing. */
const operationNote = computed(() => {
  const document = qualification.data.value
  if (!document) return ''
  if (!document.dayFrom) {
    return `The facility was not in operation in ${props.year}, so its entries do not count.`
  }
  return document.dayFrom > `${props.year}-01-01`
    ? `The facility is in operation from ${document.dayFrom}; earlier days do not count.`
    : ''
})

const active = ref(null)
const editVisible = ref(false)
const withdrawVisible = ref(false)
const historyVisible = ref(false)

const versions = computed(() => (active.value ? versionChain(entries.value, active.value) : []))
const subject = computed(() =>
  active.value
    ? [kpiText('ledgerKind', active.value.kind), active.value.externalRef]
        .filter(Boolean)
        .join(', ')
    : '',
)

function edit(entry) {
  active.value = entry
  editVisible.value = true
}

function withdraw(entry) {
  active.value = entry
  withdrawVisible.value = true
}

function showHistory(entry) {
  active.value = entry
  historyVisible.value = true
}

/** An entry for another year would otherwise seem not to be there. */
function onSaved(entry) {
  if (!coversYear(entry, props.year)) emit('update:year', Number(entry.periodTo.slice(0, 4)))
}

/** What else a version states, by kind. */
function versionDetails(entry) {
  return [
    kpiText('energyType', entry.energyType),
    entry.externalRef && `reference ${entry.externalRef}`,
    entry.assetCommissioned && `asset commissioned ${entry.assetCommissioned}`,
    entry.productionFrom && `produced ${entry.productionFrom} – ${entry.productionTo}`,
    entry.sameZone && "in the facility's bidding zone or Member State",
  ]
    .filter(Boolean)
    .join(', ')
}

function retry() {
  if (ledger.error.value) ledger.refetch()
  if (qualification.error.value) qualification.refetch()
}
</script>

<template>
  <div class="kpi-ledger">
    <div class="kl-head">
      <label class="kl-year">
        Reporting year
        <Select
          :model-value="year"
          :options="years"
          size="small"
          aria-label="Reporting year"
          @update:model-value="emit('update:year', $event)"
        />
      </label>
      <Button
        v-if="canManage"
        label="Add entry…"
        size="small"
        severity="secondary"
        outlined
        @click="edit(null)"
      />
      <span v-if="qualification.data.value" class="kl-note">
        Volumes in kWh, qualified under {{ qualification.data.value.setId }}, version
        {{ qualification.data.value.setVersion }}
      </span>
    </div>
    <p v-if="operationNote" class="kl-note">{{ operationNote }}</p>

    <section class="kl-block kpi-setup-table">
      <AppTable
        :columns="columns"
        :rows="rows"
        :loading="loading"
        :error="error"
        :row-class="() => 'kpi-setup-table__row'"
        resize-fit
        @row-click="canManage ? edit($event.entry) : showHistory($event.entry)"
        @retry="retry"
      >
        <template #cell="{ col, row }">
          <span v-if="col.id === 'actions'" class="kpi-setup-table__actions">
            <template v-if="canManage">
              <Button
                icon="pi pi-pencil"
                text
                size="small"
                severity="secondary"
                :aria-label="`Correct ${row.kind}`"
                title="Correct"
                @click.stop="edit(row.entry)"
              />
              <Button
                icon="pi pi-ban"
                text
                size="small"
                severity="secondary"
                :disabled="row.withdrawn"
                :aria-label="`Withdraw ${row.kind}`"
                title="Withdraw"
                @click.stop="withdraw(row.entry)"
              />
            </template>
            <Button
              icon="pi pi-history"
              text
              size="small"
              severity="secondary"
              :aria-label="`History of ${row.kind}`"
              title="History"
              @click.stop="showHistory(row.entry)"
            />
          </span>
          <div
            v-else
            class="kl-cell"
            :class="{ 'kpi-setup-table__missing': row.withdrawn }"
            :title="col.id === 'kind' ? row.details : undefined"
          >
            {{ row[col.field] }}
            <div v-if="col.id === 'kind'" class="kl-note kl-reference">{{ row.details }}</div>
          </div>
        </template>
        <template #empty>No entries for {{ year }}.</template>
      </AppTable>
    </section>

    <section v-if="volumes.length" class="kl-block">
      <h3 class="kl-title">Qualifying volumes in {{ year }}</h3>
      <AppTable :columns="VOLUME_COLUMNS" :rows="volumes" resize-fit />
    </section>

    <template v-if="canManage">
      <KpiLedgerEntryDialog
        v-model:visible="editVisible"
        :facility-id="facilityId"
        :entry="active"
        :year="year"
        @saved="onSaved"
      />
      <KpiLedgerWithdrawDialog
        v-model:visible="withdrawVisible"
        :facility-id="facilityId"
        :entry="active"
      />
    </template>
    <KpiVersionHistoryDialog
      v-model:visible="historyVisible"
      header="Ledger Entry History"
      :subject="subject"
      :versions="versions"
    >
      <template #summary="{ version }">
        {{ isWithdrawn(version) ? 'Withdrawn' : `${formatNumber(version.quantity)} kWh` }},
        {{ version.periodFrom }} – {{ version.periodTo }}
      </template>
      <template #details="{ version }">
        <p class="kl-details">{{ versionDetails(version) }}</p>
      </template>
    </KpiVersionHistoryDialog>
  </div>
</template>

<style src="./kpiSetupTable.css" scoped />

<style scoped>
.kpi-ledger,
.kl-block {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.5rem;
}

.kpi-ledger {
  gap: 1rem;
}

.kl-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.kl-year {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.kl-title {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.kl-note {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

/* A remark is a sentence, and says why an entry counts for less than expected. */
.kl-cell {
  white-space: normal;
}

.kl-reference {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kl-details {
  margin: 0;
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}
</style>
