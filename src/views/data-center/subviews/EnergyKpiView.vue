<script setup>
/**
 * Energy KPIs of a facility: the derived results, the gap map that explains what they lack, the
 * daily records, the ledger of contracted energy, the annual snapshots, and the metering profile,
 * declarations, proxies and model parameters the records are computed from. Section, period, selected slot, reporting
 * year of the ledger, open snapshot and what it is compared with live in the route query
 * (`section`, `period`, `from`, `to`, `slot`, `year`, `snapshot`, `compare`).
 */
import { computed, inject, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Menu from 'primevue/menu'
import AppLink from '@/components/common/AppLink.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import QueryErrorState from '@/components/common/QueryErrorState.vue'
import KpiComputation from '@/components/data-center/kpi/KpiComputation.vue'
import KpiDailyRecords from '@/components/data-center/kpi/KpiDailyRecords.vue'
import KpiDeclarations from '@/components/data-center/kpi/KpiDeclarations.vue'
import KpiGapMap from '@/components/data-center/kpi/KpiGapMap.vue'
import KpiLedger from '@/components/data-center/kpi/KpiLedger.vue'
import KpiMeteringProfile from '@/components/data-center/kpi/KpiMeteringProfile.vue'
import KpiModelParameters from '@/components/data-center/kpi/KpiModelParameters.vue'
import KpiPeriodSelect from '@/components/data-center/kpi/KpiPeriodSelect.vue'
import KpiProxies from '@/components/data-center/kpi/KpiProxies.vue'
import KpiResults from '@/components/data-center/kpi/KpiResults.vue'
import KpiSnapshotDetail from '@/components/data-center/kpi/KpiSnapshotDetail.vue'
import KpiSnapshots from '@/components/data-center/kpi/KpiSnapshots.vue'
import { isDemoDataCenterId } from '@/api/dataCenterApi'
import { hasObjectRight } from '@/auth/objectAccessRights'
import {
  useInvalidateKpi,
  useKpiCatalog,
  useKpiDailyRecords,
  useKpiGapMap,
  useKpiModelParameterSets,
  useKpiStatus,
  useKpiWindow,
} from '@/queries/useKpiQueries'
import { useObject } from '@/queries/useObjectQueries'
import { kpiText, periodFromQuery, periodRange, periodToQuery, toDay } from '@/utils/kpiDisplay'
import { objectTarget } from '@/utils/routeTargets'

const props = defineProps({
  /** Facility */
  object: { type: Object, required: true },
})

const SECTIONS = [
  { id: 'results', label: 'Results', hasPeriod: true },
  { id: 'gaps', label: 'Gap map', hasPeriod: true },
  { id: 'records', label: 'Daily records', hasPeriod: true },
  { id: 'ledger', label: 'Ledger' },
  { id: 'snapshots', label: 'Snapshots' },
  { id: 'setup', label: 'Setup' },
]

const route = useRoute()
const router = useRouter()

const isDemo = computed(() => isDemoDataCenterId(props.object.id))
/** Null for the demo facility, which the server does not have. */
const facilityId = computed(() => (isDemo.value ? null : props.object.id))

const { data: details } = useObject(facilityId)
const canManage = computed(() => hasObjectRight(details.value ?? props.object, 'MANAGE_KPI'))
const computation = ref(null)
const proxies = ref(null)
const modelParameters = ref(null)
const computeMenu = ref(null)
const COMPUTE_ITEMS = [
  { label: 'Compute missing days…', command: () => computation.value.open('missing') },
  { label: 'Recompute days…', command: () => computation.value.open('recompute') },
  { separator: true },
  { label: 'Rebuild mirrored metrics…', command: () => computation.value.rebuild() },
]

const section = computed(() =>
  SECTIONS.some((entry) => entry.id === route.query.section) ? route.query.section : 'results',
)
const hasPeriod = computed(() => SECTIONS.find((entry) => entry.id === section.value).hasPeriod)
const period = computed(() => periodFromQuery(route.query))
const range = computed(() => periodRange(period.value))

const ledgerYear = computed(() => {
  const { year } = route.query
  return /^(19|2\d)\d\d$/.test(year) ? Number(year) : new Date().getFullYear()
})

const positiveInteger = (text) => (/^[1-9]\d*$/.test(text) ? Number(text) : null)
const snapshotId = computed(() => positiveInteger(route.query.snapshot))
/** Null without a comparison, `'current'`, or the id of another snapshot. */
const comparedWith = computed(() => {
  const { compare } = route.query
  return compare === 'current' ? compare : positiveInteger(compare)
})

/** This view with parts of its query replaced. */
function viewTarget(query) {
  return { name: route.name, params: route.params, query: { ...route.query, ...query } }
}

const sectionTarget = (id) =>
  viewTarget({
    section: id === 'results' ? undefined : id,
    snapshot: undefined,
    compare: undefined,
  })
const slotTarget = (slot) => viewTarget({ section: 'gaps', slot })
/** The list of snapshots without an id. */
const snapshotTarget = (id, compare) => viewTarget({ snapshot: id, compare })
/** Records from a day to the end of its year, or to today. */
function recordsTarget(from) {
  const to = [`${from.slice(0, 4)}-12-31`, toDay(new Date())].sort()[0]
  return viewTarget({ section: 'records', ...periodToQuery({ preset: 'custom', from, to }) })
}

function setPeriod(value) {
  router.replace(viewTarget(periodToQuery(value)))
}

function setLedgerYear(year) {
  router.replace(viewTarget({ year }))
}

const status = useKpiStatus(facilityId)
const results = useKpiWindow(() => (section.value === 'results' ? facilityId.value : null), range)
const gaps = useKpiGapMap(() => (section.value === 'gaps' ? facilityId.value : null), range)
const records = useKpiDailyRecords(
  () => (section.value === 'records' ? facilityId.value : null),
  range,
)
const loading = computed(() => [results, gaps, records].some((query) => query.isFetching.value))

const { data: catalog } = useKpiCatalog()
const { data: parameterSets } = useKpiModelParameterSets(() =>
  section.value === 'setup' ? facilityId.value : null,
)
const declaresParameters = computed(() =>
  (catalog.value?.providers ?? []).some((provider) => provider.modelParameters?.length),
)
/** Sets stay listed after their provider is gone from the server. */
const hasModelParameters = computed(() => declaresParameters.value || !!parameterSets.value?.length)

const invalidate = useInvalidateKpi()
const refreshSignal = inject('viewRefreshSignal', null)
if (refreshSignal) {
  watch(refreshSignal, () => {
    if (!facilityId.value) return
    invalidate()
  })
}

const engine = computed(() => status.data.value ?? null)
const skipReason = computed(() => {
  if (!engine.value) return null
  return engine.value.skipReason ?? (engine.value.enabled ? null : 'ENGINE_DISABLED')
})
const settingsTarget = computed(() =>
  objectTarget(props.object, 'properties', { query: { section: 'facility' } }),
)

const engineFacts = computed(() => {
  const s = engine.value
  if (!s) return []
  return [
    {
      label: 'Provider',
      value: [s.providerId, s.methodVersion].filter(Boolean).join(' ') || 'none',
    },
    { label: 'Last computed day', value: s.lastComputedDay ?? 'none' },
    { label: 'Last settled day', value: s.lastSettledDay ?? 'none' },
    { label: 'Provisional days', value: s.provisionalDays },
  ]
})
</script>

<template>
  <div class="energy-kpi">
    <EmptyState
      v-if="isDemo"
      icon="pi pi-percentage"
      title="No KPIs for the demo facility"
      message="Energy KPIs are computed on the server, which does not have this facility."
    />

    <template v-else>
      <div class="ek-toolbar">
        <nav class="ek-sections" aria-label="Energy KPI sections">
          <AppLink
            v-for="entry in SECTIONS"
            :key="entry.id"
            :to="sectionTarget(entry.id)"
            class="ek-section"
            :class="{ 'ek-section--active': entry.id === section }"
            :aria-current="entry.id === section ? 'page' : undefined"
          >
            {{ entry.label }}
          </AppLink>
        </nav>
        <KpiPeriodSelect v-if="hasPeriod" :model-value="period" @update:model-value="setPeriod" />
        <i v-if="loading" class="pi pi-spin pi-spinner ek-muted" aria-hidden="true" />
        <template v-if="canManage">
          <Button
            label="Compute"
            icon="pi pi-angle-down"
            icon-pos="right"
            size="small"
            severity="secondary"
            outlined
            class="ek-compute"
            aria-haspopup="true"
            aria-controls="kpi-compute-menu"
            :disabled="computation?.running"
            @click="computeMenu.toggle($event)"
          />
          <Menu id="kpi-compute-menu" ref="computeMenu" :model="COMPUTE_ITEMS" popup />
        </template>
      </div>

      <KpiComputation ref="computation" :key="object.id" :facility-id="object.id" :range="range" />

      <div v-if="skipReason" class="ek-banner" role="status">
        <i class="pi pi-exclamation-triangle" aria-hidden="true" />
        <span :title="skipReason">{{ kpiText('skip', skipReason) }}</span>
        <AppLink v-if="skipReason === 'ENGINE_DISABLED'" :to="settingsTarget" class="ek-link">
          Select a provider
        </AppLink>
      </div>

      <QueryErrorState
        v-if="status.isError.value"
        :error="status.error.value"
        :retrying="status.isFetching.value"
        @retry="status.refetch()"
      />
      <dl v-else class="ek-facts">
        <div v-for="fact in engineFacts" :key="fact.label">
          <dt>{{ fact.label }}</dt>
          <dd>{{ fact.value }}</dd>
        </div>
      </dl>

      <KpiResults
        v-if="section === 'results'"
        :result="results.data.value ?? null"
        :error="results.error.value"
        :loading="results.isFetching.value"
        :slot-target="slotTarget"
        @retry="results.refetch()"
      />
      <KpiGapMap
        v-else-if="section === 'gaps'"
        :facility-id="object.id"
        :can-manage="canManage"
        :gap-map="gaps.data.value ?? null"
        :error="gaps.error.value"
        :loading="gaps.isFetching.value"
        :selected-slot="typeof route.query.slot === 'string' ? route.query.slot : null"
        :slot-target="slotTarget"
        :setup-target="sectionTarget('setup')"
        @retry="gaps.refetch()"
        @profile-changed="computation?.profileChanged($event)"
        @declaration-changed="computation?.declarationChanged($event)"
        @proxy-changed="computation?.proxyChanged($event)"
        @compute-missing="computation?.open('missing', $event)"
      />
      <KpiDailyRecords
        v-else-if="section === 'records'"
        :facility-id="object.id"
        :facility-name="object.name"
        :records="records.data.value ?? null"
        :error="records.error.value"
        :loading="records.isFetching.value"
        @retry="records.refetch()"
      />
      <KpiLedger
        v-else-if="section === 'ledger'"
        :facility-id="object.id"
        :can-manage="canManage"
        :year="ledgerYear"
        @update:year="setLedgerYear"
      />
      <KpiSnapshotDetail
        v-else-if="section === 'snapshots' && snapshotId"
        :facility-id="object.id"
        :snapshot-id="snapshotId"
        :compared-with="comparedWith"
        :snapshot-target="snapshotTarget"
      />
      <KpiSnapshots
        v-else-if="section === 'snapshots'"
        :facility-id="object.id"
        :can-manage="canManage"
        :snapshot-target="snapshotTarget"
        :records-target="recordsTarget"
      />
      <template v-else>
        <section class="ek-setup">
          <h3 class="ek-title">Metering profile</h3>
          <KpiMeteringProfile
            :facility-id="object.id"
            :can-manage="canManage"
            @changed="computation?.profileChanged($event)"
          />
        </section>
        <section class="ek-setup">
          <h3 class="ek-title">Declarations</h3>
          <KpiDeclarations
            :facility-id="object.id"
            :can-manage="canManage"
            @changed="computation?.declarationChanged($event)"
          />
        </section>
        <section class="ek-setup">
          <div class="ek-setup__head">
            <h3 class="ek-title">Proxies</h3>
            <Button
              v-if="canManage"
              label="Add proxy…"
              size="small"
              severity="secondary"
              outlined
              @click="proxies?.add()"
            />
          </div>
          <KpiProxies
            ref="proxies"
            :facility-id="object.id"
            :can-manage="canManage"
            @changed="computation?.proxyChanged($event)"
          />
        </section>
        <section v-if="hasModelParameters" class="ek-setup">
          <div class="ek-setup__head">
            <h3 class="ek-title">Model parameters</h3>
            <Button
              v-if="canManage && declaresParameters"
              label="Add model parameters…"
              size="small"
              severity="secondary"
              outlined
              @click="modelParameters?.add()"
            />
          </div>
          <KpiModelParameters
            ref="modelParameters"
            :facility="object"
            :can-manage="canManage"
            @changed="computation?.parametersChanged($event)"
          />
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.energy-kpi {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  height: 100%;
  overflow-y: auto;
  container-type: inline-size;
}

.energy-kpi > * {
  flex-shrink: 0;
}

.ek-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.ek-sections {
  display: inline-flex;
  padding: 0.2rem;
  border-radius: var(--p-border-radius-md);
  background: color-mix(in srgb, var(--p-text-color) 7%, var(--p-content-background));
}

.ek-section {
  padding: 0.3rem 0.75rem;
  border-radius: var(--p-border-radius-sm);
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.ek-section--active {
  background: var(--p-content-background);
  color: var(--p-text-color);
  font-weight: 600;
}

.ek-compute {
  margin-left: auto;
}

.ek-setup {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.5rem;
}

.ek-setup__head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.ek-title {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.ek-muted {
  color: var(--p-text-muted-color);
}

.ek-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: var(--p-border-radius-md);
  font-size: 0.875rem;
  background: var(--netxms-status-warning-bg);
  color: var(--netxms-status-warning-text);
}

.ek-link {
  text-decoration: underline;
}

.ek-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.5rem;
  margin: 0;
  font-size: 0.8125rem;
}

.ek-facts > div {
  display: inline-flex;
  gap: 0.375rem;
}

.ek-facts dt {
  color: var(--p-text-muted-color);
}

.ek-facts dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}
</style>
