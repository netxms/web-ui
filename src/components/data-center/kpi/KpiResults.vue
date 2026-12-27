<script setup>
/** KPIs derived for a period, and the totals, emissions and ledger entries they come from. */
import { computed } from 'vue'
import { Droplet, Factory, Gauge, Leaf, Recycle, Sprout } from 'lucide-vue-next'
import AppLink from '@/components/common/AppLink.vue'
import AppTable from '@/components/common/AppTable.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import FigureTile from '@/components/data-center/FigureTile.vue'
import KpiQuality from './KpiQuality.vue'
import KpiQueryError from './KpiQueryError.vue'
import { useKpiCatalog } from '@/queries/useKpiQueries'
import {
  COMPONENTS,
  EIT_BASIS_LABELS,
  NO_VALUE,
  formatBounds,
  formatEmissionFactors,
  formatNumber,
  formatRatingClass,
  formatShare,
  kpiText,
} from '@/utils/kpiDisplay'

const props = defineProps({
  /** The server's KPI window; null while not read */
  result: { type: Object, default: null },
  error: { type: [Object, Error], default: null },
  loading: { type: Boolean, default: false },
  /** @type {import('vue').PropType<(slot: string) => object>} */
  slotTarget: { type: Function, required: true },
})

defineEmits(['retry'])

const { data: catalog } = useKpiCatalog()

const KPIS = [
  {
    id: 'PUE',
    icon: Gauge,
    tone: 'power',
    info: 'Power usage effectiveness: facility energy per IT energy.',
  },
  {
    id: 'WUE',
    icon: Droplet,
    tone: 'water',
    info: 'Water usage effectiveness: freshwater intake per IT energy.',
  },
  {
    id: 'ERF',
    icon: Recycle,
    tone: 'cooling',
    info: 'Energy reuse factor: share of the facility energy that is reused.',
  },
  {
    id: 'REF',
    icon: Leaf,
    tone: 'power',
    info: 'Renewable energy factor: share of the facility energy from renewable sources.',
  },
  {
    id: 'LEEF',
    icon: Sprout,
    tone: 'power',
    info: 'Low-emission energy factor: share of the facility energy from renewable and nuclear sources.',
  },
]

/** Liters when the definition set scales m³ by a thousand. */
const wueUnit = computed(() => {
  const set = catalog.value?.definitionSets?.find((s) => s.id === props.result?.setId)
  const scale = set?.parameters?.wueUnitScale
  return { 1: 'm³/kWh', 1000: 'L/kWh' }[scale] ?? ''
})

function figure(value, extra) {
  return {
    value: value?.value == null ? NO_VALUE : formatNumber(value.value, 3),
    bounds: formatBounds(value ?? {}, 3),
    reason: kpiText('undefinedValue', value?.undefined),
    ...extra,
  }
}

const figures = computed(() => {
  const w = props.result
  const rating = w.classApplicable ? { PUE: w.pueClass, WUE: w.wueClass } : {}
  return [
    ...KPIS.map((kpi) =>
      figure(w.kpis?.[kpi.id], {
        ...kpi,
        unit: kpi.id === 'WUE' ? wueUnit.value : '',
        rating: formatRatingClass(rating[kpi.id]),
      }),
    ),
    figure(w.carbon?.cue, {
      id: 'CUE',
      icon: Factory,
      tone: 'water',
      unit: 'kgCO₂eq/kWh',
      rating: '',
      info: 'Carbon usage effectiveness: location-based emissions per IT energy.',
    }),
  ]
})

const warnings = computed(() => {
  const w = props.result
  return [
    // Without any IT energy there is no basis to judge.
    w.nonConformantBasis &&
      w.eitBasis?.lowest != null &&
      'IT energy is not measured at a conformant basis for the whole period.',
    w.negativeOnSiteRenewable &&
      'On-site adjustments in the ledger deduct more than the on-site renewable generation of the period.',
    w.carbon?.negativeGridEnergy &&
      'On at least one day, on-site generation and heat upgrade exceed the gross energy supply; the grid energy of such a day is taken as zero.',
  ].filter(Boolean)
})

