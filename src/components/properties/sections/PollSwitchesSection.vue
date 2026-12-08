<script setup>
import { computed } from 'vue'
import Checkbox from 'primevue/checkbox'
import UnderConstructionOverlay from '@/components/common/UnderConstructionOverlay.vue'
import { pollSwitchesOf } from '@/utils/pollSwitches'

/* eslint-disable vue/no-mutating-props */
const props = defineProps({
  draft: { type: Object, required: true },
  object: { type: Object, required: true },
  sectionId: { type: String, required: true },
  sectionLabel: { type: String, required: true },
})

const switches = computed(() => pollSwitchesOf(props.object))

// A business service's switches are writable from netxms df9076064b on, the version that sends
// the thresholds. Other classes get the section only from a server that names their switches.
const editable = computed(
  () => props.object.class !== 'BusinessService' || props.object.objectStatusThreshold != null,
)
</script>

<template>
  <div class="poll-switches-section">
    <fieldset class="form-fieldset">
      <legend>Polling</legend>
      <div v-if="editable" class="form-fields">
        <div v-for="flag in switches" :key="flag.name" class="flag-row">
          <Checkbox
            v-model="draft.polling.flags[flag.name]"
            :input-id="`poll-switch-${flag.name}`"
            binary
          />
          <label :for="`poll-switch-${flag.name}`">{{ flag.label }}</label>
        </div>
      </div>
      <UnderConstructionOverlay v-else message="Changing these options needs a newer server.">
        <div class="form-fields">
          <label v-for="flag in switches" :key="flag.name" class="flag-row">
            <Checkbox :model-value="object.polling.flags[flag.name] === true" binary disabled />
            <span>{{ flag.label }}</span>
          </label>
        </div>
      </UnderConstructionOverlay>
    </fieldset>
  </div>
</template>

<style scoped>
.poll-switches-section {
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
