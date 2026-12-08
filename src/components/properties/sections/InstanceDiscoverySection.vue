<script setup>
import { computed } from 'vue'
import FormField from '@/components/common/FormField.vue'
import Select from 'primevue/select'
import InputText from 'primevue/inputtext'
import DetailCard from '@/components/layout/DetailCard.vue'
import NxslScriptEditor from '@/components/common/NxslScriptEditor.vue'
import ObjectPickerField from '@/components/objects/ObjectPickerField.vue'
import UnderConstructionOverlay from '@/components/common/UnderConstructionOverlay.vue'
import { PROTOTYPE_DISCOVERY_METHOD_OPTIONS } from '@/utils/objectUtils'

/* eslint-disable vue/no-mutating-props */
const props = defineProps({
  draft: { type: Object, required: true },
  object: { type: Object, required: true },
  sectionId: { type: String, required: true },
  sectionLabel: { type: String, required: true },
})

const dataLabel = computed(
  () =>
    PROTOTYPE_DISCOVERY_METHOD_OPTIONS.find((o) => o.value === props.draft.instanceDiscovery.method)
      ?.dataLabel ?? 'Discovery data',
)

// A server before netxms df9076064b sends none of these settings and takes only the method,
// on create.
const editable = computed(() => props.object.objectStatusThreshold != null)
</script>

<template>
  <component
    :is="editable ? 'div' : UnderConstructionOverlay"
    v-bind="editable ? {} : { message: 'Changing these settings needs a newer server.' }"
  >
    <div class="instance-discovery-section">
      <fieldset class="form-fieldset" :disabled="!editable">
        <legend>Instance Discovery</legend>
        <div class="form-fields">
          <div class="form-field">
            <label
              id="instance-discovery-method-label"
              class="form-label"
              for="instance-discovery-method"
            >
              Instance discovery method
            </label>
            <Select
              v-model="draft.instanceDiscovery.method"
              input-id="instance-discovery-method"
              aria-label="Instance discovery method"
              :options="PROTOTYPE_DISCOVERY_METHOD_OPTIONS"
              option-label="label"
              option-value="value"
              class="form-input"
            />
          </div>

          <FormField label="Source" group class="full-width">
            <ObjectPickerField
              v-model="draft.instanceDiscovery.source"
              empty-label="(none)"
              dialog-title="Select Source Node"
              :selectable="(o) => o.class === 'Node'"
            />
          </FormField>

          <div class="form-field">
            <label class="form-label" for="instance-discovery-data">
              {{ dataLabel }}
            </label>
            <InputText
              id="instance-discovery-data"
              v-model="draft.instanceDiscovery.data"
              class="form-input"
            />
          </div>
        </div>
      </fieldset>

      <DetailCard title="Instance Discovery Filter Script" :wide="true">
        <div class="card-section">
          <NxslScriptEditor
            v-model="draft.instanceDiscovery.filter"
            placeholder="// NXSL script&#10;return true;"
            hint-key="business-service-prototype-instance-discovery"
            :readonly="!editable"
            showCompile
          />
        </div>
      </DetailCard>
    </div>
  </component>
</template>

<style scoped>
.instance-discovery-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.card-section {
  padding: 0.75rem;
}
</style>
