import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, defineComponent, h, toValue } from 'vue'

let captured

vi.mock('@/queries/useObjectQueries', () => ({
  useObjectsByIds: (ids, options) => {
    captured = { ids, options }
    // As a partial document read through the dashboard: the summary, name and status included.
    return { objectsById: computed(() => new Map([[42, { id: 42, name: 'core-sw', status: 4 }]])) }
  },
}))
vi.mock('@/api/demoDashboardStorage', () => ({ isDemoDashboardId: () => false }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
// The cells' nav bindings import the app router, which would pull in the whole route table.
vi.mock('@/router', () => ({ default: { resolve: () => ({ href: '#' }) } }))

const StatusIndicatorWidget = (
  await import('@/components/dashboards/widgets/StatusIndicatorWidget.vue')
).default
const { provideDashboardContext } = await import('@/composables/useDashboardContext')

function mountWidget(dashboardId) {
  const config = { elements: [{ objectId: 42, label: '' }], labelType: 2 }
  const Host = defineComponent({
    setup() {
      if (dashboardId) provideDashboardContext({ dashboardId, contextObjectId: null })
      return () =>
        h(StatusIndicatorWidget, { widget: { id: 'w1', type: 'status-indicator', config } })
    },
  })
  return mount(Host)
}

beforeEach(() => {
  captured = null
})

describe('StatusIndicatorWidget', () => {
  // Legacy StatusIndicatorElement reads its objects through the dashboard since netxms c7e812ee2d.
  it('reads its objects through the dashboard it is on', () => {
    const wrapper = mountWidget(1234)

    expect(toValue(captured.ids)).toEqual([42])
    expect(toValue(captured.options.delegate)).toBe(1234)
    expect(wrapper.text()).toContain('core-sw')
  })

  it('reads them directly outside a dashboard', () => {
    mountWidget(null)

    expect(toValue(captured.options.delegate)).toBe(0)
  })
})
