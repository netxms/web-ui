<script setup>
/** Ends a set of model parameters: adds one without values from the first day without them. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import Textarea from 'primevue/textarea'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useSaveKpiModelParameterSet } from '@/queries/useKpiQueries'
import { parameterObjectText, parseDay, toDay } from '@/utils/kpiDisplay'
import {
  MAX_JUSTIFICATION_LENGTH,
  changedParameterDays,
  isEndOfParameters,
  nextParameterSet,
  shiftDay,
} from '@/utils/kpiSetup'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  parameterSet: { type: Object, default: null },
  /** Every set of the facility */
  sets: { type: Array, default: () => [] },
})

/** @event saved {string, { from: string, to: string|null }|null} - provider id, changed days */
const emit = defineEmits(['update:visible', 'saved'])

const { mutate, reset, isPending, error } = useSaveKpiModelParameterSet()

const firstDay = ref(null)
const justification = ref('')
const day = computed(() => (firstDay.value ? toDay(firstDay.value) : null))
const text = computed(() => justification.value.trim())
const next = computed(() =>
  props.parameterSet ? nextParameterSet(props.sets, props.parameterSet) : null,
)

const problem = computed(() => {
  if (!day.value || !props.parameterSet) return ''
  const { effectiveFrom } = props.parameterSet
  if (day.value <= effectiveFrom) {
    return `The set starts on ${effectiveFrom}, so it can end on the day after at the earliest.`
  }
  // From that day on, the server would end the next set instead.
  if (next.value && day.value >= next.value.effectiveFrom) {
    return isEndOfParameters(next.value)
      ? `The set already ends on ${next.value.effectiveFrom}.`
      : `Another set takes over on ${next.value.effectiveFrom}.`
  }
  return ''
})

watch(
  () => props.visible,
  (visible) => {
    if (!visible || !props.parameterSet) return
    reset()
    const today = toDay(new Date())
    const earliest = shiftDay(props.parameterSet.effectiveFrom, 1)
    firstDay.value = parseDay(earliest > today ? earliest : today)
    justification.value = ''
  },
  { immediate: true },
)

function close() {
  emit('update:visible', false)
}

function save() {
  const { facilityId, sets, parameterSet } = props
  const set = {
    providerId: parameterSet.providerId,
    objectId: parameterSet.objectId,
    effectiveFrom: day.value,
    values: {},
    justification: text.value,
  }
  const days = changedParameterDays(sets, null, set)
  mutate(
    { facilityId, id: null, set },
    {
      onSuccess: () => {
        emit('saved', set.providerId, days)
        close()
      },
    },
  )
}
</script>

<template>
  <Dialog
    :visible="visible"
    header="End Model Parameters"
    modal
    :closable="!isPending"
    :style="{ width: '28rem' }"
    @update:visible="close"
  >
    <div v-if="parameterSet" class="kpi-form">
      <p class="kpi-form__subject">{{ parameterObjectText(parameterSet) }}</p>
      <p class="kpi-form__note">In force from {{ parameterSet.effectiveFrom }}</p>
      <MutationErrorState :error="error" />
      <FormField
        label="First day without parameters"
        :error="problem"
        required
        :empty="!day"
        v-slot="{ id, describedBy }"
      >
        <DatePicker
          v-model="firstDay"
          :input-id="id"
          date-format="yy-mm-dd"
          :invalid="!!problem"
          :aria-describedby="describedBy"
          show-icon
        />
      </FormField>
      <FormField label="Justification" required :empty="!text" v-slot="{ id }">
        <Textarea
          :id="id"
          v-model="justification"
          rows="3"
          :maxlength="MAX_JUSTIFICATION_LENGTH"
          class="w-full"
        />
      </FormField>
      <p v-if="next && !isEndOfParameters(next)" class="kpi-form__note">
        The set that starts on {{ next.effectiveFrom }} stays in place.
      </p>
    </div>

    <template #footer>
      <Button label="Cancel" text severity="secondary" :disabled="isPending" @click="close" />
      <Button
        label="End"
        :disabled="!day || !!problem || !text"
        :loading="isPending"
        @click="save"
      />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />
