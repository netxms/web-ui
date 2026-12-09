import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useTextTruncation } from '@/composables/useTextTruncation'

let resize
vi.stubGlobal(
  'ResizeObserver',
  class {
    constructor(callback) {
      resize = () => callback([])
    }
    observe() {}
    disconnect() {}
  },
)

/** jsdom lays nothing out: the text's width and the box's are set by hand. */
function setWidths(el, { text, box }) {
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: Math.max(text, box) })
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: box })
}

/** The observer starts once the element is in place, a tick after mounting. */
async function mountName(initial) {
  const text = ref(initial)
  let result
  const wrapper = mount(
    defineComponent({
      setup() {
        const el = ref(null)
        result = useTextTruncation(el, () => text.value)
        return () => h('span', { ref: el }, text.value)
      },
    }),
  )
  await nextTick()
  return { el: wrapper.element, text, result }
}

describe('useTextTruncation', () => {
  it('measures the full text and whether the box cuts it', async () => {
    const { el, result } = await mountName('web-01.dc-alpha.example.com')

    setWidths(el, { text: 210, box: 210 })
    resize()
    expect(result.isTruncated.value).toBe(false)
    expect(result.fullWidth.value).toBe(210)

    setWidths(el, { text: 210, box: 128 })
    resize()
    expect(result.isTruncated.value).toBe(true)
    expect(result.fullWidth.value).toBe(210)
  })

  it('measures again when the text changes in a box of the same size', async () => {
    const { el, text, result } = await mountName('db-1')
    setWidths(el, { text: 40, box: 128 })
    resize()
    expect(result.isTruncated.value).toBe(false)

    setWidths(el, { text: 300, box: 128 })
    text.value = 'a-much-longer-name.example.com'
    await nextTick()

    expect(result.isTruncated.value).toBe(true)
  })
})
