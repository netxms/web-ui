<script setup>
/** Hits of a MAC or IP address search: the device, and the switch port it is connected to. */
import { computed, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import AppLink from '@/components/common/AppLink.vue'
import AppTable from '@/components/common/AppTable.vue'
import EntityContextMenu from '@/components/common/EntityContextMenu.vue'
import MacTypeBadge from '@/components/search/MacTypeBadge.vue'
import { describeMacHit } from '@/utils/macSearch'
import { objectTarget } from '@/utils/routeTargets'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  /** Raw hits from the server */
  hits: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  error: { type: Object, default: null },
  storageKey: { type: String, required: true },
  emptyMessage: { type: String, required: true },
})

const emit = defineEmits(['retry'])

const toast = useToast()

const rows = computed(() =>
  props.hits.map((hit, index) => ({
    id: index,
    seq: index + 1,
    ...describeMacHit(hit),
  })),
)

const columns = [
  { id: 'seq', field: 'seq', label: 'Seq.', sortable: true, width: 60 },
  { id: 'node', field: 'ownerName', label: 'Node', sortable: true, width: 220 },
  { id: 'interface', field: 'ifaceName', label: 'Interface', sortable: true, width: 110 },
  { id: 'mac', field: 'mac', label: 'MAC', sortable: true, width: 150 },
  { id: 'vendor', field: 'vendor', label: 'NIC vendor', sortable: true, width: 180 },
  { id: 'ip', field: 'ip', label: 'IP', sortable: true, width: 120 },
  { id: 'hostname', field: 'hostname', label: 'Hostname', sortable: true, width: 160 },
  { id: 'switch', field: 'switchName', label: 'Switch', sortable: true, width: 220 },
  { id: 'switchIp', field: 'switchIp', label: 'Switch IP', sortable: true, width: 120 },
  { id: 'port', field: 'portName', label: 'Port', sortable: true, width: 110 },
  { id: 'ifIndex', field: 'ifIndex', label: 'Index', sortable: true, width: 70 },
  { id: 'type', field: 'type', label: 'Type', sortable: true, width: 90 },
]

/** Null when there is nothing readable to link to. */
function cellTarget(object) {
  return object ? objectTarget(object) : null
}

const contextMenu = ref(null)

const COPY_FIELDS = [
  'seq',
  'ownerName',
  'ifaceName',
  'mac',
  'vendor',
  'ip',
  'hostname',
  'switchName',
  'switchIp',
  'portName',
  'ifIndex',
  'type',
]

function copy(text, what) {
  if (!text) return
  navigator.clipboard.writeText(text).then(() => {
    toast.add({ severity: 'success', summary: `${what} copied`, life: 2000 })
  })
}

const contextMenuItems = computed(() => {
  const row = contextMenu.value?.contextData
  return [
    {
      label: 'Copy row',
      icon: 'pi pi-copy',
      command: () => copy(COPY_FIELDS.map((f) => row?.[f] ?? '').join('\t'), 'Row'),
    },
    {
      label: 'Copy MAC address',
      icon: 'pi pi-copy',
      disabled: !row?.mac,
      command: () => copy(row?.mac, 'MAC address'),
    },
    {
      label: 'Copy IP address',
      icon: 'pi pi-copy',
      disabled: !row?.ip,
      command: () => copy(row?.ip, 'IP address'),
    },
  ]
})

function onRowContextMenu({ event, row }) {
  contextMenu.value.show(event, row)
}
</script>

<template>
  <AppTable
    v-bind="$attrs"
    :columns="columns"
    :rows="rows"
    :loading="loading && rows.length === 0"
    :error="error"
    sort-field="seq"
    :sort-order="1"
    :page-size="50"
    :storage-key="storageKey"
    auto-width
    striped
    size="small"
    @row-contextmenu="onRowContextMenu"
    @retry="emit('retry')"
  >
    <template #cell="{ col, row }">
      <AppLink
        v-if="col.id === 'node' && cellTarget(row.ownerObject)"
        :to="cellTarget(row.ownerObject)"
        class="cell-link"
        >{{ row.ownerName }}</AppLink
      >
      <AppLink
        v-else-if="col.id === 'interface' && cellTarget(row.ifaceObject)"
        :to="cellTarget(row.ifaceObject)"
        class="cell-link"
        >{{ row.ifaceName }}</AppLink
      >
      <AppLink
        v-else-if="col.id === 'switch' && cellTarget(row.switchObject)"
        :to="cellTarget(row.switchObject)"
        class="cell-link"
        >{{ row.switchName }}</AppLink
      >
      <AppLink
        v-else-if="col.id === 'port' && cellTarget(row.portObject)"
        :to="cellTarget(row.portObject)"
        class="cell-link"
        >{{ row.portName }}</AppLink
      >
      <span v-else-if="col.id === 'mac'" class="cell-mac">{{ row.mac ?? 'n/a' }}</span>
      <!-- Blank when unknown, as legacy: the OUI is missing from the server's database. -->
      <span v-else-if="col.id === 'vendor'">{{ row.vendor }}</span>
      <MacTypeBadge v-else-if="col.id === 'type'" :type="row.type" />
      <span v-else>{{ row[col.field] ?? 'n/a' }}</span>
    </template>

    <template #empty>{{ emptyMessage }}</template>
  </AppTable>

  <EntityContextMenu ref="contextMenu" :items="contextMenuItems" />
</template>

<style scoped>
.cell-link {
  color: var(--p-primary-color);
  text-decoration: none;
}

.cell-link:hover {
  text-decoration: underline;
}

.cell-mac {
  font-family: var(--font-mono);
}
</style>
