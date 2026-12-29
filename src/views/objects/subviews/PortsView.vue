<script setup>
import { ref, computed, inject, watch, onMounted, onUnmounted } from 'vue'
import AppTable from '@/components/common/AppTable.vue'
import PortSlot from '@/components/objects/PortSlot.vue'
import { useObject, useObjectChildren } from '@/queries/useObjectQueries'
import { formatSpeed } from '@/utils/objectUtils'
import {
  buildPortGrid,
  compareByLocation,
  formatPortRanges,
  operStateLabel,
} from '@/utils/portGrid'

const props = defineProps({
  object: { type: Object, required: true },
})

const objectId = computed(() => props.object?.id ?? null)

// Full node details (capabilities, port numbering, vlans); a cache hit, as ObjectsView loads it.
const { data: nodeDetails, isLoading: nodeLoading, refetch: refetchNode } = useObject(objectId)

const isBridge = computed(() => !!nodeDetails.value?.capabilities?.isBridge)
const portRowCount = computed(() => nodeDetails.value?.portRowCount || 2)
const portNumberingScheme = computed(() => nodeDetails.value?.portNumberingScheme ?? 0)

const {
  data: allInterfaces,
  isLoading: interfacesLoading,
  refetch: refetchInterfaces,
} = useObjectChildren(objectId, ['Interface'])

const refreshSignal = inject('viewRefreshSignal', null)
if (refreshSignal)
  watch(refreshSignal, () => {
    refetchNode()
    refetchInterfaces()
  })

const interfacesById = computed(() => new Map((allInterfaces.value ?? []).map((i) => [i.id, i])))

const physicalPorts = computed(() =>
  (allInterfaces.value ?? []).filter((i) => i.isPhysicalPort).sort(compareByLocation),
)

const portsBySlot = computed(() => {
  const slots = new Map()
  for (const port of physicalPorts.value) {
    const { chassis, module } = port.physicalLocation ?? { chassis: 0, module: 0 }
    const key = `${chassis}:${module}`
    if (!slots.has(key)) slots.set(key, [])
    slots.get(key).push(port)
  }
  return slots
})

const slotGrids = computed(() => {
  const result = []
  for (const [key, ports] of portsBySlot.value) {
    const [chassis, module] = key.split(':').map(Number)
    result.push({
      key,
      label: portsBySlot.value.size === 1 ? 'Main' : `Chassis ${chassis} / Module ${module}`,
      grid: buildPortGrid(ports, portRowCount.value, portNumberingScheme.value),
    })
  }
  return result
})

function formatIpList(list) {
  if (!list?.length) return ''
  return list.map((a) => (typeof a === 'string' ? a : (a.address ?? JSON.stringify(a)))).join(', ')
}

const selectedPort = ref(null)

function selectPort(port) {
  selectedPort.value = selectedPort.value?.id === port.id ? null : port
}

function clearSelection() {
  selectedPort.value = null
}

const isInitialLoading = computed(
  () => nodeLoading.value || (isBridge.value && interfacesLoading.value),
)

const hasNoPhysicalPorts = computed(
  () => !isInitialLoading.value && isBridge.value && physicalPorts.value.length === 0,
)

const skeletonCount = computed(() => props.object?.children?.length ?? 0)

const showPortSkeleton = computed(() => isInitialLoading.value && skeletonCount.value > 0)

const skeletonGrid = computed(() => {
  const count = skeletonCount.value
  const rows = portRowCount.value
  if (!count) return []
  const cols = Math.ceil(count / rows)
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => r * cols + c + 1),
  )
})

const adminLabel = (state) => {
  const labels = { 0: 'Unknown', 1: 'Up', 2: 'Down', 3: 'Testing' }
  return labels[state] ?? '?'
}

// Each vlan.ports entry is { ifIndex, objectId, physicalLocation }, not an interface object.
const vlanRows = computed(() => {
  const vlans = nodeDetails.value?.vlans ?? []
  return [...vlans].sort((a, b) => a.id - b.id)
})

const selectedVlan = ref(null)
const hoveredVlan = ref(null)
const vlanTableEl = ref(null)

onMounted(() => document.addEventListener('mousedown', onDocMouseDown))
onUnmounted(() => document.removeEventListener('mousedown', onDocMouseDown))

function onDocMouseDown(e) {
  if (selectedVlan.value && vlanTableEl.value && !vlanTableEl.value.contains(e.target)) {
    selectedVlan.value = null
  }
}

// port.vlans on an interface is number[] (VLAN IDs only)
const highlightedVlanIds = computed(() => {
  if (!selectedPort.value) return new Set()
  return new Set(selectedPort.value.vlans ?? [])
})

