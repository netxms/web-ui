<script setup>
import { ref, computed, watch } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Message from 'primevue/message'
import { useConfirm } from 'primevue/useconfirm'
import AppTable from '@/components/common/AppTable.vue'
import DetailCard from '@/components/layout/DetailCard.vue'
import ObjectPickerDialog from '@/components/objects/ObjectPickerDialog.vue'
import DciTableColumnDialog from '../DciTableColumnDialog.vue'
import { useDciFlags } from '@/composables/useDciFlags'
import { useSnmpWalk } from '@/composables/useSnmpWalk'
import { useQueryTable } from '@/queries/useDciConfigQueries'
import { useObject } from '@/queries/useObjectQueries'
import { needsNodeChoice, queryErrorText } from '@/utils/dciQuery'
import {
  TABLE_COLUMN_AGGREGATIONS,
  TABLE_COLUMN_DATA_TYPES,
  columnAggregation,
  columnsFromSnmpWalk,
  columnsFromTableData,
  hasInstanceColumn,
  snmpTableBaseOid,
} from '@/utils/dciTableColumns'

/* eslint-disable vue/no-mutating-props */
const props = defineProps({
  form: { type: Object, required: true },
  /** Node or template. */
  objectId: { type: Number, default: null },
  ownerObject: { type: Object, default: null },
})

const confirm = useConfirm()
const flags = useDciFlags(props.form)

const columns = computed(() => props.form.columns ?? [])
const isSnmp = computed(() => props.form.origin === 'snmp')

// The server adds the instance OID column to SNMP tables only.
const hasInstance = computed(
  () => hasInstanceColumn(columns.value) || (isSnmp.value && flags.addInstanceOidColumn.value),
)

const TABLE_COLUMNS = [
  { id: 'name', field: 'name', label: 'Name', width: 150 },
  { id: 'displayName', field: 'displayName', label: 'Display Name', width: 150 },
  { id: 'dataType', field: 'dataType', label: 'Type', width: 160 },
  { id: 'instance', field: 'instance', label: 'Instance', width: 70 },
  { id: 'aggregation', field: 'aggregation', label: 'Aggregation', width: 100 },
  { id: 'snmpOid', field: 'snmpOid', label: 'SNMP OID', width: 180 },
  { id: 'actions', field: 'actions', label: '', width: 130 },
]

const typeLabel = (value) =>
  TABLE_COLUMN_DATA_TYPES.find((t) => t.value === value)?.label ?? value ?? ''
const aggregationLabel = (column) =>
  TABLE_COLUMN_AGGREGATIONS.find((a) => a.value === columnAggregation(column))?.label ?? ''

const rows = computed(() =>
  columns.value.map((column, index) => ({
    id: index,
    index,
    column,
    name: column.name,
    displayName: column.displayName,
    dataType: typeLabel(column.dataType),
    aggregation: aggregationLabel(column),
    snmpOid: column.snmpOid ?? '',
  })),
)

// --- Add, edit, move, delete ---

const dialogVisible = ref(false)
const editingIndex = ref(-1)
const editingColumn = computed(() =>
  editingIndex.value >= 0 ? columns.value[editingIndex.value] : null,
)
const otherNames = computed(() =>
  columns.value.filter((_, i) => i !== editingIndex.value).map((c) => c.name),
)

function addColumn() {
  editingIndex.value = -1
  dialogVisible.value = true
}

function editColumn(index) {
  editingIndex.value = index
  dialogVisible.value = true
}

function saveColumn(column) {
  const next = [...columns.value]
  if (editingIndex.value >= 0) next.splice(editingIndex.value, 1, column)
  else next.push(column)
  props.form.columns = next
}

function moveColumn(index, step) {
  const target = index + step
  if (target < 0 || target >= columns.value.length) return
  const next = [...columns.value]
  ;[next[index], next[target]] = [next[target], next[index]]
  props.form.columns = next
}

function deleteColumn(index) {
  props.form.columns = columns.value.filter((_, i) => i !== index)
}

// --- Query... ---

const READ_ORIGINS = new Set(['agent', 'internal', 'script'])

const { mutateAsync: readTable, isPending: isReading } = useQueryTable()
const walk = useSnmpWalk()
const querying = computed(() => isReading.value || walk.running.value)

const tableName = computed(() => props.form.name?.trim() ?? '')

const queryUnavailable = computed(() => {
  if (!READ_ORIGINS.has(props.form.origin) && !isSnmp.value) {
    return 'Query... reads agent, internal, script and SNMP tables.'
  }
  if (!tableName.value) return 'Set the table name on General first.'
  if (isSnmp.value && !snmpTableBaseOid(tableName.value)) {
    return 'The table name on General is not an SNMP OID.'
  }
  return ''
})

const queryNote = ref('')
const queryError = ref('')
const nodePickerVisible = ref(false)
/** What the running read targets: `{ objectId, name }`. */
let reading = null

const isNode = (object) => object.class === 'Node'

const { data: sourceNodeObject } = useObject(() => props.form.sourceNode || null)

function query() {
  if (queryUnavailable.value || querying.value) return
  if (columns.value.length === 0) {
    chooseSource()
    return
  }
  confirm.require({
    header: 'Query Columns',
    message: 'Replace columns',
    details: ['The current columns are replaced by the ones the source returns.'],
    icon: 'pi pi-exclamation-triangle',
    rejectLabel: 'Cancel',
    acceptLabel: 'Replace',
    accept: chooseSource,
  })
}

// Legacy reads a template's or cluster's table from a node the user picks.
function chooseSource() {
  if (props.form.sourceNode) {
    const id = props.form.sourceNode
    read({ objectId: id, name: sourceNodeObject.value?.name ?? `[${id}]` })
  } else if (needsNodeChoice(props.ownerObject)) {
    nodePickerVisible.value = true
  } else {
    read({ objectId: props.objectId, name: props.ownerObject?.name ?? `[${props.objectId}]` })
  }
}

function onNodePicked(node) {
  if (node) read({ objectId: node.id, name: node.name })
}

function applyColumns(found) {
  if (found.length === 0) {
    queryError.value = 'The source returned no columns; the columns are unchanged.'
    return
  }
  props.form.columns = found
  queryNote.value = `${found.length} ${found.length === 1 ? 'column' : 'columns'} read from ${reading.name}.`
}

async function read(source) {
  reading = source
  queryNote.value = ''
  queryError.value = ''
  if (isSnmp.value) {
    walk.start({
      objectId: source.objectId,
      oid: snmpTableBaseOid(tableName.value),
      snmpAgentName: props.form.snmpAgentName?.trim() || null,
    })
    return
  }
  const origin = props.form.origin
  try {
    const result = await readTable({ objectId: source.objectId, origin, name: tableName.value })
    if (reading !== source) return
    applyColumns(columnsFromTableData(result?.table))
  } catch (error) {
    if (reading !== source) return
    const target = {
      origin,
      object: source.objectId === props.objectId ? props.ownerObject : null,
      objectId: source.objectId,
    }
    queryError.value = queryErrorText(error, target, { table: true })
  }
}

watch(walk.status, (status) => {
  if (!reading) return
  if (status === 'completed') {
    applyColumns(columnsFromSnmpWalk(snmpTableBaseOid(tableName.value), walk.rows.value))
  } else if (status === 'error') {
    queryError.value = walk.error.value?.message ?? 'The SNMP walk failed.'
  }
})
</script>

