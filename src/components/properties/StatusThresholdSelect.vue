<script setup>
/** Status threshold of the checks a business service's auto-bind creates (legacy "Status Threshold"). */
import { computed } from 'vue'
import Select from 'primevue/select'
import { STATUS_THRESHOLD_OPTIONS } from '@/utils/objectUtils'

const model = defineModel({ type: Number, default: 0 })

defineProps({
  inputId: { type: String, required: true },
  disabled: { type: Boolean, default: false },
})

const selected = computed(() => STATUS_THRESHOLD_OPTIONS.find((o) => o.value === model.value))
</script>

<template>
  <Select
    v-model="model"
    :input-id="inputId"
    aria-label="Status threshold"
    :disabled="disabled"
    :options="STATUS_THRESHOLD_OPTIONS"
    option-label="label"
    option-value="value"
    class="form-input"
  >
    <template #value>
      <div v-if="selected" class="status-option">
        <span class="status-dot" :class="`status-dot--${selected.key}`" />
        {{ selected.label }}
      </div>
    </template>
    <template #option="{ option }">
      <div class="status-option">
        <span class="status-dot" :class="`status-dot--${option.key}`" />
        {{ option.label }}
      </div>
    </template>
  </Select>
</template>

<style scoped>
.status-option {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.status-dot {
  display: inline-block;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-dot--default {
  background: var(--p-surface-400, #9e9e9e);
}
.status-dot--warning {
  background: var(--netxms-status-warning);
}
.status-dot--minor {
  background: var(--netxms-status-minor);
}
.status-dot--major {
  background: var(--netxms-status-major);
}
.status-dot--critical {
  background: var(--netxms-status-critical);
}
</style>
