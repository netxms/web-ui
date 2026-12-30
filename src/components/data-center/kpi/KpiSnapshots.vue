<script setup>
/** Reporting years of a facility with the state of their annual snapshots. */
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import AppLink from '@/components/common/AppLink.vue'
import AppTable from '@/components/common/AppTable.vue'
import KpiSnapshotFreezeDialog from './KpiSnapshotFreezeDialog.vue'
import KpiSnapshotHistoryDialog from './KpiSnapshotHistoryDialog.vue'
import { useKpiSnapshots } from '@/queries/useKpiQueries'
import { useUserDirectory } from '@/queries/useUserQueries'
import {
  YEAR_STATE_TEXT,
  definitionSetText,
  frozenByText,
  snapshotYears,
} from '@/utils/kpiSnapshots'
import { formatDateTime } from '@/utils/timeFormat'

const props = defineProps({
  facilityId: { type: Number, required: true },
  canManage: { type: Boolean, default: false },
  /** @type {import('vue').PropType<(id: number) => object>} */
  snapshotTarget: { type: Function, required: true },
  /** @type {import('vue').PropType<(from: string) => object>} */
  recordsTarget: { type: Function, required: true },
})

const { data, error, isLoading, refetch } = useKpiSnapshots(() => props.facilityId)
const { users } = useUserDirectory()

const columns = computed(() => [
  { id: 'year', field: 'year', label: 'Year', width: 70 },
  { id: 'state', field: 'stateText', label: 'State', width: 190 },
  { id: 'version', field: 'version', label: 'Version', width: 75 },
  { id: 'frozen', field: 'frozen', label: 'Frozen', width: 220 },
  { id: 'definitionSet', field: 'definitionSet', label: 'Definition set', width: 165 },
  { id: 'actions', field: 'actions', label: '', width: props.canManage ? 220 : 60 },
])

const rows = computed(() =>
  snapshotYears(data.value).map((year) => ({
    ...year,
    id: year.year,
    stateText: YEAR_STATE_TEXT[year.state],
    version: year.latest?.version ?? '',
    frozen: year.latest
      ? `${formatDateTime(year.latest.frozenAt)} ${frozenByText(year.latest.frozenBy, users.value)}`
      : '',
    definitionSet: year.latest ? definitionSetText(year.latest) : '',
  })),
)

const rowTarget = (row) => (row.latest ? props.snapshotTarget(row.latest.id) : null)
const rowClass = (row) => (row.latest ? 'kpi-setup-table__row' : '')

const active = ref(null)
const freezeVisible = ref(false)
const historyVisible = ref(false)

function freeze(row) {
  active.value = row
  freezeVisible.value = true
}

function showHistory(row) {
  active.value = row
  historyVisible.value = true
}
</script>

<template>
  <div class="kpi-snapshots kpi-setup-table">
    <AppTable
      :columns="columns"
      :rows="rows"
      :loading="isLoading"
      :error="error"
      :row-class="rowClass"
      :target-for="rowTarget"
      resize-fit
      @retry="refetch()"
    >
      <template #cell="{ col, row }">
        <AppLink v-if="col.id === 'year' && row.latest" :to="rowTarget(row)" class="ks-link">
          {{ row.year }}
        </AppLink>
        <div v-else-if="col.id === 'state'" class="ks-state">
          <span :class="{ 'ks-outdated': row.state === 'OUTDATED' }">{{ row.stateText }}</span>
          <div v-if="row.state === 'NOT_READY'" class="ks-note">
            Not settled from
            <AppLink :to="recordsTarget(row.firstUnsettledDay)" class="ks-link" @click.stop>
              {{ row.firstUnsettledDay }}
            </AppLink>
          </div>
          <div v-else-if="row.state === 'OUTDATED'" class="ks-note">Data changed afterwards</div>
        </div>
        <span v-else-if="col.id === 'actions'" class="kpi-setup-table__actions">
          <Button
            v-if="canManage && row.freezable"
            :label="row.latest ? 'Freeze new version…' : 'Freeze…'"
            icon="pi pi-lock"
            :title="row.latest ? 'Freeze new version' : 'Freeze'"
            class="ks-freeze"
            text
            size="small"
            severity="secondary"
            :aria-label="row.latest ? `Freeze new version of ${row.year}` : `Freeze ${row.year}`"
            @click.stop="freeze(row)"
          />
          <Button
            v-if="row.latest"
            icon="pi pi-history"
            text
            size="small"
            severity="secondary"
            :aria-label="`Versions of ${row.year}`"
            title="Versions"
            @click.stop="showHistory(row)"
          />
        </span>
        <span v-else class="ks-text">{{ row[col.field] }}</span>
      </template>
      <template #empty>No daily records yet.</template>
    </AppTable>

    <KpiSnapshotFreezeDialog
      v-if="canManage"
      v-model:visible="freezeVisible"
      :facility-id="facilityId"
      :year="active?.year ?? null"
      :current-version="active?.latest?.version ?? null"
    />
    <KpiSnapshotHistoryDialog
      v-model:visible="historyVisible"
      :year="active?.year ?? null"
      :versions="active?.versions ?? []"
      :snapshot-target="snapshotTarget"
    />
  </div>
</template>

<style src="./kpiSetupTable.css" scoped />

<style scoped>
.ks-state,
.ks-text {
  white-space: normal;
}

.ks-outdated {
  color: var(--netxms-status-warning-text);
}

.ks-note {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.ks-link {
  white-space: nowrap;
  color: var(--p-primary-color);
}

.ks-link:hover {
  text-decoration: underline;
}

@container (max-width: 1000px) {
  .ks-freeze :deep(.p-button-label) {
    display: none;
  }
}
</style>
