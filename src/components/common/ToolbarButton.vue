<script setup>
/**
 * A toolbar Button that shows only its icon while the toolbar is folded (provideToolbarFold): the
 * label moves to the tooltip and stays the accessible name. A filled primary button is the
 * view's main action and keeps its label, as does one marked `keep-label`. Other Button props and
 * listeners pass through; give a tooltip as the prop, not as v-tooltip.
 */
import { computed } from 'vue'
import Button from 'primevue/button'
import { useToolbarFolded } from '@/composables/useToolbarFold'

const props = defineProps({
  label: { type: String, required: true },
  icon: { type: String, required: true },
  tooltip: { type: String, default: null },
  severity: { type: String, default: undefined },
  text: { type: Boolean, default: false },
  outlined: { type: Boolean, default: false },
  keepLabel: { type: Boolean, default: false },
})

const folded = useToolbarFolded()

const isPrimary = computed(
  () => !props.text && !props.outlined && (!props.severity || props.severity === 'primary'),
)
const iconOnly = computed(() => folded.value && !props.keepLabel && !isPrimary.value)
</script>

<template>
  <Button
    v-tooltip.bottom="iconOnly ? tooltip || label : tooltip"
    :label="iconOnly ? undefined : label"
    v-bind="iconOnly ? { 'aria-label': label } : {}"
    :icon="icon"
    :severity="severity"
    :text="text"
    :outlined="outlined"
  />
</template>