// Hover takes precedence over selection.
const highlightedPortIds = computed(() => {
  const vlan = hoveredVlan.value ?? selectedVlan.value
  if (!vlan) return new Set()
  return new Set(vlan.ports.map((p) => p.objectId))
})

function selectVlan(row) {
  selectedVlan.value = selectedVlan.value?.id === row.id ? null : row
}

const VLAN_COLUMNS = [
  { id: 'id', label: 'ID', field: 'id', sortable: true, width: 70 },
  { id: 'name', label: 'Name', field: 'name', sortable: true, width: 140 },
  { id: 'ports', label: 'Ports', width: 210 },
  { id: 'interfaces', label: 'Interfaces', width: 980 },
]

function vlanRowClass(row) {
  return {
    'vlan-row--highlighted': highlightedVlanIds.value.has(row.id),
    'vlan-row--selected': selectedVlan.value?.id === row.id,
  }
}
</script>

<template>
  <div class="ports-view">
    <!-- Visible during all loading phases -->
    <PortSlot v-if="showPortSkeleton" label="Loading…" :grid="skeletonGrid" loading />

    <div v-else-if="hasNoPhysicalPorts" class="ports-empty">
      <i class="pi pi-th-large ports-empty__icon" />
      <span>No physical port data available for this switch.</span>
    </div>

    <div v-else-if="isBridge" class="ports-body">
      <div class="ports-panel">
        <PortSlot
          v-for="slot in slotGrids"
          :key="slot.key"
          :label="slot.label"
          :grid="slot.grid"
          :selected-id="selectedPort?.id ?? null"
          :highlighted-ids="highlightedPortIds"
          @select="selectPort"
        />
      </div>

      <!-- Detail panel, always present -->
      <div class="ports-right">
        <div v-if="selectedPort" class="ports-detail">
          <div class="ports-detail__header">
            <span class="ports-detail__name">{{ selectedPort.name }}</span>
            <button class="ports-detail__close" @click="clearSelection">
              <i class="pi pi-times" />
            </button>
          </div>
          <dl class="ports-detail__list">
            <template v-if="selectedPort.description">
              <dt>Description</dt>
              <dd>{{ selectedPort.description }}</dd>
            </template>
            <dt>Admin State</dt>
            <dd>{{ adminLabel(selectedPort.adminState) }}</dd>
            <dt>Oper State</dt>
            <dd>{{ operStateLabel(selectedPort.operState) }}</dd>
            <dt>STP State</dt>
            <dd>{{ selectedPort.stpPortStateText || '-' }}</dd>
            <template v-if="selectedPort.speed">
              <dt>Speed</dt>
              <dd>{{ formatSpeed(selectedPort.speed) }}</dd>
            </template>
            <template v-if="selectedPort.maxSpeed && selectedPort.maxSpeed !== selectedPort.speed">
              <dt>Max Speed</dt>
              <dd>{{ formatSpeed(selectedPort.maxSpeed) }}</dd>
            </template>
            <template v-if="selectedPort.macAddress">
              <dt>MAC Address</dt>
              <dd class="ports-detail__mono">{{ selectedPort.macAddress }}</dd>
            </template>
            <template v-if="selectedPort.ipAddressList?.length">
              <dt>IP Addresses</dt>
              <dd>{{ formatIpList(selectedPort.ipAddressList) }}</dd>
            </template>
            <template v-if="selectedPort.bridgePortNumber">
              <dt>Bridge Port #</dt>
              <dd>{{ selectedPort.bridgePortNumber }}</dd>
            </template>
            <template v-if="selectedPort.peerNodeId">
              <dt>Peer Node ID</dt>
              <dd>{{ selectedPort.peerNodeId }}</dd>
            </template>
            <template v-if="selectedPort.peerDiscoveryProtocolText">
              <dt>Discovered via</dt>
              <dd>{{ selectedPort.peerDiscoveryProtocolText }}</dd>
            </template>
          </dl>
        </div>
        <div v-else class="ports-detail-placeholder">
          <i class="pi pi-hand-pointer ports-detail-placeholder__icon" />
          <span>Select a port to view details</span>
        </div>
      </div>

      <div v-if="vlanRows.length > 0" class="ports-vlans-area">
        <div class="separator"></div>

        <div ref="vlanTableEl" class="ports-vlans">
          <div class="ports-vlans__header">VLANs</div>
          <AppTable
            :columns="VLAN_COLUMNS"
            :rows="vlanRows"
            :page-size="50"
            storage-key="vlans"
            resizeFit
            :row-class="vlanRowClass"
            @row-click="selectVlan"
            @row-mouseenter="(row) => (hoveredVlan = row)"
            @row-mouseleave="() => (hoveredVlan = null)"
          >
            <template #cell="{ col, row }">
              <template v-if="col.id === 'ports'">{{ formatPortRanges(row.ports) }}</template>
              <template v-else-if="col.id === 'interfaces'">{{
                row.ports
                  .map((p) => interfacesById.get(p.objectId)?.name ?? `ifIndex:${p.ifIndex}`)
                  .join(', ')
              }}</template>
              <template v-else>{{ row[col.field] }}</template>
            </template>
            <template #empty>
              <span class="ports-vlans__empty"
                >VLAN data is not yet available for this switch.</span
              >
            </template>
          </AppTable>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* A container cannot query itself: the 48rem step is read by the body. */
