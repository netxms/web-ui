<script setup>
import { ref, computed, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import AppTable from '@/components/common/AppTable.vue'
import DciQueryDialog from '@/components/objects/DciQueryDialog.vue'
import { useScriptLibrary } from '@/queries/useScriptQueries'
import { useWebServiceDefinitions } from '@/queries/useWebServiceQueries'
import { useAvailableMetrics, useOtlpMetrics } from '@/queries/useDciConfigQueries'
import { internalMetricsFor, internalTablesFor } from '@/utils/internalDciMetrics'
import { getDciDataTypeLabel } from '@/utils/objectUtils'

// Emits `select` with `{ name, description, dataType, instanceColumn }` (plus `attributeKeys`
// for OTLP); `dataType` is null where the source has none.
const props = defineProps({
  visible: { type: Boolean, required: true },
  /** @type {'internalMetric'|'internalTable'|'agentMetric'|'agentTable'|'agentList'|'driverMetric'|'script'|'webService'|'otlp'} */
  kind: { type: String, required: true },
  /** DCI owner or overriding source node; null lists everything. */
  object: { type: Object, default: null },
  /** Whose agent and driver lists to read, when it is not `object`. */
  objectId: { type: Number, default: null },
})

const emit = defineEmits(['update:visible', 'select'])

// Kinds whose metrics Query... reads, by DCI origin; legacy offers it for agent and driver only.
const QUERY_ORIGINS = { internalMetric: 'internal', agentMetric: 'agent', driverMetric: 'driver' }
const QUERY_COLUMN = { id: 'query', field: 'query', label: '', width: 52 }

const METRIC_COLUMNS = [
  { id: 'description', field: 'description', label: 'Description', sortable: true, width: 300 },
  { id: 'name', field: 'name', label: 'Name', sortable: true, width: 280 },
  { id: 'dataType', field: 'dataTypeLabel', label: 'Data Type', sortable: true, width: 160 },
]

const TABLE_COLUMNS = [
  { id: 'description', field: 'description', label: 'Description', sortable: true, width: 260 },
  { id: 'name', field: 'name', label: 'Name', sortable: true, width: 260 },
  { id: 'instanceColumn', field: 'instanceColumn', label: 'Instance Column', width: 180 },
]

const KINDS = {
  internalMetric: { header: 'Select Internal Metric', noun: 'metric', columns: METRIC_COLUMNS },
  internalTable: { header: 'Select Internal Table', noun: 'table', columns: TABLE_COLUMNS },
  agentMetric: {
    header: 'Select Agent Metric',
    noun: 'metric',
    columns: METRIC_COLUMNS,
    source: 'agent',
  },
  agentTable: {
    header: 'Select Agent Table',
    noun: 'table',
    columns: TABLE_COLUMNS,
    source: 'agent',
  },
  agentList: {
    header: 'Select Agent List',
    noun: 'list',
    columns: [
      { id: 'description', field: 'description', label: 'Description', sortable: true, width: 400 },
      { id: 'name', field: 'name', label: 'Name', sortable: true, width: 340 },
    ],
    source: 'agent',
  },
  driverMetric: {
    header: 'Select Device Driver Metric',
    noun: 'metric',
    columns: METRIC_COLUMNS,
    source: 'device-driver',
  },
  script: {
    header: 'Select Script',
    noun: 'script',
    columns: [{ id: 'name', field: 'name', label: 'Name', sortable: true, width: 600 }],
  },
  webService: {
    header: 'Select Web Service Definition',
    noun: 'definition',
    columns: [
      { id: 'name', field: 'name', label: 'Name', sortable: true, width: 240 },
      { id: 'url', field: 'url', label: 'URL', sortable: true, width: 420 },
    ],
  },
  otlp: {
    header: 'Select OTLP Metric',
    noun: 'metric',
    columns: [
      { id: 'name', field: 'name', label: 'Name', sortable: true, width: 340 },
      { id: 'type', field: 'typeLabel', label: 'Type', sortable: true, width: 110 },
      { id: 'attributes', field: 'attributes', label: 'Attribute Keys', width: 240 },
    ],
  },
}

const OTLP_TYPE_LABELS = { gauge: 'Gauge', sum: 'Sum', histogram: 'Histogram' }

const config = computed(() => KINDS[props.kind] ?? KINDS.internalMetric)
const queryOrigin = computed(() => QUERY_ORIGINS[props.kind] ?? null)
const columns = computed(() =>
  queryOrigin.value ? [...config.value.columns, QUERY_COLUMN] : config.value.columns,
)

const search = ref('')

const scripts = useScriptLibrary(() => props.visible && props.kind === 'script')
const webServices = useWebServiceDefinitions(() => props.visible && props.kind === 'webService')

const otlpNodeId = computed(() => (props.object?.class === 'Node' ? props.object.id : null))
const otlpMetrics = useOtlpMetrics(otlpNodeId, () => props.visible && props.kind === 'otlp')

const availableMetrics = useAvailableMetrics(
  () => props.objectId ?? props.object?.id ?? null,
  () => config.value.source,
  () => props.visible,
)

const remote = computed(() => {
  if (props.kind === 'script') return scripts
  if (props.kind === 'webService') return webServices
  if (props.kind === 'otlp') return otlpMetrics
  if (config.value.source) return availableMetrics
  return null
})

// 404 means the server runs without its OTLP module.
const otlpUnavailable = computed(
  () => props.kind === 'otlp' && otlpMetrics.error.value?.status === 404,
)

// 400 is an object class without lists, 404 a server older than these routes.
const availableRefusal = computed(() => {
  const status = config.value.source ? availableMetrics.error.value?.status : null
  return status === 400 || status === 404 ? status : null
})

const isLoading = computed(() => remote.value?.isLoading.value ?? false)
const loadError = computed(() =>
  remote.value?.isError.value && !otlpUnavailable.value && !availableRefusal.value
    ? remote.value.error.value
    : null,
)

const emptyText = computed(() => {
  const { noun, source } = config.value
  if (search.value) return `No matching ${noun}s`
  if (props.kind === 'otlp') {
    if (otlpUnavailable.value) return 'This server does not list OTLP metrics (no OTLP module)'
    if (!otlpNodeId.value) return 'OTLP metrics are recorded per node; this owner has none'
    return 'No OTLP metrics received from this node yet'
  }
  if (source) {
    if (availableRefusal.value === 400) return 'This object does not provide metric lists'
    if (availableRefusal.value === 404) return `This server does not list these ${noun}s`
    return `No ${noun}s reported yet. The server reads them during a configuration poll.`
  }
  return `No ${noun}s available`
})

function retry() {
  remote.value?.refetch()
}

function metricRow(m) {
  return {
    id: m.name,
    name: m.name,
    description: m.description,
    dataTypeLabel: getDciDataTypeLabel(m.dataType),
    result: { name: m.name, description: m.description, dataType: m.dataType },
  }
}

function tableRow(t) {
  const instanceColumn = (t.instanceColumns ?? []).join(', ')
  return {
    id: t.name,
    name: t.name,
    description: t.description,
    instanceColumn,
    result: { name: t.name, description: t.description, dataType: null, instanceColumn },
  }
}

const rows = computed(() => {
  const available = availableMetrics.data.value
  switch (props.kind) {
    case 'internalTable':
      return internalTablesFor(props.object).map(tableRow)
    case 'agentMetric':
    case 'driverMetric':
      return (available?.metrics ?? []).map(metricRow)
    case 'agentTable':
      return (available?.tables ?? []).map(tableRow)
    case 'agentList':
      return (available?.lists ?? []).map((l) => ({
        id: l.name,
        name: l.name,
        description: l.description,
        result: { name: l.name, description: l.description, dataType: null, instanceColumn: '' },
      }))
    case 'script':
      return (scripts.data.value ?? []).map((s) => ({
        id: s.id,
        name: s.name,
        result: { name: s.name, description: s.name, dataType: 'string', instanceColumn: '' },
      }))
    case 'webService':
      // The server reads `definition:path`; the path is typed after the colon.
      return (webServices.data.value ?? []).map((d) => ({
        id: d.id,
        name: d.name,
        url: d.url,
        result: { name: `${d.name}:`, description: d.name, dataType: 'string', instanceColumn: '' },
      }))
    case 'otlp':
      // Legacy collects OTLP values as floating point.
      return (otlpMetrics.data.value ?? []).map((m) => ({
        id: m.name,
        name: m.name,
        typeLabel: OTLP_TYPE_LABELS[m.type] ?? m.type,
        attributes: (m.attributeKeys ?? []).join(', '),
        result: {
          name: m.name,
          description: m.name,
          dataType: 'float',
          instanceColumn: '',
          attributeKeys: m.attributeKeys ?? [],
        },
      }))
    default:
      return internalMetricsFor(props.object).map(metricRow)
  }
})

watch(
  () => props.visible,
  (v) => {
    if (v) search.value = ''
  },
)

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return rows.value
  return rows.value.filter((row) =>
    config.value.columns.some((col) =>
      String(row[col.field] ?? '')
        .toLowerCase()
        .includes(q),
    ),
  )
})

