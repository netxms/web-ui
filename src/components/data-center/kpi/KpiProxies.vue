<script setup>
/** Flows declared by the operator in place of a meter. Superseded versions are in the history. */
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import AppTable from '@/components/common/AppTable.vue'
import KpiProxyDialog from './KpiProxyDialog.vue'
import KpiProxyEndDialog from './KpiProxyEndDialog.vue'
import KpiVersionHistoryDialog from './KpiVersionHistoryDialog.vue'
import { useKpiCatalog, useKpiProxies } from '@/queries/useKpiQueries'
import {
  NO_VALUE,
  formatDailyQuantity,
  formatValidity,
  kpiText,
  slotLabel,
} from '@/utils/kpiDisplay'
import { proxyState, versionChain } from '@/utils/kpiSetup'

const props = defineProps({
  facilityId: { type: Number, required: true },
  canManage: { type: Boolean, default: false },
})

/** @event changed {{ from: string, to: string|null }} - days whose values depend on the change */
const emit = defineEmits(['changed'])

const catalog = useKpiCatalog()
const proxies = useKpiProxies(() => props.facilityId)

const error = computed(() => proxies.error.value ?? catalog.error.value)
const loading = computed(() => proxies.isLoading.value || catalog.isLoading.value)

const columns = computed(() => [
  { id: 'label', field: 'label', label: 'Quantity', width: 200 },
  { id: 'kind', field: 'kind', label: 'Kind', width: 80 },
  { id: 'amount', field: 'amount', label: 'Per day', width: 120 },
  { id: 'state', field: 'state', label: 'State', width: 90 },
  { id: 'validFrom', field: 'validFrom', label: 'First day', width: 105 },
  { id: 'validTo', field: 'validTo', label: 'Last day', width: 105 },
  { id: 'justification', field: 'justification', label: 'Justification', width: 260 },
  { id: 'actions', field: 'actions', label: '', width: props.canManage ? 130 : 60 },
])

const unitOf = (tag) => catalog.data.value?.slots.find((slot) => slot.tag === tag)?.unit

const STATE_ORDER = ['IN_FORCE', 'UPCOMING', 'ENDED']

const rows = computed(() =>
  (proxies.data.value ?? [])
    .filter((proxy) => !proxy.supersededBy)
    .map((proxy) => ({ proxy, state: proxyState(proxy) }))
    .sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state))
    .map(({ proxy, state }) => ({
      id: proxy.id,
      proxy,
      tag: proxy.slot,
      label: slotLabel(proxy.slot),
      kind: kpiText('proxyKind', proxy.kind),
      amount: formatDailyQuantity(proxy.dailyQuantity, unitOf(proxy.slot)),
      state: kpiText('proxyState', state),
      ended: state === 'ENDED',
      validFrom: proxy.validFrom,
      validTo: proxy.validTo ?? NO_VALUE,
      justification: proxy.justification,
    })),
)

const active = ref(null)
const editVisible = ref(false)
const endVisible = ref(false)
const historyVisible = ref(false)

const versions = computed(() =>
  active.value ? versionChain(proxies.data.value ?? [], active.value) : [],
)

function add() {
  active.value = null
  editVisible.value = true
}

function replace(row) {
  active.value = row.proxy
  editVisible.value = true
}

function end(row) {
  active.value = row.proxy
  endVisible.value = true
}

function showHistory(row) {
  active.value = row.proxy
  historyVisible.value = true
}

function onSaved(days) {
  if (days) emit('changed', days)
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
      @retry="error === catalog.error.value ? catalog.refetch() : proxies.refetch()"
    >
      <template #cell="{ col, row }">
        <span v-if="col.id === 'label'" :title="row.tag">{{ row.label }}</span>
        <span v-else-if="col.id === 'state'" :class="{ 'kpi-setup-table__missing': row.ended }">{{
          row.state
        }}</span>
        <span v-else-if="col.id === 'actions'" class="kpi-setup-table__actions">
          <template v-if="canManage">
            <Button
              icon="pi pi-pencil"
              text
              size="small"
              severity="secondary"
              :aria-label="`Replace proxy of ${row.label}`"
              title="Replace"
              @click.stop="replace(row)"
            />
            <Button
              icon="pi pi-stop-circle"
              text
              size="small"
              severity="secondary"
              :aria-label="`End proxy of ${row.label}`"
              title="End"
              @click.stop="end(row)"
            />
          </template>
          <Button
            icon="pi pi-history"
            text
            size="small"
            severity="secondary"
            :aria-label="`History of proxy of ${row.label}`"
            title="History"
            @click.stop="showHistory(row)"
          />
        </span>
        <template v-else>{{ row[col.field] }}</template>
      </template>
      <template #empty>No proxies declared.</template>
    </AppTable>

    <template v-if="canManage">
      <KpiProxyDialog
        v-model:visible="editVisible"
        :facility-id="facilityId"
        :proxy="active"
        @saved="onSaved"
      />
      <KpiProxyEndDialog
        v-model:visible="endVisible"
        :facility-id="facilityId"
        :proxy="active"
        @saved="onSaved"
      />
    </template>
    <KpiVersionHistoryDialog
      v-model:visible="historyVisible"
      header="Proxy History"
      :subject="
        active
          ? `${slotLabel(active.slot)}, ${kpiText('proxyKind', active.kind).toLowerCase()}`
          : ''
      "
      :versions="versions"
    >
      <template #summary="{ version }">
        {{ formatDailyQuantity(version.dailyQuantity, unitOf(version.slot)) }} per day,
        {{ formatValidity(version) }}
      </template>
    </KpiVersionHistoryDialog>
  </div>
</template>

<style src="./kpiSetupTable.css" scoped />
