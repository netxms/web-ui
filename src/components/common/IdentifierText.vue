<script setup>
/**
 * A host name, FQDN, OID or address that wraps only after a dot or an @, never inside a label
 * (`dc-alpha` stays whole). A label longer than the whole line still wraps inside, as a last
 * resort.
 */
import { computed } from 'vue'

const props = defineProps({
  value: { type: String, required: true },
})

const segments = computed(() => props.value.split(/(?<=[.@])/))
</script>

<template>
  <span class="identifier-text"
    ><span v-for="(segment, index) in segments" :key="index" class="identifier-text__segment">{{
      segment
    }}</span></span
  >
</template>

<style scoped>
/* Atomic inline boxes: a line may end between them, and only inside one too long for a line. */
.identifier-text__segment {
  display: inline-block;
  max-width: 100%;
  overflow-wrap: anywhere;
}
</style>
