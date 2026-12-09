import { computed } from 'vue'
import { useElementSize } from '@/composables/useElementSize'

/** rem: views fold at two widths of their own, "medium" below 48rem and "narrow" below 32rem. */
export const MEDIUM_WIDTH_REM = 48
export const NARROW_WIDTH_REM = 32

/** px per rem: the root font size, which a container query's rem follows too. */
export function rootFontPx() {
  return parseFloat(globalThis.getComputedStyle?.(document.documentElement).fontSize) || 16
}

/**
 * Which of the two widths an element is under, for folds CSS cannot make on its own (a menu's
 * items, a tooltip that only the folded form needs). Both are false until it is measured.
 *
 * @param {import('vue').Ref<HTMLElement|null>} elementRef
 */
export function useWidthSteps(elementRef) {
  const { width } = useElementSize(elementRef)
  const rem = rootFontPx()
  return {
    /** Below 48rem, narrow included. */
    isMedium: computed(() => width.value > 0 && width.value < MEDIUM_WIDTH_REM * rem),
    isNarrow: computed(() => width.value > 0 && width.value < NARROW_WIDTH_REM * rem),
  }
}
