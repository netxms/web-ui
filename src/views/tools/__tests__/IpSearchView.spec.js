import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref, toValue } from 'vue'
import { mount } from '@vue/test-utils'

const state = vi.hoisted(() => ({ search: null, refetch: null, replace: null, zoning: false }))
const route = reactive({ query: {} })

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal()),
  useRoute: () => route,
  useRouter: () => ({ replace: state.replace }),
}))
vi.mock('@/queries/useFindQueries', () => ({
  useIpAddressSearch: (ip, zone) => {
    state.search = computed(() => [toValue(ip), toValue(zone)])
    return { data: ref([]), isFetching: ref(false), error: ref(null), refetch: state.refetch }
  },
}))
vi.mock('@/queries/useServerQueries', () => ({
  useZoningEnabled: () => computed(() => state.zoning),
}))
vi.mock('@/queries/useObjectQueries', () => ({
  useZoneNames: () =>
    computed(
      () =>
        new Map([
          [100, 'DMZ'],
          [0, 'Default'],
        ]),
    ),
}))

import IpSearchView from '../IpSearchView.vue'

const Select = {
  props: ['modelValue', 'options'],
  emits: ['update:modelValue'],
  template: '<div class="zone-stub" />',
}

function mountView(query = {}) {
  route.query = query
  return mount(IpSearchView, {
    global: {
      stubs: {
        Select,
        InputText: {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template:
            '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        Button: { template: '<button />' },
        EmptyState: { template: '<div class="empty-stub" />' },
        ConnectionPointTable: { template: '<div class="table-stub" />' },
      },
    },
  })
}

beforeEach(() => {
  state.refetch = vi.fn()
  state.replace = vi.fn()
  state.zoning = false
})

describe('IpSearchView', () => {
  it('prompts for an address and shows no zone picker on a server without zoning', () => {
    const view = mountView()
    expect(view.find('.empty-stub').exists()).toBe(true)
    expect(view.find('.table-stub').exists()).toBe(false)
    expect(view.find('.zone-stub').exists()).toBe(false)
  })

  it('searches for what the URL says', () => {
    const view = mountView({ ip: '10.0.0.1', zone: '100' })
    expect(state.search.value).toEqual(['10.0.0.1', 100])
    expect(view.find('input').element.value).toBe('10.0.0.1')
    expect(view.find('.table-stub').exists()).toBe(true)
  })

  it('submits the trimmed address and the picked zone to the URL', async () => {
    state.zoning = true
    const view = mountView()
    expect(view.findComponent(Select).props('options')).toEqual([
      { value: 0, label: 'Default (0)' },
      { value: 100, label: 'DMZ (100)' },
    ])
    await view.find('input').setValue(' 10.0.0.1 ')
    view.findComponent(Select).vm.$emit('update:modelValue', 100)
    await view.find('input').trigger('keydown.enter')
    expect(state.replace).toHaveBeenCalledWith(
      expect.objectContaining({ query: { ip: '10.0.0.1', zone: '100' } }),
    )
  })

  it('repeats the search when nothing changed, and ignores an empty field', async () => {
    const view = mountView({ ip: '10.0.0.1' })
    await view.find('button').trigger('click')
    expect(state.refetch).toHaveBeenCalledOnce()
    await view.find('input').setValue('  ')
    await view.find('button').trigger('click')
    expect(state.refetch).toHaveBeenCalledOnce()
    expect(state.replace).not.toHaveBeenCalled()
  })
})
