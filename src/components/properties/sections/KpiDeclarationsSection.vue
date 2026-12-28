<script setup>
import { computed, ref } from 'vue'
import KpiDeclarations from '@/components/data-center/kpi/KpiDeclarations.vue'
import KpiRecompute from '@/components/data-center/kpi/KpiRecompute.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { isDemoDataCenterId } from '@/api/dataCenterApi'
import { hasObjectRight } from '@/auth/objectAccessRights'

const props = defineProps({
  draft: { type: Object, required: true },
  object: { type: Object, required: true },
  sectionId: { type: String, required: true },
  sectionLabel: { type: String, required: true },
})

const recompute = ref(null)
const isDemo = computed(() => isDemoDataCenterId(props.object.id))
const canManage = computed(() => hasObjectRight(props.object, 'MANAGE_KPI'))
</script>

<template>
  <EmptyState
    v-if="isDemo"
    message="Declarations are stored on the server, which does not have this facility."
  />
  <div v-else class="data-center-section">
    <p v-if="canManage" class="section-hint">Changes here apply immediately.</p>
    <KpiRecompute ref="recompute" :facility-id="object.id" />
    <KpiDeclarations
      :facility-id="object.id"
      :can-manage="canManage"
      @changed="recompute?.declarationChanged($event)"
    />
  </div>
</template>

<style src="./dataCenterSection.css" scoped />
