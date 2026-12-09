import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, nextTick, ref, toValue } from 'vue'
import PrimeVue from 'primevue/config'

/** What the object query holds per id: the last document read and the last error. */
const queries = ref({})

vi.mock('@/queries/useObjectQueries', () => ({
  useObject: (id) => ({
    data: computed(() => queries.value[toValue(id)]?.data),
    error: computed(() => queries.value[toValue(id)]?.error ?? null),
  }),
}))
vi.mock('@/composables/useNavTarget', () => ({
  useNavTarget: () => ({
    linkBindings: (target) => ({ href: `/infrastructure/${target.params.objectId}` }),
  }),
}))

/** One callback per watched element; `resizeTo` reports a new width for it. */
const observers = new Map()
vi.stubGlobal(
  'ResizeObserver',
  class {
    constructor(callback) {
      this.callback = callback
    }
    observe(el) {
      observers.set(el, this.callback)
    }
    disconnect() {}
  },
)
const resizeTo = (el, width) => observers.get(el)?.([{ contentRect: { width, height: 40 } }])

/** Keeps the tooltip's text on the element, where a spec can read it. */
function recordTooltip(el, { value }) {
  el.dataset.tooltip = value ?? ''
}
const tooltip = { mounted: recordTooltip, updated: recordTooltip }

const ObjectHeader = (await import('../ObjectHeader.vue')).default

const NODE = { id: 42, name: 'gw-01', class: 'Node', status: 0, parents: [7] }
const PARENT = { id: 7, name: 'Branch office', class: 'Container', status: 0 }
const POLL = { id: 'poll', label: 'Poll', icon: 'pi pi-refresh', command: vi.fn() }
const ACTIONS = [POLL]
// The promoted button is one of the menu's own items.
const MENU = [
  { id: 'open', label: 'Open' },
  { separator: true },
  POLL,
  { separator: true },
  { id: 'delete', label: 'Delete' },
]

function mountHeader(props = {}) {
  return mount(ObjectHeader, {
    props: { object: NODE, actions: ACTIONS, toolsMenuItems: MENU, ...props },
    global: {
      plugins: [PrimeVue],
      directives: { tooltip },
      stubs: { ObjectIcon: true, ActionContextMenu: true },
    },
  })
}

async function resizeHeader(wrapper, width) {
  // The observer starts once the header is in place, a tick after mounting.
  await nextTick()
  resizeTo(wrapper.get('.object-header').element, width)
  await nextTick()
}

const menuLabels = (wrapper) =>
  wrapper
    .findAllComponents({ name: 'ActionContextMenu' })
    .at(-1)
    .props('items')
    .map((item) => (item.separator ? '|' : item.label))

const actionsButton = (wrapper) =>
  wrapper.findAll('button').find((button) => button.text() === 'Actions')

beforeEach(() => {
  queries.value = { 42: { data: NODE }, 7: { data: PARENT } }
})

describe('ObjectHeader', () => {
  it('shows the status and live actions while the object is readable', () => {
    const wrapper = mountHeader()
    expect(wrapper.find('.object-header-status').text()).toBe('Normal')
    expect(wrapper.find('.object-gone-banner').exists()).toBe(false)
    expect(actionsButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('marks an object deleted while on screen, turns its actions off and offers the parent', async () => {
    const wrapper = mountHeader()
    queries.value = { ...queries.value, 42: { data: NODE, error: { status: 404 } } }
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.object-header-status').exists()).toBe(false)
    expect(wrapper.find('.object-header-gone').text()).toBe('Deleted')
    const banner = wrapper.get('.object-gone-banner')
    expect(banner.text()).toContain('This object was deleted.')
    expect(banner.text()).toContain('last copy the console read')
    const parentLink = banner.get('a')
    expect(parentLink.text()).toBe('Go to Branch office')
    expect(parentLink.attributes('href')).toBe('/infrastructure/7')
    expect(actionsButton(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.get('button[aria-label="Poll"]').attributes('disabled')).toBeDefined()
  })

  it('says so when the object is no longer readable', async () => {
    const wrapper = mountHeader()
    queries.value = { ...queries.value, 42: { data: NODE, error: { status: 403 } } }
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.object-header-gone').text()).toBe('No access')
    expect(wrapper.get('.object-gone-banner').text()).toContain(
      'You can no longer read this object.',
    )
  })

  it('offers no parent it cannot read', async () => {
    const wrapper = mountHeader()
    queries.value = { 42: { data: NODE, error: { status: 404 } } }
    await wrapper.vm.$nextTick()

    expect(wrapper.get('.object-gone-banner').find('a').exists()).toBe(false)
  })
})

describe('ObjectHeader in a narrower view', () => {
  it('keeps every chip and label as wide as it is', async () => {
    const wrapper = mountHeader({ object: { ...NODE, isInMaintenanceMode: true } })
    await resizeHeader(wrapper, 900)

    expect(wrapper.find('.sr-only').exists()).toBe(false)
    expect(wrapper.get('.object-header-status').attributes('data-tooltip')).toBe('')
    expect(menuLabels(wrapper)).toEqual(['Open', '|', 'Poll', '|', 'Delete'])
  })

  it('below 48rem shows the chips as icons, status as its dot, labels in tooltips', async () => {
    const wrapper = mountHeader({ object: { ...NODE, isInMaintenanceMode: true } })
    await resizeHeader(wrapper, 600)

    expect(wrapper.get('.object-header').classes()).toContain('object-header--medium')
    const status = wrapper.get('.object-header-status')
    // Still read out, and still what the status checks find.
    expect(status.text()).toBe('Normal')
    expect(status.get('span').classes()).toContain('sr-only')
    expect(status.attributes('data-tooltip')).toBe('Normal')
    expect(wrapper.get('.object-header-maintenance span').classes()).toContain('sr-only')
    expect(wrapper.find('button[aria-label="Poll"]').exists()).toBe(true)
  })

  it('below 32rem moves the promoted buttons to the top of Actions', async () => {
    const wrapper = mountHeader()
    await resizeHeader(wrapper, 400)

    expect(wrapper.find('button[aria-label="Poll"]').exists()).toBe(false)
    expect(actionsButton(wrapper).exists()).toBe(true)
    expect(menuLabels(wrapper)).toEqual(['Poll', '|', 'Open', '|', 'Delete'])
  })

  it('names the whole object in a tooltip only when the name is cut', async () => {
    const wrapper = mountHeader()
    await nextTick()
    const name = wrapper.get('.object-header-name').element
    const cut = (text, box) => {
      Object.defineProperty(name, 'scrollWidth', { configurable: true, value: text })
      Object.defineProperty(name, 'clientWidth', { configurable: true, value: box })
      resizeTo(name)
      return nextTick()
    }

    await cut(60, 60)
    expect(name.dataset.tooltip).toBe('')

    await cut(260, 128)
    expect(name.dataset.tooltip).toBe('gw-01')
  })
})
