import { describe, it, expect, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import EllipsisText from '../EllipsisText.vue'

let resize
vi.stubGlobal(
  'ResizeObserver',
  class {
    constructor(callback) {
      resize = callback
    }
    observe() {}
    disconnect() {}
  },
)

const tooltip = {
  mounted: (el, { value }) => (el.dataset.tooltip = value ?? ''),
  updated: (el, { value }) => (el.dataset.tooltip = value ?? ''),
}

/** The tooltip once the element is `clientWidth` px wide and its text needs `scrollWidth`. */
async function tooltipAt(clientWidth, scrollWidth) {
  const wrapper = mount(EllipsisText, {
    props: { text: 'Platform Peer to Server User' },
    global: { directives: { tooltip } },
  })
  await nextTick()
  Object.defineProperties(wrapper.element, {
    clientWidth: { value: clientWidth },
    scrollWidth: { value: scrollWidth },
  })
  resize()
  await nextTick()
  return wrapper.attributes('data-tooltip')
}

describe('EllipsisText', () => {
  it('has no tooltip while the text fits', async () => {
    expect(await tooltipAt(200, 200)).toBe('')
  })

  it('shows the whole text in a tooltip once it is cut', async () => {
    expect(await tooltipAt(120, 200)).toBe('Platform Peer to Server User')
  })
})
