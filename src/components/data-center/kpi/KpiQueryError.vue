<script setup>
/** A failed KPI read. 409 carries the server's reason why the facility has no KPIs in the period. */
import EmptyState from '@/components/common/EmptyState.vue'
import QueryErrorState from '@/components/common/QueryErrorState.vue'

defineProps({
  error: { type: [Object, Error], required: true },
  retrying: { type: Boolean, default: false },
})

defineEmits(['retry'])
</script>

<template>
  <EmptyState
    v-if="error.status === 409"
    icon="pi pi-percentage"
    title="No KPIs for this period"
    :message="error.message"
  />
  <QueryErrorState v-else :error="error" :retrying="retrying" @retry="$emit('retry')" />
</template>
