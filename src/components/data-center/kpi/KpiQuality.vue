<script setup>
/** Quality of a value; anything but a measured one is colored. */
import { kpiText } from '@/utils/kpiDisplay'

defineProps({
  quality: { type: String, default: null },
})

const TONE = {
  PROXY: 'minor',
  ESTIMATED: 'warning',
  INTERPOLATED: 'unknown',
  MISSING: 'critical',
}

function toneStyle(quality) {
  const tone = TONE[quality]
  return tone
    ? {
        background: `var(--netxms-status-${tone}-bg)`,
        color: `var(--netxms-status-${tone}-text)`,
      }
    : null
}
</script>

<template>
  <span v-if="quality" class="kpi-quality" :style="toneStyle(quality)">
    {{ kpiText('quality', quality) }}
  </span>
</template>

<style scoped>
.kpi-quality {
  padding: 0.05rem 0.35rem;
  border-radius: var(--p-border-radius-sm);
  font-size: 0.75rem;
  white-space: nowrap;
}
</style>
