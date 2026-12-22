<script setup>
import { computed } from 'vue'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import FormField from '@/components/common/FormField.vue'
import { useComputationProviders } from '@/queries/useDataCenterQueries'
import { LIMITS, NO_PROVIDER_LABEL, computationProviderOptions } from '@/utils/dataCenterProperties'

/* eslint-disable vue/no-mutating-props */
const props = defineProps({
  draft: { type: Object, required: true },
  object: { type: Object, required: true },
  sectionId: { type: String, required: true },
  sectionLabel: { type: String, required: true },
})

const { data: providers, isLoading, isError } = useComputationProviders()
const providerOptions = computed(() =>
  computationProviderOptions(providers.value, props.object.facility?.providerId ?? ''),
)
</script>

<template>
  <div class="data-center-section">
    <fieldset class="form-fieldset">
      <legend>KPI Engine</legend>
      <div class="form-fields">
        <FormField
          label="Computation provider"
          :error="isError ? 'Cannot read the list of providers from the server.' : ''"
          v-slot="{ id, describedBy }"
        >
          <Select
            v-model="draft.facility.providerId"
            :input-id="id"
            :options="providerOptions"
            :placeholder="NO_PROVIDER_LABEL"
            option-label="label"
            option-value="value"
            :loading="isLoading"
            :aria-describedby="describedBy"
            class="provider-input"
          />
        </FormField>
        <FormField
          label="Settlement lag"
          hint="Days a provisional day waits before it is settled."
          v-slot="{ id, describedBy }"
        >
          <div class="number-row">
            <InputNumber
              v-model="draft.facility.settlementLag"
              :input-id="id"
              :min="LIMITS.settlementLag.min"
              :max="LIMITS.settlementLag.max"
              :allow-empty="false"
              :aria-describedby="describedBy"
              show-buttons
              class="number-input"
            />
            <span class="unit">days</span>
          </div>
        </FormField>
      </div>
    </fieldset>
  </div>
</template>

<style src="./dataCenterSection.css" scoped />

<style scoped>
.provider-input {
  width: 26rem;
  max-width: 100%;
}
</style>
