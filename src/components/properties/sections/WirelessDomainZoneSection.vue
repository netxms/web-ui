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
  'IP addresses of access points in this domain belong to the selected zone. Nodes with the ' +
  'same addresses in that zone are considered duplicates of the access points. Select a zone ' +
  'explicitly if the access points are reported by a wireless controller bridge or are located ' +
  "in a zone other than the controller's. Duplicates found on the domain's configuration poll " +
  'are deleted while the server variable Objects.AccessPoints.DeleteDuplicateNodes is on (the ' +
  'default); otherwise they are reported with SYS_AP_DUPLICATE_NODE.'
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
