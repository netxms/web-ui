<script setup>
/** What the KPI computation lacks in a period: a summary first, then slots, days and data points. */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import SelectButton from 'primevue/selectbutton'
import AppLink from '@/components/common/AppLink.vue'
import AppTable from '@/components/common/AppTable.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import StatusIcon from '@/components/common/StatusIcon.vue'
import KpiDayFindings from './KpiDayFindings.vue'
import KpiDeclarationDialog from './KpiDeclarationDialog.vue'
import KpiProfileDialog from './KpiProfileDialog.vue'
import KpiProxyDialog from './KpiProxyDialog.vue'
import KpiQuality from './KpiQuality.vue'
import KpiQueryError from './KpiQueryError.vue'
import { useKpiCatalog, useKpiDeclarations } from '@/queries/useKpiQueries'
import { bindingEnds } from '@/utils/kpiBindings'
import {
  COMPONENTS,
  NO_VALUE,
  formatDailyQuantity,
  formatLevel,
  formatValidity,
  gapSummary,
  hasDayProblem,
  kpiText,
  parameterObjectText,
  slotLabel,
  unitText,
} from '@/utils/kpiDisplay'

const props = defineProps({
  facilityId: { type: Number, required: true },
  /** Offers the dialogs that close a gap */
  canManage: { type: Boolean, default: false },
  /** The server's gap map; null while not read */
  gapMap: { type: Object, default: null },
  error: { type: [Object, Error], default: null },
  loading: { type: Boolean, default: false },
  /** Slot tag from the URL */
  selectedSlot: { type: String, default: null },
  /** @type {import('vue').PropType<(slot: string) => object>} */
  slotTarget: { type: Function, required: true },
  /** Route of the setup, where model parameters are entered */
  setupTarget: { type: Object, required: true },
})

/**
 * @event profile-changed {string} - slot tag
 * @event declaration-changed {{ key: string, value: string, previous: string|null }}
 * @event proxy-changed {{ from: string, to: string|null }} - days
 * @event compute-missing {{ from: string, to: string }} - days to offer
 */
const emit = defineEmits([
  'retry',
  'profile-changed',
  'declaration-changed',
  'proxy-changed',
  'compute-missing',
])

const router = useRouter()

const summary = computed(() => gapSummary(props.gapMap))
const isComplete = computed(
  () =>
    !summary.value.slots.length &&
    !summary.value.declarations.length &&
    !summary.value.parameters.length &&
    !summary.value.daysLacking,
)

const SLOT_COLUMNS = [
  { id: 'label', field: 'label', label: 'Quantity', width: 230 },
  { id: 'state', field: 'state', label: 'State', width: 110 },
  { id: 'level', field: 'level', label: 'Summing level', width: 190 },
  { id: 'meters', field: 'meters', label: 'Meters', width: 120 },
  { id: 'rejected', field: 'rejected', label: 'Rejected', width: 90 },
  { id: 'proxies', field: 'proxies', label: 'Proxies', width: 90 },
]

const problemTags = computed(() => new Set(summary.value.slots.map((slot) => slot.tag)))

function slotState(slot) {
  if (slot.retired) return 'Retired'
  if (slot.deferred) return 'Not supported yet'
  if (slot.context) return slot.requiredByProvider ? 'Provider input' : 'Not used'
  return kpiText('slotState', slot.effective?.state)
}

const slotRows = computed(() =>
  props.gapMap.slots.map((slot) => {
    const expected = slot.effective?.expectedBindings
    const level = formatLevel(slot.effective?.summingLevel)
    return {
      id: slot.tag,
      label: slotLabel(slot.tag),
      state: slotState(slot),
      level: level && !slot.effective.summingLevelDeclared ? `${level}, by default` : level,
      meters: expected ? `${slot.primaryBindings} of ${expected}` : String(slot.primaryBindings),
      rejected: slot.rejected.length || '',
      proxies: slot.proxies.length || '',
      problem: problemTags.value.has(slot.tag),
    }
  }),
)

const slot = computed(() => {
  const slots = props.gapMap.slots
  return (
    slots.find((s) => s.tag === props.selectedSlot) ??
    slots.find((s) => problemTags.value.has(s.tag)) ??
    slots[0] ??
    null
  )
})
const problemsOfSlot = computed(
  () => summary.value.slots.find((s) => s.tag === slot.value?.tag)?.problems ?? [],
)

