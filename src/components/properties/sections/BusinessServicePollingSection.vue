<script setup>
import { computed } from 'vue'
import Checkbox from 'primevue/checkbox'
import UnderConstructionOverlay from '@/components/common/UnderConstructionOverlay.vue'

/* eslint-disable vue/no-mutating-props */
const props = defineProps({
  draft: { type: Object, required: true },
  object: { type: Object, required: true },
  sectionId: { type: String, required: true },
  sectionLabel: { type: String, required: true },
})

const FLAGS = [
  { name: 'disableStatusPoll', label: 'Disable status polling' },
  { name: 'disableConfigurationPoll', label: 'Disable configuration polling' },
]

// The switches are writable from netxms df9076064b on, the version that sends the thresholds.
const editable = computed(() => props.object.objectStatusThreshold != null)
</script>

<template>
  <div class="business-service-polling-section">
    <fieldset class="form-fieldset">
      <legend>Polling</legend>
      <div v-if="editable" class="form-fields">
        <div v-for="flag in FLAGS" :key="flag.name" class="flag-row">
          <Checkbox
            v-model="draft.polling.flags[flag.name]"
            :input-id="`bs-poll-${flag.name}`"
            binary
          />
          <label :for="`bs-poll-${flag.name}`">{{ flag.label }}</label>
        </div>
      </div>
      <UnderConstructionOverlay v-else message="Changing these options needs a newer server.">
        <div class="form-fields">
          <label v-for="flag in FLAGS" :key="flag.name" class="flag-row">
            <Checkbox :model-value="object.polling?.flags?.[flag.name] === true" binary disabled />
            <span>{{ flag.label }}</span>
          </label>
        </div>
      </UnderConstructionOverlay>
    </fieldset>
  </div>
</template>

<style scoped>
.business-service-polling-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.flag-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
  user-select: none;
}
</style>
