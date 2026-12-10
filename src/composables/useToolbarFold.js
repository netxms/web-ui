import { computed, inject, provide } from 'vue'
import { useWidthSteps } from '@/composables/useWidthSteps'

const TOOLBAR_FOLDED = Symbol('toolbarFolded')
const NEVER_FOLDED = computed(() => false)

/**
 * Folds the ToolbarButtons below this component (slot content included) to icon-only while the
 * element is under 32rem. Give it an element whose width does not follow its buttons (the view, a
 * pane): one that shrinks as its buttons fold would unfold them again.
 *
 * @param {import('vue').Ref<HTMLElement|null>} elementRef
 * @returns {import('vue').ComputedRef<boolean>}
 */
export function provideToolbarFold(elementRef) {
  const { isNarrow } = useWidthSteps(elementRef)
  provide(TOOLBAR_FOLDED, isNarrow)
  return isNarrow
}

/** Whether the nearest provideToolbarFold above is folded; never, without one. */
export function useToolbarFolded() {
  return inject(TOOLBAR_FOLDED, NEVER_FOLDED)
}