function onRowClick(row) {
  emit('select', row.result)
  emit('update:visible', false)
}

const queryRow = ref(null)
const queryVisible = ref(false)

function openQuery(row) {
  queryRow.value = row
  queryVisible.value = true
}

// The name may now carry the argument typed in place of `(*)`.
function onQuerySelect(name) {
  emit('select', { ...queryRow.value.result, name })
  emit('update:visible', false)
}

function close() {
  emit('update:visible', false)
}
</script>

<template>
  <Dialog
    :visible="visible"
    :header="config.header"
    modal
    :style="{ width: '820px' }"
    :breakpoints="{ '900px': '95vw' }"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="picker-layout">
      <div class="toolbar">
        <IconField style="width: 100%">
          <InputIcon class="pi pi-search" />
          <InputText
            v-model="search"
            data-filter-input
            placeholder="Filter..."
            size="small"
            style="width: 100%"
            autofocus
          />
        </IconField>
      </div>

      <AppTable
        :columns="columns"
        :rows="filtered"
        :loading="isLoading"
        :error="loadError"
        :sort-field="config.columns[0].field"
        :sort-order="1"
        striped
        column-borders
        resize-fit
        class="picker-table"
        @row-click="onRowClick"
        @retry="retry"
      >
        <template #cell="{ col, row }">
          <span v-if="col.id === 'name'" class="mono" :title="row.name">{{ row.name }}</span>
          <Button
            v-else-if="col.id === 'query'"
            v-tooltip.left="'Query current value'"
            icon="pi pi-play"
            text
            rounded
            severity="secondary"
            size="small"
            class="query-button"
            :aria-label="`Query current value of ${row.name}`"
            @click.stop="openQuery(row)"
          />
          <span v-else class="cell-text" :title="row[col.field] || undefined">{{
            row[col.field]
          }}</span>
        </template>
        <template #empty>{{ emptyText }}</template>
      </AppTable>
    </div>

    <template #footer>
      <span class="footer-hint">Click a {{ config.noun }} to select it</span>
      <Button label="Cancel" severity="secondary" size="small" @click="close" />
    </template>

    <DciQueryDialog
      v-if="queryOrigin"
      v-model:visible="queryVisible"
      :origin="queryOrigin"
      :name="queryRow?.name ?? ''"
      :object="object"
      :object-id="objectId ?? object?.id ?? null"
      selectable
      @select="onQuerySelect"
    />
  </Dialog>
</template>

<style scoped>
.picker-layout {
  display: flex;
  flex-direction: column;
  height: 500px;
  margin: -1.25rem;
  margin-top: 0;
  overflow: hidden;
}

.toolbar {
  padding: 0.5rem;
  border-bottom: 1px solid var(--p-surface-border);
  background: var(--p-surface-card);
  flex-shrink: 0;
}

.picker-table {
  flex: 1;
  min-height: 0;
}

.mono {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: var(--font-mono);
}

.cell-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}

.query-button {
  margin: -0.25rem 0;
}

.footer-hint {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
  margin-right: auto;
  align-self: center;
}
</style>
