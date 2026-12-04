<script setup>
/**
 * Legacy "Change zone...": moves a node, or a cluster with its member nodes, to another zone.
 */
import { ref, computed, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Select from 'primevue/select'
import { useToast } from 'primevue/usetoast'
import FormField from '@/components/common/FormField.vue'
import { useChangeObjectZone, useObject, useZoneNames } from '@/queries/useObjectQueries'
import { zoneLabel, zoneMoveOptions } from '@/utils/zoneDisplay'

const props = defineProps({
  visible: { type: Boolean, required: true },
  /** Node or Cluster; a tree row will do, the zone comes from the document. */
  object: { type: Object, default: null },
})

const emit = defineEmits(['update:visible'])

const toast = useToast()
// Route params are strings, so the open object's document is cached under the string id.
const { data: document, isLoading: documentLoading } = useObject(() =>
  props.object ? String(props.object.id) : null,
)
const zoneNames = useZoneNames({ enabled: true })
const { mutateAsync: changeZoneAsync, isPending } = useChangeObjectZone()

const currentZone = computed(() => document.value?.zoneUIN ?? null)
const currentZoneText = computed(() =>
  currentZone.value == null ? null : zoneLabel(currentZone.value, zoneNames.value),
)
const options = computed(() => zoneMoveOptions(currentZone.value, zoneNames.value))
const isCluster = computed(() => props.object?.class === 'Cluster')

const target = ref(null)
watch(
  () => props.visible,
  (open) => {
    if (open) target.value = null
  },
  { immediate: true },
)

const canSubmit = computed(
  () => !!props.object && !documentLoading.value && !isPending.value && target.value != null,
)

async function onConfirm() {
  if (!canSubmit.value) return
  const object = props.object
  const zone = zoneLabel(target.value, zoneNames.value)
  try {
    await changeZoneAsync({ id: object.id, zoneUIN: target.value })
    toast.add({
      severity: 'success',
      summary: `${object.name} moved to ${zone}`,
      detail: 'A configuration poll rebuilds its subnets in the new zone.',
      life: 5000,
    })
    emit('update:visible', false)
  } catch (error) {
    // 403 is already toasted by api/client.js.
    if (error?.status === 403) return
    toast.add({
      severity: 'error',
      summary: 'Could not change the zone',
      detail: error?.message ?? object.name,
      life: 6000,
    })
  }
}
</script>

<template>
  <Dialog
    :visible="visible"
    header="Change Zone"
    modal
    :style="{ width: '480px' }"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="change-zone-body">
      <p v-if="documentLoading" class="change-zone-hint change-zone-hint--muted">
        Reading {{ object?.name }}...
      </p>
      <p v-else class="change-zone-hint">
        <strong>{{ object?.name }}</strong>
        <template v-if="currentZoneText"> is in {{ currentZoneText }}.</template>
        <template v-else>.</template>
        <template v-if="isCluster"> Its member nodes move with it.</template>
        Moving takes it out of its subnets and drops its agent connection; a configuration poll
        then rebuilds its subnets in the new zone.
      </p>

      <FormField label="New zone" v-slot="{ id }">
        <Select
          v-model="target"
          :input-id="id"
          aria-label="New zone"
          :options="options"
          option-label="label"
          option-value="value"
          placeholder="Select a zone"
          :disabled="documentLoading || !options.length"
          class="change-zone-select"
        />
      </FormField>
      <small v-if="!documentLoading && !options.length" class="field-hint">
        The server has no other zone.
      </small>
    </div>

    <template #footer>
      <Button label="Cancel" text severity="secondary" @click="emit('update:visible', false)" />
      <Button
        label="Change zone"
        icon="pi pi-map"
        :disabled="!canSubmit"
        :loading="isPending"
        @click="onConfirm"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.change-zone-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.change-zone-hint {
  margin: 0;
  font-size: 0.875rem;
  color: var(--p-text-color);
}

.change-zone-hint--muted {
  color: var(--p-text-muted-color);
}

.change-zone-select {
  width: 100%;
}

.field-hint {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
</style>