<template>
  <div class="columns-tab">
    <div class="columns-content">
      <DetailCard title="Columns" wide>
        <Message v-if="!hasInstance" severity="warn" size="small" class="instance-warning">
          No instance (key) column. Rows of collected tables cannot be matched between collections,
          and row history will not be available.
        </Message>

        <div v-if="isSnmp" class="checkbox-row">
          <Checkbox
            v-model="flags.addInstanceOidColumn.value"
            input-id="columns-instance-oid"
            binary
          />
          <label for="columns-instance-oid"
            >Add instance part of SNMP OID as first table column</label
          >
        </div>

        <div class="columns-toolbar">
          <Button
            label="Add Column"
            icon="pi pi-plus"
            size="small"
            severity="secondary"
            outlined
            @click="addColumn"
          />
          <span v-tooltip.bottom="queryUnavailable || null" class="query-wrap">
            <Button
              label="Query..."
              icon="pi pi-play"
              size="small"
              severity="secondary"
              outlined
              :disabled="!!queryUnavailable || querying"
              :loading="querying"
              @click="query"
            />
          </span>
          <span v-if="queryNote" class="query-note" role="status">{{ queryNote }}</span>
        </div>

        <Message v-if="queryError" severity="error" size="small" class="query-error" role="alert">
          Cannot read the columns: {{ queryError }}
        </Message>

        <AppTable
          :columns="TABLE_COLUMNS"
          :rows="rows"
          auto-width
          resize-fit
          striped
          class="columns-table"
        >
          <template #cell="{ col, row }">
            <span v-if="col.id === 'instance'" class="instance-cell">
              <i
                v-if="row.column.instanceColumn"
                class="pi pi-check"
                role="img"
                aria-label="Instance column"
              />
            </span>
            <span
              v-else-if="col.id === 'snmpOid' || col.id === 'name'"
              class="mono"
              :title="row[col.field]"
            >
              {{ row[col.field] }}
            </span>
            <div v-else-if="col.id === 'actions'" class="row-actions">
              <Button
                icon="pi pi-arrow-up"
                text
                rounded
                severity="secondary"
                size="small"
                aria-label="Move up"
                :disabled="row.index === 0"
                @click="moveColumn(row.index, -1)"
              />
              <Button
                icon="pi pi-arrow-down"
                text
                rounded
                severity="secondary"
                size="small"
                aria-label="Move down"
                :disabled="row.index === rows.length - 1"
                @click="moveColumn(row.index, 1)"
              />
              <Button
                icon="pi pi-pencil"
                text
                rounded
                severity="secondary"
                size="small"
                aria-label="Edit"
                @click="editColumn(row.index)"
              />
              <Button
                icon="pi pi-trash"
                text
                rounded
                severity="danger"
                size="small"
                aria-label="Delete"
                @click="deleteColumn(row.index)"
              />
            </div>
            <span v-else class="cell-text" :title="row[col.field]">{{ row[col.field] }}</span>
          </template>
          <template #empty>
            <div class="empty-columns">
              No columns. Add them, or use Query... to read them from the source.
            </div>
          </template>
        </AppTable>
      </DetailCard>
    </div>

    <DciTableColumnDialog
      v-model:visible="dialogVisible"
      :column="editingColumn"
      :existing-names="otherNames"
      @save="saveColumn"
    />
    <ObjectPickerDialog
      v-model:visible="nodePickerVisible"
      title="Select Node to Read From"
      :selectable="isNode"
      @select="onNodePicked"
    />
  </div>
</template>

<style scoped>
.columns-tab {
  flex: 1;
  overflow-y: auto;
  background: var(--p-surface-ground);
}

.columns-content {
  padding: 1.5rem;
}

.instance-warning,
.query-error {
  margin-bottom: 0.75rem;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0;
}

.checkbox-row label {
  font-size: 0.875rem;
  cursor: pointer;
}

.columns-toolbar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0.5rem 0 0.75rem;
  flex-wrap: wrap;
}

.query-wrap {
  display: inline-flex;
}

.query-note {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.columns-table {
  max-height: 32rem;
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

.instance-cell {
  display: block;
  text-align: center;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 0.1rem;
  margin: -0.25rem 0;
}

.empty-columns {
  text-align: center;
  padding: 1rem;
  color: var(--p-text-muted-color);
  font-style: italic;
}
</style>
