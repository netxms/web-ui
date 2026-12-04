<script setup>
import { ref, computed, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import DatePicker from 'primevue/datepicker'
import SelectButton from 'primevue/selectbutton'
import { useToast } from 'primevue/usetoast'
import FormField from '@/components/common/FormField.vue'
import { useDecommissionNode, useObject, useRecommissionNode } from '@/queries/useObjectQueries'
import {
  buildDecommissionRequest,
  isDecommissioned,
  isDecommissionFormValid,
} from '@/utils/nodeDecommission'
import { formatDateTime } from '@/utils/timeFormat'

/**
 * Opened through the `object:decommission` document event. Reads the node document, since a tree
 * row does not say whether the node is already decommissioned; if it is, the dialog moves the
 * date.
 */
const props = defineProps({
  visible: { type: Boolean, required: true },
  object: { type: Object, default: null },
})

const emit = defineEmits(['update:visible'])

// Off: like the legacy client, recommissioning is left to the server console command.
const OFFER_RECOMMISSION = false

const MODE_OPTIONS = [
  { label: 'Server default', value: 'default' },
  { label: 'Specific date', value: 'date' },
]

const toast = useToast()
// Route params are strings, so the open object's document is cached under the string id.
const { data: nodeDocument, isLoading: nodeLoading } = useObject(() =>
  props.object ? String(props.object.id) : null,
)
const decommissioned = computed(() => isDecommissioned(nodeDocument.value))
// Null from a server before netxms df9076064b, which does not say when.
const deletionDate = computed(() => formatDateTime(nodeDocument.value?.decommissionTime))
const { mutateAsync: decommissionAsync, isPending: decommissionPending } = useDecommissionNode()
const { mutateAsync: recommissionAsync, isPending: recommissionPending } = useRecommissionNode()
const busy = computed(() => decommissionPending.value || recommissionPending.value)

const mode = ref('default')
const date = ref(null)
const clearIpAddresses = ref(false)
const minDate = ref(new Date())

watch(
  () => props.visible,
  (open) => {
    if (!open) return
    mode.value = 'default'
    date.value = null
    clearIpAddresses.value = false
    minDate.value = new Date()
  },
  { immediate: true },
)

const form = computed(() => ({
  mode: mode.value,
  date: date.value,
  clearIpAddresses: clearIpAddresses.value,
}))

const canSubmit = computed(
  () => !!props.object && !nodeLoading.value && !busy.value && isDecommissionFormValid(form.value),
)

async function onConfirm() {
  if (!canSubmit.value) return
  const node = props.object
  const moved = decommissioned.value
  try {
    const result = await decommissionAsync({
      id: node.id,
      body: buildDecommissionRequest(form.value),
    })
    const deletedOn = formatDateTime(result?.expirationTime)
    toast.add({
      severity: 'success',
      summary: moved ? `${node.name}: deletion date changed` : `${node.name} decommissioned`,
      detail: deletedOn ? `The server deletes it on ${deletedOn}.` : undefined,
      life: 5000,
    })
    emit('update:visible', false)
  } catch (error) {
    // 403 is already toasted by api/client.js.
    if (error?.status === 403) return
    toast.add({
      severity: 'error',
      summary: moved ? 'Could not change the deletion date' : 'Could not decommission node',
      detail: error?.message ?? node.name,
      life: 5000,
    })
  }
}

async function onRecommission() {
  const node = props.object
  try {
    await recommissionAsync(node.id)
  } catch (error) {
    if (error?.status === 403) return
    toast.add({
      severity: 'error',
      summary: 'Could not recommission node',
      detail: error?.message ?? node.name,
      life: 5000,
    })
    return
  }
  toast.add({
    severity: 'success',
    summary: `${node.name} recommissioned`,
    detail: 'It stays unmanaged; use Manage to resume monitoring.',
    life: 5000,
  })
  emit('update:visible', false)
}
</script>

<template>
  <Dialog
    :visible="visible"
    header="Decommission Node"
    modal
    :style="{ width: '520px' }"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="decommission-body">
      <p v-if="nodeLoading" class="decommission-hint decommission-hint--muted">
        Reading {{ object?.name }}...
      </p>
      <p v-else-if="decommissioned" class="decommission-hint" data-testid="decommission-scheduled">
        <strong>{{ object?.name }}</strong> is already decommissioned and scheduled for deletion<template
          v-if="deletionDate"
        >
          on {{ deletionDate }}</template
        >. Set a new date below. An administrator cancels the deletion with the server console
        command <code>recommission</code>.
      </p>
      <p v-else class="decommission-hint">
        <strong>{{ object?.name }}</strong> becomes unmanaged now, and the server deletes it on the
        date below. Until then, Decommission... changes the date.
      </p>

      <FormField label="Delete on" group>
        <SelectButton
          v-model="mode"
          :options="MODE_OPTIONS"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          size="small"
          data-testid="decommission-mode"
        />
      </FormField>

      <FormField v-if="mode === 'date'" label="Date" v-slot="{ id }">
        <DatePicker
          v-model="date"
          :input-id="id"
          :min-date="minDate"
          show-time
          hour-format="24"
          show-icon
          class="decommission-date"
        />
      </FormField>

      <div class="checkbox-field">
        <div class="checkbox-row">
          <Checkbox v-model="clearIpAddresses" input-id="decommission-clear-ip" :binary="true" />
          <label for="decommission-clear-ip">Clear IP addresses from node and interfaces</label>
        </div>
        <small class="field-hint">
          Frees the addresses for other nodes. Not restored on recommission.
        </small>
      </div>
    </div>

    <template #footer>
      <Button
        v-if="OFFER_RECOMMISSION && decommissioned"
        label="Recommission"
        icon="pi pi-replay"
        severity="secondary"
        outlined
        class="recommission-button"
        :disabled="busy"
        :loading="recommissionPending"
        @click="onRecommission"
      />
      <Button label="Cancel" text severity="secondary" @click="emit('update:visible', false)" />
      <Button
        v-if="decommissioned"
        label="Change date"
        icon="pi pi-calendar"
        :disabled="!canSubmit"
        :loading="decommissionPending"
        @click="onConfirm"
      />
      <Button
        v-else
        label="Decommission"
        icon="pi pi-calendar-times"
        severity="danger"
        :disabled="!canSubmit"
        :loading="decommissionPending"
        @click="onConfirm"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.decommission-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.decommission-hint {
  margin: 0;
  font-size: 0.875rem;
  color: var(--p-text-color);
}

.decommission-hint--muted {
  color: var(--p-text-muted-color);
}

.recommission-button {
  margin-right: auto;
}

.decommission-date {
  width: 100%;
}

.checkbox-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.field-hint {
  margin-left: 1.75rem;
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
</style>
