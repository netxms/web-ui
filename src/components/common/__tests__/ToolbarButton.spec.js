import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import ToolbarButton from '../ToolbarButton.vue'
import { provideToolbarFold } from '@/composables/useToolbarFold'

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

/** Records the tooltip text on the element, as PrimeVue's would show it. */
const tooltip = {
  mounted: (el, { value }) => (el.dataset.tooltip = value ?? ''),
  updated: (el, { value }) => (el.dataset.tooltip = value ?? ''),
}

const Toolbar = defineComponent({
  setup(_, { slots }) {
    const el = ref(null)
    provideToolbarFold(el)
    return () => h('div', { ref: el }, slots.default())
  },
})

/** The buttons inside a toolbar `width` px wide; no width means no toolbar around them. */
async function mountButtons(buttons, width) {
  const content = () => buttons.map((props) => h(ToolbarButton, props))
  const wrapper = mount(
    width ? () => h(Toolbar, null, { default: content }) : { render: content },
    {
      global: { plugins: [PrimeVue], directives: { tooltip } },
    },
  )
  await nextTick()
  if (width) resize(width)
  await nextTick()
  return wrapper.findAll('button').map((b) => ({
    text: b.text(),
    name: b.attributes('aria-label'),
    tooltip: b.attributes('data-tooltip'),
  }))
}

const EXPORT = { label: 'Export', icon: 'pi pi-file-export', severity: 'secondary', text: true }

describe('ToolbarButton', () => {
  it('shows its label while the toolbar is 32rem or wider', async () => {
    const [button] = await mountButtons([{ ...EXPORT, tooltip: 'Export to CSV' }], 512)
    expect(button).toEqual({ text: 'Export', name: 'Export', tooltip: 'Export to CSV' })
  })

  it('goes icon-only below 32rem, its label the tooltip and the accessible name', async () => {
    const [plain, withTooltip] = await mountButtons(
      [EXPORT, { ...EXPORT, label: 'Save As', tooltip: 'Save as new script' }],
      511,
    )
    expect(plain).toEqual({ text: '', name: 'Export', tooltip: 'Export' })
    expect(withTooltip).toEqual({ text: '', name: 'Save As', tooltip: 'Save as new script' })
  })

  it('keeps the label of a filled primary button and of one marked keep-label', async () => {
    const buttons = await mountButtons(
      [
        { label: 'Add Rule', icon: 'pi pi-plus' },
        { label: 'Save', icon: 'pi pi-check', severity: 'primary' },
        { ...EXPORT, keepLabel: true },
        { label: 'Save All', icon: 'pi pi-check', severity: 'primary', outlined: true },
      ],
      300,
    )
    expect(buttons.map((b) => b.text)).toEqual(['Add Rule', 'Save', 'Export', ''])
  })

  it('never folds outside a toolbar that provides the fold', async () => {
    const [button] = await mountButtons([EXPORT])
    expect(button.text).toBe('Export')
  })

  it('stays unfolded until the toolbar is measured', async () => {
    const [button] = await mountButtons([EXPORT], 0)
    expect(button.text).toBe('Export')
  })
})
