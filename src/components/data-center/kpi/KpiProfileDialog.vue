<script setup>
/** Metering profile record of one quantity. Nothing is stored before Save. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useKpiCatalog, useSetKpiProfileRecord } from '@/queries/useKpiQueries'
import { slotLabel } from '@/utils/kpiDisplay'
import {
  MAX_COMMENT_LENGTH,
  levelKey,
  profileStateOptions,
  summingLevelOptions,
} from '@/utils/kpiSetup'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  /** Slot tag */
  slotTag: { type: String, default: null },
  /** The stored record; null when there is none */
  record: { type: Object, default: null },
  /** Meters tagged for the quantity, when the caller knows */
  foundMeters: { type: Number, default: null },
})

const emit = defineEmits(['update:visible', 'saved'])

const { data: catalog } = useKpiCatalog()
const { mutate, reset, isPending, error } = useSetKpiProfileRecord()

const state = ref('METERED')
const expected = ref(1)
const level = ref(levelKey(null))
const comments = ref('')

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    reset()
    const found = Math.max(props.foundMeters ?? 1, 1)
    state.value = props.record?.state ?? 'METERED'
    expected.value = props.record?.expectedBindings || found
    level.value = levelKey(props.record?.summingLevel)
    comments.value = props.record?.comments ?? ''
  },
  { immediate: true },
)

const definition = computed(
  () => catalog.value?.slots.find((slot) => slot.tag === props.slotTag) ?? null,
)
const states = computed(() => profileStateOptions(definition.value))
const levels = computed(() => summingLevelOptions(definition.value))
const metered = computed(() => state.value === 'METERED')
const foundHint = computed(() => {
  if (props.foundMeters == null) return ''
  return props.foundMeters === 1
    ? '1 meter is tagged for this quantity.'
    : `${props.foundMeters} meters are tagged for this quantity.`
})

const canSave = computed(() => !!definition.value && (!metered.value || expected.value >= 1))

function close() {
  emit('update:visible', false)
}

function save() {
  const record = {
    slot: props.slotTag,
    state: state.value,
    expectedBindings: metered.value ? expected.value : 0,
    summingLevel: levels.value.find((option) => option.value === level.value)?.level ?? null,
    comments: comments.value.trim(),
  }
  mutate(
    { facilityId: props.facilityId, record },
    {
      onSuccess: () => {
        emit('saved', props.slotTag)
        close()
      },
    },
  )
}
</script>

<template>
  <Dialog
    :visible="visible"
    header="Metering Profile"
    modal
    :closable="!isPending"
    :style="{ width: '32rem' }"
    @update:visible="close"
  >
    <div class="kpi-form">
      <p class="kpi-form__subject" :title="slotTag">{{ slotLabel(slotTag) }}</p>
      <MutationErrorState :error="error" />

      <FormField label="State" v-slot="{ id }">
        <Select
          v-model="state"
          :input-id="id"
          :options="states"
          option-label="label"
          option-value="value"
          class="w-full"
        />
      </FormField>

      <FormField
        v-if="metered"
        label="Expected meters"
        :hint="foundHint"
        required
        :empty="!expected"
        v-slot="{ id, describedBy }"
      >
        <InputNumber
          v-model="expected"
          :input-id="id"
          :min="1"
          :max="10000"
          show-buttons
          :aria-describedby="describedBy"
        />
      </FormField>

      <FormField
        label="Summing level"
        hint="Where meters are added up when they sit at several levels."
        v-slot="{ id, describedBy }"
      >
        <Select
          v-model="level"
          :input-id="id"
          :options="levels"
          option-label="label"
          option-value="value"
          :aria-describedby="describedBy"
          class="w-full"
        />
      </FormField>

      <FormField label="Comment" v-slot="{ id }">
        <Textarea
          :id="id"
          v-model="comments"
          rows="3"
          :maxlength="MAX_COMMENT_LENGTH"
          class="w-full"
        />
      </FormField>
    </div>

    <template #footer>
      <Button label="Cancel" text severity="secondary" :disabled="isPending" @click="close" />
      <Button label="Save" :disabled="!canSave" :loading="isPending" @click="save" />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />
