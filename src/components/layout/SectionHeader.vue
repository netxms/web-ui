<script setup>
import { ref } from 'vue'
import EllipsisText from '@/components/common/EllipsisText.vue'
import { provideToolbarFold } from '@/composables/useToolbarFold'

defineProps({
  title: {
    type: String,
    required: true,
  },
  icon: {
    type: String,
    default: null,
  },
})

const header = ref(null)
provideToolbarFold(header)
</script>

<template>
  <div ref="header" class="section-header">
    <div class="section-header-info">
      <i v-if="icon" :class="icon" class="section-header-icon" />
      <EllipsisText :text="title" class="section-header-title" />
    </div>
    <div class="section-header-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
/* Wraps, as EntityDetailHeader: actions that do not fit go to their own line. */
.section-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--p-surface-border);
  background: var(--p-surface-card);
  min-height: 2.75rem;
}

.section-header-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.section-header-icon {
  font-size: 1rem;
  color: var(--p-text-muted-color);
  flex-shrink: 0;
}

.section-header-title {
  font-weight: 600;
  font-size: 0.9375rem;
  color: var(--p-text-color);
}

.section-header-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 0.25rem;
  margin-inline-start: auto;
}
</style>
