<script setup>
/** An Overview zone value: the zone's name linked to the zone, its UIN muted after it. */
import AppLink from '@/components/common/AppLink.vue'
import { objectTarget } from '@/utils/routeTargets'

defineProps({
  /** From `objectZone()` in `utils/zoneDisplay.js`. */
  value: { type: Object, required: true },
})
</script>

<template>
  <template v-if="value.text">{{ value.text }}</template>
  <template v-else-if="value.zone"
    ><AppLink :to="objectTarget(value.zone)">{{ value.zone.name }}</AppLink
    >{{ ' ' }}<span class="zone-uin">({{ value.uin }})</span>{{ value.after }}</template
  >
  <template v-else>{{ value.uin }}{{ value.after }}</template>
</template>

<style scoped>
.zone-uin {
  color: var(--p-text-muted-color);
}
</style>