.ports-view {
  container-type: inline-size;
  height: 100%;
  overflow: auto;
  padding: 1rem;
}

.ports-empty {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 2rem;
  color: var(--p-text-muted-color);
  font-size: 0.9rem;
}

.ports-empty__icon {
  font-size: 1.25rem;
}

/* The detail spans both rows; the 1fr row takes its extra height, so VLANs stay under the ports. */
.ports-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16rem;
  grid-template-rows: auto 1fr;
  grid-template-areas:
    'slots detail'
    'vlans detail';
  gap: 1rem;
  align-items: start;
}

.ports-panel {
  grid-area: slots;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.ports-right {
  grid-area: detail;
  position: sticky;
  top: 1.5rem;
}

.ports-vlans-area {
  grid-area: vlans;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.ports-detail {
  width: 16rem;
  flex-shrink: 0;
  background: var(--p-surface-card);
  border: 1px solid var(--p-surface-border);
  border-radius: 6px;
  overflow: hidden;
}

.ports-detail__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.625rem 0.75rem;
  border-bottom: 1px solid var(--p-surface-border);
  background: var(--p-surface-50);
}

.ports-detail__name {
  font-weight: 600;
  font-size: 0.85rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ports-detail__close {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--p-text-muted-color);
  padding: 0.125rem;
  border-radius: 3px;
  line-height: 1;
}

.ports-detail__close:hover {
  color: var(--p-text-color);
}

.ports-detail__list {
  margin: 0;
  padding: 0.625rem 0.75rem;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.25rem 0.75rem;
  font-size: 0.8rem;
}

.ports-detail__list dt {
  color: var(--p-text-muted-color);
  white-space: nowrap;
  font-weight: 500;
}

.ports-detail__list dd {
  margin: 0;
  color: var(--p-text-color);
  overflow-wrap: break-word;
  min-width: 0;
}

.ports-detail__mono {
  font-family: var(--font-mono);
  font-size: 0.75rem;
}

.ports-detail-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem 1rem;
  color: var(--p-text-muted-color);
  font-size: 0.8rem;
  text-align: center;
  border: 1px dashed var(--p-surface-border);
  border-radius: 6px;
}

.ports-detail-placeholder__icon {
  font-size: 1.25rem;
}

.separator {
  border-bottom: 1px solid var(--p-surface-border);
  width: 100%;
  margin: 1rem 0rem;
}

.ports-vlans {
  border: 1px solid var(--p-surface-border);
  border-radius: 6px;
  background: var(--p-surface-card);
  overflow: hidden;
}

.ports-vlans__header {
  padding: 0.625rem 0.75rem;
  border-bottom: 1px solid var(--p-surface-border);
  background: var(--p-surface-50);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--p-text-muted-color);
}

.ports-vlans__empty {
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
}

:deep(.ports-vlans .app-table-wrap tbody tr) {
  cursor: pointer;
}

/* AppTable's row tint, which its pinned cells lay over an opaque background. */
:deep(.vlan-row--highlighted) {
  --app-table-row-tint: var(--p-highlight-bg) !important;
}

:deep(.vlan-row--selected) {
  --app-table-row-tint: var(--p-primary-50) !important;
}

:deep(.vlan-row--selected td) {
  color: var(--p-primary-color);
  font-weight: 500;
}

/* Below 48rem the detail goes under the ports, above the VLANs. */
@container (width < 48rem) {
  .ports-body {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: none;
    grid-template-areas:
      'slots'
      'detail'
      'vlans';
  }

  .ports-right {
    position: static;
  }

  .ports-detail {
    width: auto;
  }

  .ports-detail-placeholder {
    flex-direction: row;
    padding: 0.75rem 1rem;
  }
}
</style>
