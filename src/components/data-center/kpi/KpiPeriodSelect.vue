<script setup>
/** Reporting period of the KPI views. A custom period is emitted only once it is a valid one. */
import { computed, ref, watch } from 'vue'
import DatePicker from 'primevue/datepicker'
import Select from 'primevue/select'
import { PERIOD_OPTIONS, parseDay, toDay } from '@/utils/kpiDisplay'

const props = defineProps({
  /** `{ preset, from?, to? }` */
  modelValue: { type: Object, required: true },
})

const emit = defineEmits(['update:modelValue'])

const preset = ref('currentYear')
const from = ref(null)
const to = ref(null)

watch(
  () => props.modelValue,
  (period) => {
    preset.value = period.preset
    if (period.preset !== 'custom') return
    from.value = parseDay(period.from)
    to.value = parseDay(period.to)
  },
  { immediate: true },
)

const reversed = computed(() => !!from.value && !!to.value && from.value > to.value)

function onPreset(value) {
  preset.value = value
  if (value !== 'custom') {
    emit('update:modelValue', { preset: value })
    return
  }
  const now = new Date()
  to.value ??= new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  from.value ??= new Date(to.value.getFullYear(), 0, 1)
  emitCustom()
}

function emitCustom() {
  if (!from.value || !to.value || reversed.value) return
  emit('update:modelValue', { preset: 'custom', from: toDay(from.value), to: toDay(to.value) })
}
</script>

<template>
  <div class="kpi-period">
    <Select
      :model-value="preset"
      :options="PERIOD_OPTIONS"
      option-label="label"
      option-value="value"
      size="small"
      aria-label="Period"
      @update:model-value="onPreset"
    />
    <template v-if="preset === 'custom'">
      <DatePicker
        v-model="from"
        date-format="yy-mm-dd"
        size="small"
        :invalid="reversed"
        :input-props="{ 'aria-label': 'First day' }"
        class="kpi-period__day"
        @update:model-value="emitCustom"
      />
      <span aria-hidden="true">–</span>
      <DatePicker
        v-model="to"
        date-format="yy-mm-dd"
        size="small"
        :invalid="reversed"
        :input-props="{ 'aria-label': 'Last day' }"
        class="kpi-period__day"
        @update:model-value="emitCustom"
      />
      <span v-if="reversed" role="alert" class="kpi-period__error">
        The first day is after the last one.
      </span>
    </template>
  </div>
</template>

<style scoped>
.kpi-period {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.kpi-period__day {
  width: 8.5rem;
}

.kpi-period__error {
  font-size: 0.8125rem;
  color: var(--p-red-500);
}
</style>
