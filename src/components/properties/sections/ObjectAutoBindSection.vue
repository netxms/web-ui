<script setup>
import { computed } from 'vue'
import Checkbox from 'primevue/checkbox'
import DetailCard from '@/components/layout/DetailCard.vue'
import NxslScriptEditor from '@/components/common/NxslScriptEditor.vue'
import UnderConstructionOverlay from '@/components/common/UnderConstructionOverlay.vue'
import StatusThresholdSelect from '@/components/properties/StatusThresholdSelect.vue'

/* eslint-disable vue/no-mutating-props */
const props = defineProps({
  draft: { type: Object, required: true },
  object: { type: Object, required: true },
  sectionId: { type: String, required: true },
  sectionLabel: { type: String, required: true },
})

// Null from a server before netxms df9076064b, which does not take the threshold.
const thresholdSupported = computed(() => props.object.objectStatusThreshold != null)
</script>

<template>
  <div class="object-auto-bind-section">
    <fieldset class="form-fieldset">
      <legend>Object Auto Bind</legend>
      <div class="form-fields">
        <label class="flag-row">
          <Checkbox v-model="draft.autoBindFilters[0].autoBind" :binary="true" />
          <span
            >Automatically add objects selected by filter to this business service as check</span
          >
        </label>
        <label
          class="flag-row"
          :class="{ 'flag-row--disabled': !draft.autoBindFilters[0].autoBind }"
        >
          <Checkbox
            v-model="draft.autoBindFilters[0].autoUnbind"
            :binary="true"
            :disabled="!draft.autoBindFilters[0].autoBind"
          />
          <span>Automatically remove objects selected by filter from this business service</span>
        </label>
        <div v-if="thresholdSupported" class="form-field">
          <label
            id="object-auto-bind-status-threshold-label"
            class="form-label"
            for="object-auto-bind-status-threshold"
            >Status Threshold</label
          >
          <StatusThresholdSelect
            v-model="draft.objectStatusThreshold"
            input-id="object-auto-bind-status-threshold"
            :disabled="!draft.autoBindFilters[0].autoBind"
          />
        </div>
        <UnderConstructionOverlay v-else message="Changing this setting needs a newer server.">
          <div class="form-field">
            <label
              id="object-auto-bind-status-threshold-label"
              class="form-label"
              for="object-auto-bind-status-threshold"
              >Status Threshold</label
            >
            <StatusThresholdSelect input-id="object-auto-bind-status-threshold" disabled />
          </div>
        </UnderConstructionOverlay>
      </div>
    </fieldset>

    <DetailCard title="Filtering Script" :wide="true">
      <div class="card-section">
        <NxslScriptEditor
          v-model="draft.autoBindFilters[0].source"
          placeholder="// NXSL script&#10;return true;"
          hint-key="business-service-object-auto-bind"
          showCompile
        />
      </div>
    </DetailCard>
  </div>
</template>

<style scoped>
.object-auto-bind-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.flag-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
  cursor: pointer;
  user-select: none;
}

.flag-row--disabled {
  opacity: 0.5;
  cursor: default;
}

.card-section {
  padding: 0.75rem;
}
</style>