const profileVisible = ref(false)
const canEditSlot = computed(
  () =>
    props.canManage &&
    !!slot.value &&
    !slot.value.retired &&
    !slot.value.deferred &&
    !slot.value.context,
)

const proxyVisible = ref(false)
const lacksProxy = computed(
  () =>
    canEditSlot.value && slot.value.effective?.state === 'PROXIED' && !slot.value.proxies.length,
)

const { data: catalog } = useKpiCatalog()
const { data: declarations } = useKpiDeclarations(() =>
  props.canManage && props.gapMap?.missingDeclarations?.length ? props.facilityId : null,
)
const declaredKey = ref(null)
const declarationVisible = ref(false)
const declarationDefinition = computed(
  () => catalog.value?.declarationKeys?.find((d) => d.key === declaredKey.value) ?? null,
)
const declarationRecords = computed(() =>
  (declarations.value ?? []).filter((record) => record.key === declaredKey.value),
)

function declare(key) {
  declaredKey.value = key
  declarationVisible.value = true
}

const slotDetail = ref(null)

/** A slot named in the URL was asked for by a link, whose click left its details out of sight. */
async function revealSlot() {
  if (!props.selectedSlot || !props.gapMap) return
  await nextTick()
  slotDetail.value?.scrollIntoView({ block: 'nearest' })
}
onMounted(revealSlot)
watch(() => props.selectedSlot, revealSlot)
watch(() => !!props.gapMap, revealSlot)

const slotRowTarget = (row) => props.slotTarget(row.id)
const slotRowClass = (row) => ({ 'kg-row--selected': row.id === slot.value?.tag })

function openSlot(row) {
  router.push(props.slotTarget(row.id))
}

const BINDING_COLUMNS = [
  { id: 'dci', field: 'dci', label: 'Metric', width: 220 },
  { id: 'owner', field: 'owner', label: 'Collected on', width: 170 },
  { id: 'boundTo', field: 'boundTo', label: 'Counts for', width: 170 },
  { id: 'role', field: 'role', label: 'Role', width: 110 },
  { id: 'samples', field: 'samples', label: 'Samples / expected', width: 150 },
  { id: 'warnings', field: 'warnings', label: 'Warnings', width: 200 },
]
const REJECTED_COLUMNS = [
  { id: 'dci', field: 'dci', label: 'Metric', width: 120 },
  { id: 'tag', field: 'tag', label: 'Tag', width: 150 },
  { id: 'owner', field: 'owner', label: 'Collected on', width: 170 },
  { id: 'boundTo', field: 'boundTo', label: 'Counts for', width: 170 },
  { id: 'reason', field: 'reason', label: 'Reason', width: 380 },
]
const PROXY_COLUMNS = [
  { id: 'kind', field: 'kind', label: 'Kind', width: 90 },
  { id: 'effect', field: 'effect', label: 'Per day', width: 130 },
  { id: 'valid', field: 'valid', label: 'Valid', width: 200 },
  { id: 'days', field: 'days', label: 'Days in force', width: 110 },
  { id: 'justification', field: 'justification', label: 'Justification', width: 340 },
]

function samplesText(samples) {
  if (!samples) return NO_VALUE
  const count = (n) => (n == null ? '?' : n.toLocaleString())
  return `${count(samples.observed)} / ${count(samples.expected)}`
}

const bindingRows = computed(() =>
  (slot.value?.bindings ?? []).map((b) => ({
    id: b.dciId,
    ...bindingEnds(b),
    role: b.role === 'PRIMARY' ? 'Counted' : 'Not counted',
    samples: samplesText(b.samples),
    warnings: (b.warnings ?? []).map((w) => kpiText('warning', w)).join(', '),
  })),
)
const rejectedRows = computed(() =>
  (slot.value?.rejected ?? []).map((b) => ({
    id: b.dciId,
    ...bindingEnds(b),
    tag: b.systemTag,
    reason: kpiText('rejection', b.reason),
    code: b.reason,
  })),
)
const proxyRows = computed(() =>
  (slot.value?.proxies ?? []).map((p) => ({
    id: p.id,
    kind: kpiText('proxyKind', p.kind),
    effect: formatDailyQuantity(p.dailyEffect, slot.value.unit),
    valid: formatValidity(p),
    days: p.daysInForce,
    justification: p.justification,
  })),
)

