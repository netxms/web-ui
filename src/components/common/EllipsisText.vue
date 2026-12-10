<script setup>
/** One line of text that ends in an ellipsis when it does not fit, with a tooltip only then. */
import { ref } from 'vue'
import { useTextTruncation } from '@/composables/useTextTruncation'

const props = defineProps({
  text: { type: String, default: '' },
})

const element = ref(null)
const { isTruncated } = useTextTruncation(element, () => props.text)
</script>

<template>
  <span ref="element" v-tooltip.bottom="isTruncated ? text : null" class="ellipsis-text">{{
    text
  }}</span>
</template>

<style scoped>
.ellipsis-text {
  display: inline-block;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  vertical-align: bottom;
}
</style>
