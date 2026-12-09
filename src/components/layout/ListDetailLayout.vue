<script setup>
import Button from 'primevue/button'

/**
 * A list beside the detail of its open item. Below 48rem of its own width the two stack: the
 * list alone until an item is open, then the detail alone. The hidden pane stays mounted, so
 * the list keeps its filter and scroll.
 */
defineProps({
  /** An item, or a new one being created, is open in the detail. */
  detailOpen: { type: Boolean, default: false },
  /** Width of the list beside the detail. */
  listWidth: { type: String, default: '300px' },
  /**
   * Label of the bar that returns to the list when stacked, e.g. "All scripts". Leave it out
   * when the detail's own header has Back.
   */
  backLabel: { type: String, default: null },
})

const emit = defineEmits(['back'])
</script>

<template>
  <div class="list-detail">
    <div class="list-detail__panes" :class="{ 'list-detail__panes--open': detailOpen }">
      <div class="list-detail__list" :style="{ width: listWidth }">
        <slot name="list" />
      </div>
      <div class="list-detail__detail">
        <div v-if="backLabel && detailOpen" class="list-detail__back">
          <Button
            :label="backLabel"
            icon="pi pi-arrow-left"
            severity="secondary"
            text
            size="small"
            @click="emit('back')"
          />
        </div>
        <slot name="detail" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* A container cannot query itself, hence the inner element. */
.list-detail {
  container-type: inline-size;
  height: 100%;
  min-height: 0;
}

.list-detail__panes {
  display: flex;
  height: 100%;
  min-height: 0;
}

.list-detail__list {
  flex-shrink: 0;
  border-right: 1px solid var(--p-surface-border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--p-surface-card);
}

.list-detail__detail {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.list-detail__back {
  display: none;
  flex-shrink: 0;
  padding: 0.25rem 0.5rem;
  border-bottom: 1px solid var(--p-surface-border);
  background: var(--p-surface-card);
}

@container (width < 48rem) {
  .list-detail__list {
    /* Overrides the inline list width. */
    width: auto !important;
    flex: 1;
    border-right: none;
  }

  .list-detail__panes:not(.list-detail__panes--open) .list-detail__detail,
  .list-detail__panes--open .list-detail__list {
    display: none;
  }

  .list-detail__back {
    display: block;
  }
}
</style>
