import { onBeforeUnmount, ref, watch } from 'vue'

/**
 * For a one-line element that ends in an ellipsis: whether it cuts its text, and the text's full
 * width in px (0 until measured). Measured when the element resizes and when the text changes.
 *
 * @param {import('vue').Ref<HTMLElement|null>} elementRef
 * @param {() => string} text
 */
export function useTextTruncation(elementRef, text) {
  const isTruncated = ref(false)
  const fullWidth = ref(0)
  let observer = null

  function measure() {
    const el = elementRef.value
    if (!el) return
    fullWidth.value = el.scrollWidth
    isTruncated.value = el.scrollWidth > el.clientWidth
  }

  function disconnect() {
    observer?.disconnect()
    observer = null
  }

  watch(
    elementRef,
    (el) => {
      disconnect()
      if (!el || typeof ResizeObserver === 'undefined') return
      observer = new ResizeObserver(measure)
      observer.observe(el)
    },
    { immediate: true },
  )
  watch(text, measure, { flush: 'post' })
  onBeforeUnmount(disconnect)

  return { isTruncated, fullWidth }
}
