<script setup>
import { computed, ref } from 'vue'
import KpiMeteringProfile from '@/components/data-center/kpi/KpiMeteringProfile.vue'
import KpiComputation from '@/components/data-center/kpi/KpiComputation.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { isDemoDataCenterId } from '@/api/dataCenterApi'
import { hasObjectRight } from '@/auth/objectAccessRights'

const props = defineProps({
  draft: { type: Object, required: true },
  object: { type: Object, required: true },
  sectionId: { type: String, required: true },
  sectionLabel: { type: String, required: true },
})

const computation = ref(null)
const isDemo = computed(() => isDemoDataCenterId(props.object.id))
const canManage = computed(() => hasObjectRight(props.object, 'MANAGE_KPI'))
</script>

<template>
  <EmptyState
    v-if="isDemo"
    message="The metering profile is stored on the server, which does not have this facility."
  />
  <div v-else class="data-center-section">
    <p v-if="canManage" class="section-hint">Changes here apply immediately.</p>
    <KpiComputation ref="computation" :facility-id="object.id" />
    <KpiMeteringProfile
      :facility-id="object.id"
      :can-manage="canManage"
      @changed="computation?.profileChanged($event)"
    />
  </div>
</template>

<style src="./dataCenterSection.css" scoped />
