import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, ref, toValue } from 'vue'
import PrimeVue from 'primevue/config'
import Tooltip from 'primevue/tooltip'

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

const ObjectHeader = (await import('../ObjectHeader.vue')).default

const NODE = { id: 42, name: 'gw-01', class: 'Node', status: 0, parents: [7] }
const PARENT = { id: 7, name: 'Branch office', class: 'Container', status: 0 }
const ACTIONS = [{ id: 'poll', label: 'Poll', icon: 'pi pi-refresh', command: vi.fn() }]

function mountHeader() {
  return mount(ObjectHeader, {
    props: { object: NODE, actions: ACTIONS, toolsMenuItems: [{ label: 'Delete' }] },
    global: {
      plugins: [PrimeVue],
      directives: { tooltip: Tooltip },
      stubs: { ObjectIcon: true, ActionContextMenu: true },
    },
  })
}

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
