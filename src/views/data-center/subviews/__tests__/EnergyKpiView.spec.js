import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { ref, toValue } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import KpiDailyRecords from '@/components/data-center/kpi/KpiDailyRecords.vue'
import KpiDeclarations from '@/components/data-center/kpi/KpiDeclarations.vue'
import KpiGapMap from '@/components/data-center/kpi/KpiGapMap.vue'
import KpiLedger from '@/components/data-center/kpi/KpiLedger.vue'
import KpiMeteringProfile from '@/components/data-center/kpi/KpiMeteringProfile.vue'
import KpiModelParameters from '@/components/data-center/kpi/KpiModelParameters.vue'
import KpiPeriodSelect from '@/components/data-center/kpi/KpiPeriodSelect.vue'
import KpiResults from '@/components/data-center/kpi/KpiResults.vue'
import KpiSnapshotDetail from '@/components/data-center/kpi/KpiSnapshotDetail.vue'
import KpiSnapshots from '@/components/data-center/kpi/KpiSnapshots.vue'
import EnergyKpiView from '../EnergyKpiView.vue'

const status = ref(null)
const catalog = ref(null)
const parameterSets = ref(null)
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
  useKpiDailyRecords: (id, range) => query('records', ref(null))(id, range),
  useKpiCatalog: () => ({ data: catalog }),
  useKpiModelParameterSets: (id) => query('parameterSets', parameterSets)(id),
  useInvalidateKpi: () => vi.fn(),
}))

const details = ref(null)
vi.mock('@/queries/useObjectQueries', () => ({ useObject: () => ({ data: details }) }))

/** The inherited props of the real one are lost in a shallow stub. */
const Menu = { props: ['model'], template: '<div />' }

let router

async function render(path, id = 7, stubs = {}) {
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
      stubs: { AppLink: { props: ['to'], template: '<a><slot /></a>' }, Menu, ...stubs },
    },
  })
  await flushPromises()
  return wrapper
}

const PAGE = '/infrastructure/7/energyKpi'

describe('EnergyKpiView', () => {
  beforeEach(() => {
    status.value = { enabled: true, skipReason: null, providerId: 'kpidirect', provisionalDays: 5 }
    details.value = null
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
    expect(asked.records().id).toBeNull()

    const records = await render(
      `${PAGE}?section=records&period=custom&from=2026-03-01&to=2026-03-31`,
    )
    expect(records.findComponent(KpiDailyRecords).exists()).toBe(true)
    expect(asked.records()).toEqual({ id: 7, range: { from: '2026-03-01', to: '2026-03-31' } })
    expect(asked.gapMap().id).toBeNull()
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

  it('shows the setup without a period and reads no results for it', async () => {
    const wrapper = await render(`${PAGE}?section=setup`)
    expect(wrapper.findComponent(KpiMeteringProfile).props('facilityId')).toBe(7)
    expect(wrapper.findComponent(KpiDeclarations).exists()).toBe(true)
    expect(wrapper.findComponent(KpiPeriodSelect).exists()).toBe(false)
    expect(asked.window().id).toBeNull()
    expect(asked.gapMap().id).toBeNull()
  })

  it('keeps the reporting year of the ledger in the URL, the current one by default', async () => {
    const current = await render(`${PAGE}?section=ledger&year=abc`)
    const ledger = current.findComponent(KpiLedger)
    expect(ledger.props('year')).toBe(new Date().getFullYear())
    expect(current.findComponent(KpiPeriodSelect).exists()).toBe(false)
    expect(asked.window().id).toBeNull()
    ledger.vm.$emit('update:year', 2024)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ section: 'ledger', year: '2024' })
    expect(ledger.props('year')).toBe(2024)
  })

  it('opens a snapshot and its comparison from the URL, and leaves both with the section', async () => {
    const list = await render(`${PAGE}?section=snapshots&snapshot=x`)
    expect(list.findComponent(KpiPeriodSelect).exists()).toBe(false)
    const { snapshotTarget, recordsTarget } = list.findComponent(KpiSnapshots).props()
    expect(snapshotTarget(5, 'current').query).toMatchObject({ snapshot: 5, compare: 'current' })
    expect(recordsTarget('2020-03-04').query).toMatchObject({
      section: 'records',
      from: '2020-03-04',
      to: '2020-12-31',
    })

    const open = await render(`${PAGE}?section=snapshots&snapshot=5&compare=4`)
    expect(open.findComponent(KpiSnapshotDetail).props()).toMatchObject({
      snapshotId: 5,
      comparedWith: 4,
    })
    const links = open.findAllComponents('.ek-section').map((a) => a.props('to').query)
    expect(links.every((query) => !query.snapshot && !query.compare)).toBe(true)
  })

  it('shows model parameters only when a provider has some or sets are stored', async () => {
    const shown = async () => {
      const wrapper = await render(`${PAGE}?section=setup`)
      return wrapper.findComponent(KpiModelParameters).exists()
    }
    catalog.value = { providers: [{ id: 'kpidirect', modelParameters: [] }] }
    parameterSets.value = []
    expect(await shown()).toBe(false)
    expect(asked.parameterSets().id).toBe(7)
    parameterSets.value = [{ id: 1 }]
    expect(await shown()).toBe(true)
    parameterSets.value = null
    catalog.value = { providers: [{ id: 'model', modelParameters: [{ name: 'loss.a' }] }] }
    expect(await shown()).toBe(true)
    await render(`${PAGE}?section=gaps`)
    expect(asked.parameterSets().id).toBeNull()
  })

  it('offers changes only with the right to manage energy KPI', async () => {
    const allowed = await render(`${PAGE}?section=gaps`)
    expect(allowed.findComponent(KpiGapMap).props('canManage')).toBe(true)
    expect(allowed.find('.ek-compute').exists()).toBe(true)

    details.value = { id: 7, effectiveRights: { read: true, manageKpi: false } }
    const readOnly = await render(`${PAGE}?section=gaps`)
    expect(readOnly.findComponent(KpiGapMap).props('canManage')).toBe(false)
    expect(readOnly.find('.ek-compute').exists()).toBe(false)
    expect(readOnly.findComponent(Menu).exists()).toBe(false)
  })

  it('starts each computation from the menu, and the missing days from the gap map', async () => {
    const calls = []
    const wrapper = await render(`${PAGE}?section=gaps`, 7, {
      KpiComputation: {
        name: 'KpiComputation',
        setup: (_, { expose }) =>
          expose({
            running: false,
            open: (...args) => calls.push(args),
            rebuild: () => calls.push(['rebuild']),
          }),
        template: '<div />',
      },
    })
    for (const item of wrapper.findComponent(Menu).props('model')) item.command?.()
    const days = { from: '2026-03-01', to: '2026-03-31' }
    wrapper.findComponent(KpiGapMap).vm.$emit('compute-missing', days)
    expect(calls).toEqual([['missing'], ['recompute'], ['rebuild'], ['missing', days]])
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
