<script setup>
/** Declares a value of one key from a day on. Earlier values stay in the history. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useDeclareKpiValue } from '@/queries/useKpiQueries'
import { kpiText, parseDay, toDay } from '@/utils/kpiDisplay'
import {
  MAX_DECLARATION_LENGTH,
  MAX_EMISSION_FACTOR,
  declarationFormatHint,
  declarationValueText,
  declarationsAround,
  defaultEffectiveDay,
  effectiveDayHint,
} from '@/utils/kpiSetup'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  /** `{ key, format, values }` from the catalog */
  definition: { type: Object, default: null },
  /** What is declared for the key */
  records: { type: Array, default: () => [] },
  /** `YYYY-MM-DD`; without it the day follows from what is declared */
  suggestedDay: { type: String, default: null },
})

const emit = defineEmits(['update:visible', 'saved'])

const { mutate, reset, isPending, error } = useDeclareKpiValue()

const value = ref(null)
const effectiveFrom = ref(null)

const format = computed(() => props.definition?.format ?? 'TEXT')
const isNumber = computed(() => format.value === 'EMISSION_FACTOR')
const today = computed(() => declarationsAround(props.records, toDay(new Date())).current)

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    reset()
    const current = today.value?.value ?? null
    value.value = isNumber.value && current != null ? Number(current) : current
    effectiveFrom.value = parseDay(props.suggestedDay ?? defaultEffectiveDay(today.value))
  },
  { immediate: true },
)

const options = computed(() =>
  (props.definition?.values ?? []).map((code) => ({
    value: code,
    label: kpiText('declarationValue', code),
  })),
)

const day = computed(() => (effectiveFrom.value ? toDay(effectiveFrom.value) : null))
const around = computed(() =>
  day.value ? declarationsAround(props.records, day.value) : { current: null, next: null },
)
const notes = computed(() => {
  const text = (record) => declarationValueText(format.value, record.value)
  const { current, next } = around.value
  return [
    current?.effectiveFrom === day.value && `Replaces ${text(current)}, declared for the same day.`,
    next && `In force until ${next.effectiveFrom}, when ${text(next)} follows.`,
  ].filter(Boolean)
})

const text = computed(() => (value.value == null ? '' : String(value.value).trim()))

function close() {
  emit('update:visible', false)
}

function save() {
  const { key } = props.definition
  const previous = today.value?.value ?? null
  mutate(
    {
      facilityId: props.facilityId,
      declaration: { key, value: text.value, effectiveFrom: day.value },
    },
    {
      onSuccess: () => {
        emit('saved', { key, value: text.value, previous })
        close()
      },
    },
  )
}
</script>

<template>
  <Dialog
    :visible="visible"
    header="Declare Value"
    modal
    :closable="!isPending"
    :style="{ width: '32rem' }"
    @update:visible="close"
  >
    <div v-if="definition" class="kpi-form">
      <p class="kpi-form__subject" :title="definition.key">
        {{ kpiText('declaration', definition.key) }}
      </p>
      <MutationErrorState :error="error" />

      <FormField
        label="Value"
        :hint="declarationFormatHint(format)"
        required
        :empty="!text"
        v-slot="{ id, describedBy }"
      >
        <Select
          v-if="options.length"
          v-model="value"
          :input-id="id"
          :options="options"
          option-label="label"
          option-value="value"
          class="w-full"
        />
        <InputNumber
          v-else-if="isNumber"
          v-model="value"
          :input-id="id"
          :min="0"
          :max="MAX_EMISSION_FACTOR"
          :max-fraction-digits="6"
          :use-grouping="false"
          :aria-describedby="describedBy"
        />
        <InputText
          v-else
          :id="id"
          v-model="value"
          :maxlength="MAX_DECLARATION_LENGTH"
          :aria-describedby="describedBy"
          class="w-full"
        />
      </FormField>

      <FormField
        label="Effective from"
        :hint="effectiveDayHint(format)"
        required
        :empty="!day"
        v-slot="{ id, describedBy }"
      >
        <DatePicker
          v-model="effectiveFrom"
          :input-id="id"
          date-format="yy-mm-dd"
          show-icon
          :aria-describedby="describedBy"
        />
      </FormField>
      <p v-for="note in notes" :key="note" class="kpi-form__note">{{ note }}</p>
    </div>

    <template #footer>
      <Button label="Cancel" text severity="secondary" :disabled="isPending" @click="close" />
      <Button label="Declare" :disabled="!text || !day" :loading="isPending" @click="save" />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />
