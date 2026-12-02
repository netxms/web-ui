<script setup>
import { ref, computed, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import FormField from '@/components/common/FormField.vue'
import ObjectIcon from '@/components/objects/ObjectIcon.vue'
import ObjectPickerField from '@/components/objects/ObjectPickerField.vue'
import { useObject } from '@/queries/useObjectQueries'
import { useQueryMetricValue } from '@/queries/useDciConfigQueries'
import {
  metricPlaceholder,
  needsNodeChoice,
  placeholderHint,
  queryBlocker,
  queryErrorText,
} from '@/utils/dciQuery'
import { formatTimeShort } from '@/utils/timeFormat'

const props = defineProps({
  visible: { type: Boolean, required: true },
  /** DCI origin name, e.g. `agent`. */
  origin: { type: String, required: true },
  name: { type: String, default: '' },
  /** The DCI's source node, or its owner when there is none. */
  object: { type: Object, default: null },
  /** Its id, for a source node the user cannot read (`object` then stays null). */
  objectId: { type: Number, default: null },
  /** The DCI overrides the SNMP port, version or agent, which a read does not use. */
  snmpOverrides: { type: Boolean, default: false },
  /** Offers Select, which emits the name as typed. */
  selectable: { type: Boolean, default: false },
})

const emit = defineEmits(['update:visible', 'select'])

const metricName = ref('')
const chosenNodeId = ref(0)
const inputRef = ref(null)
/** @type {import('vue').Ref<{ name: string, objectId: number, value?: string, readAt?: Date, error?: string }|null>} */
const outcome = ref(null)

const choosing = computed(() => needsNodeChoice(props.object))
const { data: chosenNode } = useObject(() =>
  choosing.value && chosenNodeId.value ? chosenNodeId.value : null,
)

const target = computed(() =>
  choosing.value
    ? { object: chosenNode.value ?? null, objectId: chosenNodeId.value || null }
    : { object: props.object, objectId: props.objectId ?? props.object?.id ?? null },
)

const targetName = computed(() => props.object?.name ?? `[${target.value.objectId}]`)

const chooseHint = computed(() =>
  props.object?.class === 'Cluster'
    ? "Read from one of the cluster's nodes."
    : 'A template has no values of its own; read from one of its nodes.',
)

const trimmedName = computed(() => metricName.value.trim())
const placeholder = computed(() => metricPlaceholder(metricName.value))
const blocker = computed(() => queryBlocker({ origin: props.origin, ...target.value }))
// With no node chosen yet, the field's hint already says what to do.
const showBlocker = computed(() => !!blocker.value && !(choosing.value && !chosenNodeId.value))

const metricHint = computed(() =>
  [
    placeholder.value ? placeholderHint(placeholder.value.kind) : '',
    props.snmpOverrides && props.origin === 'snmp'
      ? "Read with the node's SNMP settings; this DCI's overrides are not used."
      : '',
  ]
    .filter(Boolean)
    .join(' '),
)

const { mutateAsync, isPending, reset } = useQueryMetricValue()

const canQuery = computed(
  () => !!trimmedName.value && !placeholder.value && !blocker.value && !isPending.value,
)

// An outcome belongs to the name and node it was read for; editing either hides it.
const shown = computed(() => {
  const entry = outcome.value
  return entry && entry.name === trimmedName.value && entry.objectId === target.value.objectId
    ? entry
    : null
})

const shownText = computed(() => shown.value?.value || '(empty value)')

let lastRequest = 0

async function runQuery() {
  if (!canQuery.value) return
  const request = ++lastRequest
  const { objectId } = target.value
  const name = trimmedName.value
  outcome.value = null
  try {
    const response = await mutateAsync({ objectId, origin: props.origin, name })
    if (request !== lastRequest) return
    outcome.value = { name, objectId, value: response?.value ?? '', readAt: new Date() }
  } catch (error) {
    if (request !== lastRequest) return
    outcome.value = {
      name,
      objectId,
      error: queryErrorText(error, { origin: props.origin, ...target.value }),
    }
  }
}

watch(
  () => props.visible,
  (open) => {
    if (!open) return
    lastRequest++
    metricName.value = props.name ?? ''
    chosenNodeId.value = 0
    outcome.value = null
    reset()
  },
  { immediate: true },
)

// The Dialog then focuses the `autofocus` field, which keeps this selection.
function onShow() {
  const input = inputRef.value?.$el
  const spot = placeholder.value
  if (spot && input) {
    input.setSelectionRange(spot.start, spot.end)
  } else if (canQuery.value) {
    runQuery()
  }
}

const isNode = (node) => node.class === 'Node'

function select() {
  emit('select', trimmedName.value)
  emit('update:visible', false)
}

function close() {
  emit('update:visible', false)
}
</script>

<template>
  <Dialog
    :visible="visible"
    header="Query Metric"
    modal
    :style="{ width: '560px' }"
    :breakpoints="{ '640px': '95vw' }"
    @update:visible="emit('update:visible', $event)"
    @show="onShow"
  >
    <div class="query-body">
      <FormField v-if="choosing" label="Read from" :hint="chooseHint" group>
        <ObjectPickerField
          v-model="chosenNodeId"
          empty-label="(choose a node)"
          dialog-title="Select Node to Read From"
          :selectable="isNode"
        />
      </FormField>
      <FormField v-else label="Read from" group>
        <span class="read-from">
          <ObjectIcon :object="object ?? { class: 'Node' }" />
          <span class="read-from-name">{{ targetName }}</span>
        </span>
      </FormField>

      <FormField label="Metric" :hint="metricHint" v-slot="{ id, describedBy }">
        <div class="metric-row">
          <InputText
            :id="id"
            ref="inputRef"
            v-model="metricName"
            class="metric-input"
            :aria-describedby="describedBy"
            spellcheck="false"
            autofocus
            @keydown.enter.prevent="runQuery"
          />
          <Button
            label="Query"
            icon="pi pi-play"
            size="small"
            :loading="isPending"
            :disabled="!canQuery"
            @click="runQuery"
          />
        </div>
      </FormField>

      <div class="query-result" aria-live="polite">
        <p v-if="isPending" class="result-hint">
          <i class="pi pi-spin pi-spinner" aria-hidden="true" /> Reading...
        </p>
        <Message
          v-else-if="showBlocker"
          severity="warn"
          :closable="false"
          data-testid="query-blocker"
        >
          {{ blocker }}
        </Message>
        <Message
          v-else-if="shown?.error"
          severity="error"
          :closable="false"
          data-testid="query-error"
        >
          {{ shown.error }}
        </Message>
        <template v-else-if="shown">
          <!-- v-text: the block keeps whitespace, so the template's line breaks must stay out. -->
          <div
            class="result-value"
            :class="{ 'result-value--empty': !shown.value }"
            data-testid="query-value"
            v-text="shownText"
          />
          <p class="result-hint">
            Read at {{ formatTimeShort(shown.readAt) }}, as the source returns it, before
            transformation.
          </p>
        </template>
      </div>
    </div>

    <template #footer>
      <Button label="Close" severity="secondary" text @click="close" />
      <Button
        v-if="selectable"
        label="Select"
        icon="pi pi-check"
        :disabled="!trimmedName || !!placeholder"
        @click="select"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.query-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.read-from {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
  font-weight: 500;
}

.read-from-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metric-row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.metric-input {
  flex: 1;
  min-width: 0;
  font-family: var(--font-mono);
}

.query-result {
  min-height: 4.5rem;
}

.result-value {
  max-height: 12rem;
  overflow: auto;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--p-surface-border);
  border-radius: var(--p-border-radius-md, 0.375rem);
  background: var(--p-surface-ground);
  font-family: var(--font-mono);
  font-size: 0.875rem;
  white-space: pre-wrap;
  word-break: break-all;
  user-select: text;
}

.result-value--empty {
  color: var(--p-text-muted-color);
  font-style: italic;
}

.result-hint {
  margin: 0.375rem 0 0;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}
</style>