const PARAMETER_COLUMNS = [
  { id: 'name', field: 'name', label: 'Parameter', width: 150 },
  { id: 'object', field: 'object', label: 'Object', width: 170 },
  { id: 'value', field: 'value', label: 'Value', width: 130 },
  { id: 'effectiveFrom', field: 'effectiveFrom', label: 'First day', width: 105 },
  { id: 'description', field: 'description', label: 'Description', width: 340 },
]
/** A row for each value, and one for a parameter that has none. */
const parameterRows = computed(() =>
  (props.gapMap?.modelParameters ?? []).flatMap(({ name, unit, description, values }) => {
    if (!values.length) return [{ id: name, name, value: 'No value', description, missing: true }]
    return values.map((v) => ({
      id: `${name}/${v.objectId ?? ''}`,
      name,
      object: parameterObjectText(v),
      value: `${v.value} ${unitText(unit)}`.trim(),
      effectiveFrom: v.effectiveFrom,
      description,
    }))
  }),
)

const DAY_FILTERS = [
  { value: false, label: 'With problems' },
  { value: true, label: 'All' },
]
const showAllDays = ref(false)
const selectedDay = ref(null)

const DAY_COLUMNS = [
  { id: 'day', field: 'day', label: 'Day', width: 110 },
  { id: 'state', field: 'state', label: 'State', width: 110 },
  ...COMPONENTS.map(({ id, short }) => ({ id, field: id, label: short, width: 105 })),
]
const COMPONENT_IDS = new Set(COMPONENTS.map((c) => c.id))

const dayRows = computed(() =>
  props.gapMap.days
    .filter((day) => showAllDays.value || hasDayProblem(day, props.gapMap.engine?.clipDay))
    .map((day) => ({
      id: day.day,
      day: day.day,
      state: day.state ? kpiText('dayState', day.state) : 'No record',
      ...day.components,
    }))
    .toReversed(),
)

const dayRowClass = (row) => ({
  'kg-row--clickable': true,
  'kg-row--selected': row.id === selectedDay.value,
})

const days = ref(null)
const findings = ref(null)

async function toggleDay(row) {
  selectedDay.value = selectedDay.value === row.id ? null : row.id
  await nextTick()
  findings.value?.scrollIntoView({ block: 'nearest' })
}

const POINT_COLUMNS = [
  { id: 'id', field: 'id', label: 'Data point', width: 150 },
  { id: 'source', field: 'source', label: 'Comes from', width: 380 },
  { id: 'satisfied', field: 'satisfied', label: 'Source available', width: 140 },
]

const pointRows = computed(() =>
  (props.gapMap.definitionSet?.dataPoints ?? []).map((p) => ({
    id: p.id,
    source: p.slot
      ? [p.slot, p.deductedSlot].filter(Boolean).map(slotLabel).join(' less ')
      : `Ledger: ${kpiText('ledgerKind', p.ledger)}`,
    satisfied: p.satisfied ? 'Yes' : p.slot ? 'No' : 'No entries',
    missing: !p.satisfied && !!p.slot,
  })),
)
</script>

