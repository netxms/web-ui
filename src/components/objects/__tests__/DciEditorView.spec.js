import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import DciEditorView from '../DciEditorView.vue'

// Swapped per test: an item or a table DCI.
const config = ref(null)

vi.mock('@/queries/useDciConfigQueries', () => ({
  useDciConfig: () => ({
    data: config,
    isLoading: ref(false),
    error: ref(null),
    isFetching: ref(false),
    refetch: vi.fn(),
  }),
  useCreateDci: () => ({ mutateAsync: vi.fn() }),
  useUpdateDci: () => ({ mutateAsync: vi.fn() }),
}))

function mountEditor(type, initialTab) {
  config.value = {
    id: 5,
    type,
    name: 'Metric',
    description: 'DCI',
    instanceDiscoveryMethod: 'none',
  }
  return mount(DciEditorView, {
    props: { objectId: 100, dciId: 5, initialTab },
    global: {
      plugins: [PrimeVue],
      stubs: {
        DciGeneralTab: true,
        DciColumnsTab: true,
        DciProcessingTab: true,
        DciInstanceDiscoveryTab: true,
        DciPerformanceViewTab: true,
        DciOtherOptionsTab: true,
        DciClassificationTab: true,
        DciAccessControlTab: true,
      },
    },
  })
}

const tabLabels = (wrapper) => wrapper.findAll('[role="tab"]').map((t) => t.text())
const activeTab = (wrapper) => wrapper.find('[role="tab"][aria-selected="true"]').text()

describe('DciEditorView tabs', () => {
  it('places Instance Discovery between Processing and Performance View, as legacy does', async () => {
    const wrapper = mountEditor('item')
    await flushPromises()

    expect(tabLabels(wrapper)).toEqual([
      'General',
      'Processing',
      'Instance Discovery',
      'Performance View',
      'Other Options',
      'Classification',
      'Access Control',
    ])
  })

  it('has Instance Discovery for table DCIs too', async () => {
    const wrapper = mountEditor('table')
    await flushPromises()

    expect(tabLabels(wrapper)).toContain('Instance Discovery')
    expect(tabLabels(wrapper)).not.toContain('Performance View')
  })

  it('puts Columns after General on a table DCI only, as legacy does', async () => {
    const table = mountEditor('table')
    await flushPromises()
    expect(tabLabels(table).slice(0, 3)).toEqual(['General', 'Columns', 'Processing'])

    const item = mountEditor('item')
    await flushPromises()
    expect(tabLabels(item)).not.toContain('Columns')
  })

  it('opens the tab ?tab=columns names', async () => {
    const wrapper = mountEditor('table', 'columns')
    await flushPromises()

    expect(activeTab(wrapper)).toBe('Columns')
  })

  it('opens the tab ?tab=instanceDiscovery names', async () => {
    const wrapper = mountEditor('item', 'instanceDiscovery')
    await flushPromises()

    expect(activeTab(wrapper)).toBe('Instance Discovery')
  })
})
