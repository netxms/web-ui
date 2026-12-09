import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useWidthSteps } from '@/composables/useWidthSteps'

let resize
vi.stubGlobal(
  'ResizeObserver',
  class {
    constructor(callback) {
      resize = (width) => callback([{ contentRect: { width, height: 40 } }])
    }
    observe() {}
    disconnect() {}
  },
)

/** The observer starts once the element is in place, a tick after mounting. */
async function mountSteps() {
  let steps
  mount(
    defineComponent({
      setup() {
        const el = ref(null)
        steps = useWidthSteps(el)
        return () => h('div', { ref: el })
      },
    }),
  )
  await nextTick()
  return steps
}

describe('useWidthSteps', () => {
  it('is neither until measured', async () => {
    const { isMedium, isNarrow } = await mountSteps()
    expect([isMedium.value, isNarrow.value]).toEqual([false, false])
  })

  it('folds below 48rem and again below 32rem of the element', async () => {
    const { isMedium, isNarrow } = await mountSteps()
    const at = (width) => {
      resize(width)
      return [isMedium.value, isNarrow.value]
    }

    expect(at(768)).toEqual([false, false])
    expect(at(767)).toEqual([true, false])
    expect(at(512)).toEqual([true, false])
    expect(at(511)).toEqual([true, true])
  })
})
