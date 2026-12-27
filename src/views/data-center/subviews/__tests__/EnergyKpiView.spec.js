import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { ref, toValue } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import KpiGapMap from '@/components/data-center/kpi/KpiGapMap.vue'
import KpiPeriodSelect from '@/components/data-center/kpi/KpiPeriodSelect.vue'
import KpiResults from '@/components/data-center/kpi/KpiResults.vue'
import EnergyKpiView from '../EnergyKpiView.vue'

const status = ref(null)
const asked = {}

function query(name, data) {
  return (id, range) => {
    asked[name] = () => ({ id: toValue(id), range: toValue(range) })
    return {
      data,
      error: ref(null),
      isError: ref(false),
      isFetching: ref(false),
      refetch: vi.fn(),
    }
  }
}

vi.mock('@/queries/useKpiQueries', () => ({
  useKpiStatus: (id) => query('status', status)(id),
  useKpiWindow: (id, range) => query('window', ref(null))(id, range),
  useKpiGapMap: (id, range) => query('gapMap', ref(null))(id, range),
}))

let router

async function render(path, id = 7) {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/infrastructure/:id?/:view?',
        name: 'infrastructure',
        component: { template: '<div />' },
      },
    ],
  })
  await router.push(path)
  const wrapper = shallowMount(EnergyKpiView, {
    props: { object: { id, class: 'Facility', name: 'DC-1' } },
    global: {
      plugins: [router],
      stubs: { AppLink: { props: ['to'], template: '<a><slot /></a>' } },
    },
  })
  await flushPromises()
  return wrapper
}

const PAGE = '/infrastructure/7/energyKpi'

describe('EnergyKpiView', () => {
  beforeEach(() => {
    status.value = { enabled: true, skipReason: null, providerId: 'kpidirect', provisionalDays: 5 }
  })

  it('reads only what the open section shows', async () => {
    const results = await render(PAGE)
    expect(results.findComponent(KpiResults).exists()).toBe(true)
    expect(asked.window()).toEqual({ id: 7, range: {} })
    expect(asked.gapMap().id).toBeNull()

    const gaps = await render(`${PAGE}?section=gaps&slot=eed.edc`)
    expect(gaps.findComponent(KpiGapMap).props('selectedSlot')).toBe('eed.edc')
    expect(asked.window().id).toBeNull()
    expect(asked.gapMap().id).toBe(7)
  })

  it('keeps the period in the URL beside the section', async () => {
    const wrapper = await render(`${PAGE}?section=gaps`)
    const custom = { preset: 'custom', from: '2026-03-01', to: '2026-03-31' }
    wrapper.findComponent(KpiPeriodSelect).vm.$emit('update:modelValue', custom)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({
      section: 'gaps',
      period: 'custom',
      from: '2026-03-01',
      to: '2026-03-31',
    })
    expect(asked.gapMap().range).toEqual({ from: '2026-03-01', to: '2026-03-31' })
  })

  it('says why the engine does not run, with a way to enable it', async () => {
    status.value = { enabled: false, skipReason: 'ENGINE_DISABLED', provisionalDays: 0 }
    const disabled = await render(PAGE)
    expect(disabled.find('.ek-banner').text()).toContain('Select a provider')

    status.value = { enabled: true, skipReason: 'TIME_ZONE_UNAVAILABLE', provisionalDays: 0 }
    const noZone = await render(PAGE)
    expect(noZone.find('.ek-banner').text()).toContain('time zone')
    expect(noZone.find('.ek-banner').text()).not.toContain('Select a provider')
  })
})