<template>
  <KpiQueryError v-if="error" :error="error" :retrying="loading" @retry="$emit('retry')" />
  <LoadingState v-else-if="!gapMap" />

  <div v-else class="kpi-gap-map">
    <p class="kg-period">{{ gapMap.firstDay }} – {{ gapMap.lastDay }}</p>

    <section class="kg-block" aria-labelledby="kg-attention">
      <h3 id="kg-attention" class="kg-title">Needs attention</h3>
      <p v-if="isComplete" class="kg-complete">
        <StatusIcon :status="0" />
        Nothing missing.
      </p>
      <ul v-else class="kg-attention">
        <li v-for="entry in summary.slots" :key="entry.tag">
          <AppLink :to="slotTarget(entry.tag)" class="kg-link kg-attention__name">
            {{ slotLabel(entry.tag) }}
          </AppLink>
          <span>
            <span
              v-for="problem in entry.problems"
              :key="problem.text"
              :title="problem.code"
              class="kg-line"
              >{{ problem.text }}
            </span>
          </span>
        </li>
        <li v-if="summary.declarations.length">
          <span class="kg-attention__name">Declarations</span>
          <span v-if="!canManage">
            Not declared:
            {{ summary.declarations.map((key) => kpiText('declaration', key)).join(', ') }}
          </span>
          <span v-else>
            Not declared:
            <span v-for="key in summary.declarations" :key="key" class="kg-declaration">
              {{ kpiText('declaration', key) }}
              <Button
                label="Declare…"
                size="small"
                text
                :disabled="!declarations"
                :aria-label="`Declare ${kpiText('declaration', key)}`"
                @click="declare(key)"
              />
            </span>
          </span>
        </li>
        <li v-if="summary.parameters.length">
          <AppLink :to="setupTarget" class="kg-link kg-attention__name">Model parameters</AppLink>
          <span>No value: {{ summary.parameters.join(', ') }}</span>
        </li>
        <li v-if="summary.daysLacking">
          <a
            href="#kg-days"
            class="kg-link kg-attention__name"
            @click.prevent="days?.scrollIntoView()"
          >
            Days
          </a>
          <span>
            {{ summary.daysLacking }} of {{ summary.daysTotal }} days have missing inputs or no
            record.
            <Button
              v-if="canManage && summary.daysWithoutRecord"
              label="Compute missing days…"
              size="small"
              text
              @click="emit('compute-missing', { from: gapMap.firstDay, to: gapMap.lastDay })"
            />
          </span>
        </li>
      </ul>
    </section>

    <section class="kg-block">
      <h3 class="kg-title">Quantities</h3>
      <AppTable
        :columns="SLOT_COLUMNS"
        :rows="slotRows"
        :row-class="slotRowClass"
        :target-for="slotRowTarget"
        resize-fit
        @row-click="openSlot"
      >
        <template #cell="{ col, row }">
          <span v-if="col.id === 'label'" class="kg-slot" :title="row.id">
            <StatusIcon v-if="row.problem" :status="1" />
            {{ row.label }}
          </span>
          <template v-else>{{ row[col.field] }}</template>
        </template>
      </AppTable>
    </section>

    <section v-if="slot" ref="slotDetail" class="kg-block kg-detail" aria-labelledby="kg-slot">
      <div class="kg-head">
        <h3 id="kg-slot" class="kg-detail__title">
          {{ slotLabel(slot.tag) }} <code>{{ slot.tag }}</code>
        </h3>
        <Button
          v-if="canEditSlot"
          label="Edit profile…"
          size="small"
          severity="secondary"
          outlined
          @click="profileVisible = true"
        />
        <Button
          v-if="lacksProxy"
          label="Add proxy…"
          size="small"
          severity="secondary"
          outlined
          @click="proxyVisible = true"
        />
      </div>
      <p
        v-for="problem in problemsOfSlot"
        :key="problem.text"
        :title="problem.code"
        class="kg-problem"
      >
        {{ problem.text }}
      </p>

      <p v-if="!bindingRows.length" class="kg-muted">No meters.</p>
      <AppTable v-else :columns="BINDING_COLUMNS" :rows="bindingRows" resize-fit>
        <template #cell="{ col, row }">
          <template v-if="['dci', 'owner', 'boundTo'].includes(col.id)">
            <AppLink v-if="row[col.id].target" :to="row[col.id].target" class="kg-link">
              {{ row[col.id].text }}
            </AppLink>
            <template v-else>{{ row[col.id].text }}</template>
          </template>
          <template v-else>{{ row[col.field] }}</template>
        </template>
      </AppTable>

      <template v-if="rejectedRows.length">
        <h4 class="kg-subtitle">Rejected meters</h4>
        <AppTable :columns="REJECTED_COLUMNS" :rows="rejectedRows" resize-fit>
          <template #cell="{ col, row }">
            <template v-if="['dci', 'owner', 'boundTo'].includes(col.id)">
              <AppLink v-if="row[col.id].target" :to="row[col.id].target" class="kg-link">
                {{ row[col.id].text }}
              </AppLink>
              <template v-else>{{ row[col.id].text }}</template>
            </template>
            <span v-else-if="col.id === 'reason'" :title="row.code">{{ row.reason }}</span>
            <template v-else>{{ row[col.field] }}</template>
          </template>
        </AppTable>
      </template>

      <template v-if="proxyRows.length">
        <h4 class="kg-subtitle">Proxies in force</h4>
        <AppTable :columns="PROXY_COLUMNS" :rows="proxyRows" resize-fit />
      </template>
    </section>

    <section v-if="parameterRows.length" class="kg-block">
      <h3 class="kg-title">Model parameters on {{ gapMap.lastDay }}</h3>
      <AppTable :columns="PARAMETER_COLUMNS" :rows="parameterRows" resize-fit>
        <template #cell="{ col, row }">
          <span v-if="col.id === 'name'" class="kg-slot">
            <StatusIcon v-if="row.missing" :status="1" />
            {{ row.name }}
          </span>
          <template v-else>{{ row[col.field] }}</template>
        </template>
      </AppTable>
    </section>

    <section id="kg-days" ref="days" class="kg-block">
      <div class="kg-head">
        <h3 class="kg-title">Days</h3>
        <SelectButton
          v-model="showAllDays"
          :options="DAY_FILTERS"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          size="small"
          aria-label="Days shown"
        />
      </div>
      <AppTable
        :columns="DAY_COLUMNS"
        :rows="dayRows"
        :row-class="dayRowClass"
        :page-size="25"
        resize-fit
        @row-click="toggleDay"
      >
        <template #cell="{ col, row }">
          <KpiQuality v-if="COMPONENT_IDS.has(col.id)" :quality="row[col.id] ?? null" />
          <template v-else>{{ row[col.field] }}</template>
        </template>
        <template #empty>No day with problems in this period.</template>
      </AppTable>
      <div v-if="selectedDay" ref="findings" class="kg-block">
        <h4 class="kg-subtitle">Findings of {{ selectedDay }}</h4>
        <KpiDayFindings :gap-map="gapMap" :day="selectedDay" />
      </div>
      <p v-else-if="dayRows.length" class="kg-muted">Select a day to see its findings.</p>
    </section>

    <section class="kg-block">
      <h3 class="kg-title">
        Required data points, {{ gapMap.definitionSet.setId }} version
        {{ gapMap.definitionSet.setVersion }}
      </h3>
      <AppTable :columns="POINT_COLUMNS" :rows="pointRows" resize-fit>
        <template #cell="{ col, row }">
          <span v-if="col.id === 'satisfied'" class="kg-slot">
            <StatusIcon v-if="row.missing" :status="1" />
            {{ row.satisfied }}
          </span>
          <template v-else>{{ row[col.field] }}</template>
        </template>
      </AppTable>
    </section>

    <template v-if="canManage">
      <KpiProfileDialog
        v-model:visible="profileVisible"
        :facility-id="facilityId"
        :slot-tag="slot?.tag"
        :record="slot?.profile"
        :found-meters="slot?.bindings.length"
        @saved="emit('profile-changed', $event)"
      />
      <KpiDeclarationDialog
        v-model:visible="declarationVisible"
        :facility-id="facilityId"
        :definition="declarationDefinition"
        :records="declarationRecords"
        :suggested-day="gapMap.firstDay"
        @saved="emit('declaration-changed', $event)"
      />
      <KpiProxyDialog
        v-model:visible="proxyVisible"
        :facility-id="facilityId"
        :slot-tag="slot?.tag"
        :suggested-day="gapMap.firstDay"
        @saved="$event && emit('proxy-changed', $event)"
      />
    </template>
  </div>
