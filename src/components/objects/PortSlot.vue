<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getStatusInfo } from '@/utils/objectUtils'
import { operStateLabel, portCountLabel, portLane, portNumber, portsInView } from '@/utils/portGrid'

/**
 * One chassis/module of the Ports view, laid out as on the front panel. The boxes scale down to
 * fit every column; past their floor the slot scrolls, fades at a cut edge and names the ports
 * in view.
 */
const props = defineProps({
  label: { type: String, required: true },
  /** Rows of places as buildPortGrid() makes them, each a list of interfaces; null if empty. */
  grid: { type: Array, required: true },
  /** Every cell drawn as a placeholder box. */
  loading: { type: Boolean, default: false },
  selectedId: { type: Number, default: null },
  highlightedIds: { type: Set, default: () => new Set() },
})

const emit = defineEmits(['select'])

const columnCount = computed(() => Math.max(1, ...props.grid.map((row) => row.length)))
const ports = computed(() => (props.loading ? [] : props.grid.flat(2).filter(Boolean)))

function operStateStyle(operState) {
  if (operState === 1) return { bg: 'var(--p-green-100)', color: 'var(--p-green-700)' }
  if (operState === 2) return { bg: 'var(--p-red-100)', color: 'var(--p-red-600)' }
  return { bg: 'var(--p-surface-200)', color: 'var(--p-text-muted-color)' }
}

function boxStyle(port) {
  const status = getStatusInfo(port.status)
  const state = operStateStyle(port.operState)
  return {
    '--port-status-color': status.color,
    '--port-status-bg': status.bgColor,
    '--port-state-bg': state.bg,
    '--port-state-color': state.color,
  }
}

/** One lane is drawn as a whole box: without its siblings there is nothing to divide. */
const isSplit = (place) => place?.length > 1

// As legacy: two lanes side by side, more in two rows.
function cellStyle(place) {
  if (!isSplit(place)) return undefined
  return { '--port-lanes-per-row': place.length > 2 ? Math.ceil(place.length / 2) : 2 }
}

// The labels hide on small boxes, so the tooltip carries them.
function boxTitle(port) {
  return `${port.name}\n${operStateLabel(port.operState)}, ${getStatusInfo(port.status).label}`
}

const scroller = ref(null)
const cutLeft = ref(false)
const cutRight = ref(false)
/** Ids of the ports shown whole; null while nothing is cut. */
const idsInView = ref(null)

function measure() {
  const el = scroller.value
  if (!el) return
  const left = el.getBoundingClientRect().left + el.clientLeft
  const boxes = [...el.querySelectorAll('[data-port-id]')].map((node) => {
    const rect = node.getBoundingClientRect()
    return { id: Number(node.dataset.portId), left: rect.left, right: rect.right }
  })
  const view = portsInView(boxes, { left, right: left + el.clientWidth })
  cutLeft.value = view.cutLeft
  cutRight.value = view.cutRight
  const next = view.cutLeft || view.cutRight ? view.inView : null
  // Scroll fires at frame rate: publish only a real change.
  const previous = idsInView.value
  if (next?.length !== previous?.length || next?.some((id, i) => id !== previous[i])) {
    idsInView.value = next
  }
}

const countLabel = computed(() => {
  const total = ports.value.length
  if (!idsInView.value) return portCountLabel(null, total)
  const byId = new Map(ports.value.map((port) => [port.id, port]))
  return portCountLabel(
    idsInView.value.map((id) => (byId.has(id) ? portNumber(byId.get(id)) : null)),
    total,
  )
})

let observer = null
onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    observer.observe(scroller.value)
  }
  measure()
})
onBeforeUnmount(() => observer?.disconnect())
watch(() => [props.grid, props.loading], measure, { flush: 'post' })
</script>

<template>
  <div class="port-slot" :style="{ '--port-columns': columnCount }">
    <div class="port-slot__label">
      <span class="port-slot__name">{{ label }}</span>
      <span v-if="ports.length" class="port-slot__count">{{ countLabel }}</span>
    </div>
    <div class="port-slot__frame">
      <div
        ref="scroller"
        class="port-slot__body"
        :class="{
          'port-slot__body--cut-left': cutLeft,
          'port-slot__body--cut-right': cutRight,
        }"
        @scroll.passive="measure"
      >
        <div v-for="(row, rowIdx) in grid" :key="rowIdx" class="port-row">
          <div
            v-for="(place, colIdx) in row"
            :key="colIdx"
            class="port-cell"
            :class="{ 'port-cell--split': isSplit(place) }"
            :style="cellStyle(place)"
          >
            <div v-if="loading" class="port-box port-box--skeleton" />
            <span v-if="isSplit(place)" class="port-cell__num">{{ portNumber(place[0]) }}</span>
            <button
              v-for="(port, laneIdx) in loading ? [] : (place ?? [null])"
              :key="port?.id ?? laneIdx"
              type="button"
              class="port-box"
              :class="{
                'port-box--empty': !port,
                'port-box--selected': port && selectedId === port.id,
                'port-box--admin-down': port && port.adminState === 2,
                'port-box--vlan-highlight': port && highlightedIds.has(port.id),
              }"
              :style="port ? boxStyle(port) : {}"
              :disabled="!port"
              :title="port ? boxTitle(port) : undefined"
              :data-port-id="port?.id"
              @click="port && emit('select', port)"
            >
              <template v-if="port">
                <span class="port-box__top">
                  <span class="port-box__state-label" :class="{ 'sr-only': isSplit(place) }">{{
                    operStateLabel(port.operState)
                  }}</span>
                </span>
                <span class="port-box__mid">
                  <span class="port-box__num">{{
                    isSplit(place) ? portLane(port) : (portNumber(port) ?? '-')
                  }}</span>
                </span>
                <span class="port-box__bot">
                  <span class="port-box__status-label" :class="{ 'sr-only': isSplit(place) }">{{
                    getStatusInfo(port.status).label
                  }}</span>
                </span>
              </template>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.port-slot {
  container: port-slot / inline-size;
}

.port-slot__label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.5rem;
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.port-slot__name {
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.port-slot__count {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* The fade masks the scroller, so the panel colour sits behind it, on the frame. */
.port-slot__frame {
  background: var(--p-surface-100);
  border: 1px solid var(--p-surface-border);
  border-radius: 6px;
}

/* A flex container, so the scrollable width keeps the end padding. overflow-y: hidden keeps a
   stray pixel of vertical scroll from taking the wheel. */
.port-slot__body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
  padding: 0.5rem;
  overflow-x: auto;
  overflow-y: hidden;
}

/* Physical sides on purpose: they come from screen coordinates, so RTL needs no flip. */
/* rtl:begin:ignore */
.port-slot__body--cut-left {
  mask-image: linear-gradient(to right, transparent 0, #000 2rem);
}

.port-slot__body--cut-right {
  mask-image: linear-gradient(to right, #000 calc(100% - 2rem), transparent 100%);
}

.port-slot__body--cut-left.port-slot__body--cut-right {
  mask-image: linear-gradient(
    to right,
    transparent 0,
    #000 2rem,
    #000 calc(100% - 2rem),
    transparent 100%
  );
}
/* rtl:end:ignore */

.port-row {
  display: flex;
  gap: 0.25rem;
}

/* Every column fits, from 5rem down to 3.25rem; 2px + 1rem are the frame's border and the
   body's padding. The cell has no border, so its width query reads the box's full width. */
.port-cell {
  container: port-cell / inline-size;
  flex: none;
  width: clamp(
    3.25rem,
    (100cqi - 2px - 1rem - (var(--port-columns) - 1) * 0.25rem) / var(--port-columns),
    5rem
  );
  aspect-ratio: 10 / 11;
}

/* The port number over a box per lane, in the space of one port. */
.port-cell--split {
  display: grid;
  grid-template-columns: repeat(var(--port-lanes-per-row), minmax(0, 1fr));
  grid-template-rows: auto;
  grid-auto-rows: minmax(0, 1fr);
  gap: 1px;
}

.port-cell--split .port-box__mid {
  padding: 0;
}

.port-cell__num {
  grid-column: 1 / -1;
  font-size: 0.65rem;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  color: var(--p-text-color);
}

.port-box {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 4px;
  border: 1.5px solid var(--port-status-color, var(--p-surface-300));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  cursor: pointer;
  padding: 0;
  transition:
    transform 0.1s,
    box-shadow 0.1s;
}

.port-box:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
}

.port-box--selected {
  outline: 3px solid var(--p-primary-color);
  outline-offset: 2px;
  box-shadow: 0 0 0 5px color-mix(in srgb, var(--p-primary-color) 20%, transparent);
}

.port-box--empty {
  border-color: transparent;
  cursor: default;
}

.port-box--skeleton {
  border: 1.5px dashed var(--p-surface-300);
  background: var(--p-surface-50);
  cursor: default;
  pointer-events: none;
}

.port-box--admin-down {
  opacity: 0.45;
}

.port-box--vlan-highlight {
  box-shadow: 0 0 10px 2px color-mix(in srgb, var(--p-orange-400) 55%, transparent);
}

.port-box--vlan-highlight::after {
  content: '';
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--p-orange-400) 28%, transparent);
  pointer-events: none;
  z-index: 1;
}

/* Top half: oper state */
.port-box__top {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--port-state-bg, var(--p-surface-200));
}

.port-box__state-label {
  font-size: 0.55rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--port-state-color, var(--p-text-muted-color));
  white-space: nowrap;
  overflow: hidden;
}

/* Middle divider: port number */
.port-box__mid {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.1rem 0;
  background: var(--p-surface-card);
  border-top: 1px solid rgba(0, 0, 0, 0.1);
  border-bottom: 1px solid rgba(0, 0, 0, 0.1);
}

html.app-dark .port-box__mid {
  border-top-color: rgba(255, 255, 255, 0.08);
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.port-box__num {
  font-size: 0.65rem;
  font-weight: 700;
  line-height: 1;
  color: var(--p-text-color);
}

/* Bottom half: status */
.port-box__bot {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--port-status-bg, var(--p-surface-200));
}

.port-box__status-label {
  font-size: 0.55rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--port-status-color, var(--p-text-muted-color));
  white-space: nowrap;
  overflow: hidden;
}

/* Under 4rem a box keeps its number and colours; the words stay for screen readers. */
@container port-cell (width < 4rem) {
  .port-box__state-label,
  .port-box__status-label {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
</style>
