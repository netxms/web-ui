<script setup>
import { ref } from 'vue'
import Button from 'primevue/button'
import EllipsisText from '@/components/common/EllipsisText.vue'
import { provideToolbarFold } from '@/composables/useToolbarFold'

defineProps({
  title: {
    type: String,
    required: true,
  },
  subtitle: {
    type: String,
    default: null,
  },
  backLabel: {
    type: String,
    default: 'Back',
  },
})

const emit = defineEmits(['back'])

const header = ref(null)
provideToolbarFold(header)
</script>

<template>
  <div ref="header" class="entity-detail-header">
    <div class="entity-detail-header-left">
      <Button
        :aria-label="backLabel"
        icon="pi pi-arrow-left"
        severity="secondary"
        text
        rounded
        size="small"
        class="back-button"
        @click="emit('back')"
      />
      <div class="entity-detail-header-info">
        <EllipsisText :text="title" class="entity-detail-header-title" />
        <EllipsisText v-if="subtitle" :text="subtitle" class="entity-detail-header-subtitle" />
      </div>
    </div>
    <div class="entity-detail-header-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
/* Wraps, so actions that do not fit go to their own line rather than squeezing out the title. */
.entity-detail-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--p-surface-border);
  background: var(--p-surface-card);
  min-height: 2.75rem;
}

.entity-detail-header-left {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-width: 0;
}

.back-button {
  flex-shrink: 0;
}

.entity-detail-header-info {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  min-width: 0;
}

.entity-detail-header-title {
  font-weight: 600;
  font-size: 0.9375rem;
  color: var(--p-text-color);
}

/* The title gives way to the subtitle last. */
.entity-detail-header-subtitle {
  flex-shrink: 100;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.entity-detail-header-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 0.25rem;
  margin-inline-start: auto;
}
</style>