const slotOfComponent = computed(
  () =>
    new Map(
      (catalog.value?.slots ?? []).filter((s) => s.component).map((s) => [s.component, s.tag]),
    ),
)

const COMPONENT_COLUMNS = [
  { id: 'label', field: 'label', label: 'Component', width: 220 },
  { id: 'value', field: 'value', label: 'Total', width: 150 },
  { id: 'quality', field: 'quality', label: 'Quality', width: 110 },
  { id: 'bounds', field: 'bounds', label: 'Bounds', width: 190 },
  { id: 'completeness', field: 'completeness', label: 'Completeness', width: 110 },
  { id: 'missing', field: 'missing', label: 'Missing days', width: 160 },
]

const componentRows = computed(() =>
  COMPONENTS.filter(({ id }) => props.result.components?.[id]).map(({ id, label, water }) => {
    const total = props.result.components[id]
    const digits = water ? 3 : 1
    return {
      id,
      label,
      value:
        total.value == null
          ? NO_VALUE
          : `${formatNumber(total.value, digits)} ${water ? 'm³' : 'kWh'}`,
      quality: total.quality,
      bounds: formatBounds(total, digits),
      completeness: formatShare(total.completeness),
      daysMissing: total.daysMissing,
      missing: total.daysMissing
        ? `${total.daysMissing} of ${total.daysTotal} days missing`
        : 'none',
      slot: slotOfComponent.value.get(id) ?? null,
    }
  }),
)

const basisText = computed(() => {
  const basis = props.result.eitBasis
  if (basis?.lowest == null) return ''
  return basis.shares
    .map((share, i) => ({ share, label: EIT_BASIS_LABELS[i] }))
    .filter(({ share }) => share > 0)
    .map(({ share, label }) => `${label} ${formatShare(share)}`)
    .join(', ')
})

function emissionText(value) {
  if (value?.value == null) return kpiText('undefinedValue', value?.undefined) || NO_VALUE
  return `${formatNumber(value.value)} kgCO₂eq`
}

const carbonRows = computed(() => {
  const c = props.result.carbon
  if (!c) return []
  const factor = (periods) => {
    const text = formatEmissionFactors(periods)
    return text ? `${text} gCO₂eq/kWh` : 'no factor declared'
  }
  return [
    { label: 'Total', value: emissionText(c.emissions), note: c.factorBasis ?? '' },
    { label: 'Grid', value: emissionText(c.gridEmissions), note: factor(c.gridFactors) },
    {
      label: 'Back-up generators',
      value: emissionText(c.generatorEmissions),
      note: factor(c.generatorFactors),
    },
  ]
})

const LEDGER_COLUMNS = [
  { id: 'kind', field: 'kind', label: 'Entry', width: 250 },
  { id: 'energyType', field: 'energyType', label: 'Energy', width: 90 },
  { id: 'amount', field: 'amount', label: 'Quantity', width: 140 },
  { id: 'reportYear', field: 'reportYear', label: 'Year', width: 70 },
  { id: 'counted', field: 'counted', label: 'In this period', width: 130 },
  { id: 'countsAs', field: 'countsAs', label: 'Counts as', width: 165 },
  { id: 'reason', field: 'reason', label: 'Remark', width: 300 },
]

/** Regulatory quantities the entry adds to; the `_NC` one has criteria of its own. */
function countsAs({ qualifies, quantity, nc }) {
  if (!qualifies) return 'does not qualify'
  return nc ? `${quantity}, ${quantity}_NC` : quantity
}

const ledgerRows = computed(() =>
  (props.result.ledger ?? []).map((c) => ({
    id: `${c.entry.id}-${c.reportYear}`,
    kind: `${kpiText('ledgerKind', c.entry.kind)} [${c.entry.id}]`,
    energyType: kpiText('energyType', c.entry.energyType),
    amount: `${formatNumber(c.entry.quantity)} kWh`,
    reportYear: c.reportYear,
    counted: c.qualifies ? `${formatNumber(c.windowVolume)} kWh` : NO_VALUE,
    countsAs: countsAs(c),
    reason: kpiText('ledgerReason', c.reason),
  })),
)
</script>

