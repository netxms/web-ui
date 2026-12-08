<script setup>
import { computed } from 'vue'
import Select from 'primevue/select'
import FormField from '@/components/common/FormField.vue'
import { useZoneNames } from '@/queries/useObjectQueries'
import { wirelessDomainZoneOptions } from '@/utils/zoneDisplay'

/* eslint-disable vue/no-mutating-props */
const props = defineProps({
  draft: { type: Object, required: true },
  object: { type: Object, required: true },
  sectionId: { type: String, required: true },
  sectionLabel: { type: String, required: true },
})

const zoneNames = useZoneNames()

const options = computed(() => wirelessDomainZoneOptions(props.object.zoneUIN, zoneNames.value))

const HINT =
  "Nodes in this zone with an access point's IP address count as its duplicates and are " +
  "deleted, by default, on the domain's next configuration poll. Pick a zone if the access " +
  "points sit behind a controller bridge or in a zone other than the controller's."
</script>

<template>
  <div class="data-center-section">
    <fieldset class="form-fieldset">
      <legend>Access Points</legend>
      <div class="form-fields">
        <FormField label="Zone of access points" :hint="HINT" v-slot="{ id, describedBy }">
          <Select
            v-model="draft.zoneUIN"
            :input-id="id"
            :options="options"
            option-label="label"
            option-value="value"
            :aria-describedby="describedBy"
            aria-label="Zone of access points"
            class="select-input"
          />
        </FormField>
      </div>
    </fieldset>
  </div>
</template>

<style src="./dataCenterSection.css" scoped />