</template>

<style scoped>
.kpi-gap-map {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.kg-period {
  margin: 0;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.kg-muted {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.kg-block {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.5rem;
}

.kg-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.kg-title {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.kg-subtitle {
  margin: 0.25rem 0 0;
  font-size: 0.8125rem;
  font-weight: 600;
}

.kg-complete {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.875rem;
}

.kg-attention {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  background: var(--p-content-background);
  font-size: 0.875rem;
}

.kg-attention li {
  display: grid;
  grid-template-columns: 14rem minmax(0, 1fr);
  align-items: baseline;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--p-content-border-color);
}

.kg-attention li:last-child {
  border-bottom: 0;
}

.kg-attention__name {
  font-weight: 600;
}

.kg-line {
  display: block;
}

.kg-link {
  color: var(--p-primary-color);
  text-decoration: none;
}

.kg-link:hover {
  text-decoration: underline;
}

.kg-slot {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}

.kg-detail {
  padding: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
}

.kg-declaration {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.kg-detail__title {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
}

.kg-detail__title code {
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--p-text-muted-color);
}

.kg-problem {
  margin: 0;
  font-size: 0.875rem;
}

.kpi-gap-map :deep(.kg-row--clickable) {
  cursor: pointer;
}

.kpi-gap-map :deep(.kg-row--selected) {
  background: var(--p-highlight-background);
}

@container (max-width: 640px) {
  .kg-attention li {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
  }
}
</style>