<template>
  <KpiQueryError v-if="error" :error="error" :retrying="loading" @retry="$emit('retry')" />
  <LoadingState v-else-if="!result" />

  <div v-else class="kpi-results">
    <p class="kr-period">
      {{ result.dayFrom }} – {{ result.dayTo }}
      <span class="kr-muted">
        <template v-if="result.clipDay">
          · starts with the first day in operation, {{ result.clipDay }}
        </template>
        · definition set {{ result.setId }} version {{ result.setVersion }}
      </span>
    </p>

    <section class="kr-figures" aria-label="Energy KPIs">
      <FigureTile
        v-for="kpi in figures"
        :key="kpi.id"
        :label="kpi.id"
        :icon="kpi.icon"
        :tone="kpi.tone"
        :value="kpi.value"
        :unit="kpi.unit"
        :info="kpi.info"
        :note="kpi.reason || kpi.rating"
      >
        <span v-if="kpi.bounds" class="kr-bounds">{{ kpi.bounds }}</span>
      </FigureTile>
    </section>

    <ul v-if="warnings.length" class="kr-warnings">
      <li v-for="warning in warnings" :key="warning">
        <i class="pi pi-exclamation-triangle" aria-hidden="true" />
        {{ warning }}
      </li>
    </ul>

    <section class="kr-block">
      <h3 class="kr-title">Component totals</h3>
      <AppTable :columns="COMPONENT_COLUMNS" :rows="componentRows" resize-fit>
        <template #cell="{ col, row }">
          <KpiQuality v-if="col.id === 'quality'" :quality="row.quality" />
          <AppLink
            v-else-if="col.id === 'missing' && row.daysMissing && row.slot"
            :to="slotTarget(row.slot)"
            class="kr-link"
          >
            {{ row.missing }}
          </AppLink>
          <span v-else class="kr-number">{{ row[col.field] }}</span>
        </template>
      </AppTable>
      <p v-if="basisText" class="kr-muted kr-hint">IT energy measured at: {{ basisText }}</p>
    </section>

    <section v-if="carbonRows.length" class="kr-block">
      <h3 class="kr-title">Carbon emissions</h3>
      <dl class="kr-carbon">
        <div v-for="row in carbonRows" :key="row.label">
          <dt>{{ row.label }}</dt>
          <dd class="kr-number">{{ row.value }}</dd>
          <dd class="kr-muted">{{ row.note }}</dd>
        </div>
      </dl>
    </section>

    <section v-if="ledgerRows.length" class="kr-block">
      <h3 class="kr-title">Energy attribute ledger</h3>
      <AppTable :columns="LEDGER_COLUMNS" :rows="ledgerRows" resize-fit />
    </section>
  </div>
</template>

<style scoped>
.kpi-results {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.kr-period {
  margin: 0;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.kr-muted {
  color: var(--p-text-muted-color);
}

.kr-figures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
}

.kr-bounds,
.kr-number {
  font-variant-numeric: tabular-nums;
}

.kr-bounds {
  font-size: 0.8125rem;
}

.kr-warnings {
  list-style: none;
  display: grid;
  gap: 0.375rem;
  margin: 0;
  padding: 0;
  font-size: 0.875rem;
}

.kr-warnings li {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.kr-warnings i {
  color: var(--netxms-status-minor);
}

.kr-block {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.5rem;
}

.kr-title {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.kr-link {
  color: var(--p-primary-color);
}

.kr-link:hover {
  text-decoration: underline;
}

.kr-hint {
  margin: 0;
  font-size: 0.8125rem;
}

.kr-carbon {
  display: grid;
  gap: 0.375rem;
  margin: 0;
  font-size: 0.875rem;
}

.kr-carbon > div {
  display: grid;
  grid-template-columns: 11rem 12rem minmax(0, 1fr);
  gap: 0.75rem;
}

.kr-carbon dd {
  margin: 0;
}

@container (max-width: 640px) {
  .kr-figures {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .kr-carbon > div {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0 0.75rem;
  }

  .kr-carbon dd:last-child {
    grid-column: 1 / -1;
  }
}
</style>
