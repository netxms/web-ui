import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter } from 'vue-router'
import KpiDeclarationDialog from '../KpiDeclarationDialog.vue'
import KpiGapMap from '../KpiGapMap.vue'
import KpiProfileDialog from '../KpiProfileDialog.vue'
import KpiResults from '../KpiResults.vue'
import { kpiGapMap, kpiWindow } from '../../../../../mocks/v1/_lib/kpi.js'

const catalog = ref({
  slots: [{ tag: 'eed.win_fre', component: 'WIN_FRE' }],
  definitionSets: [{ id: 'EED-2026', parameters: { wueUnitScale: 1000 } }],
  declarationKeys: [{ key: 'certification', format: 'CERTIFICATION', values: null }],
})
const declarations = ref([])
const idle = () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: ref(false), error: ref(null) })
vi.mock('@/queries/useKpiQueries', () => ({
  useKpiCatalog: () => ({ data: catalog }),
  useKpiDeclarations: () => ({ data: declarations }),
  useSetKpiProfileRecord: () => idle(),
  useDeclareKpiValue: () => idle(),
}))

const FACILITY = { id: 7, name: 'DC-1' }
const THIS_YEAR = { url: '/kpi?from=2026-11-20&to=2026-12-10' }
const LAST_YEAR = { url: '/kpi?from=2025-03-01&to=2025-03-10' }

const slotTarget = (slot) => ({ name: 'infrastructure', query: { slot } })

let router
let wrapper

async function render(component, props) {
  wrapper = mount(component, {
    props: { slotTarget, ...(component === KpiGapMap && { facilityId: 7 }), ...props },
    global: { plugins: [router, PrimeVue], directives: { tooltip: {} } },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

beforeEach(async () => {
  vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }))
  vi.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z'), toFake: ['Date'] })
  Element.prototype.scrollIntoView = vi.fn()
  const page = { template: '<div />' }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: page },
      { path: '/infrastructure/:id?/:view?/:entityId?', name: 'infrastructure', component: page },
    ],
  })
  await router.push('/')
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
})

describe('KpiResults', () => {
  it('names the reason of a KPI without a value and links the days it lacks', async () => {
    await render(KpiResults, { result: kpiWindow(FACILITY, THIS_YEAR) })
    const figures = wrapper.find('.kr-figures').text()
    expect(figures).toContain('1.391')
    expect(figures).toContain('Class C (low B, high C)')
    expect(figures).toContain('Missing input')
    expect(figures).toContain('Emission factor not declared')
    const link = wrapper.find('.kr-link')
    expect(link.text()).toBe('10 of 21 days missing')
    expect(link.attributes('href')).toBe('/infrastructure?slot=eed.win_fre')
  })

  it('shows water usage in the unit of the definition set', async () => {
    await render(KpiResults, { result: kpiWindow(FACILITY, LAST_YEAR) })
    expect(wrapper.find('.kr-figures').text()).toContain('L/kWh')
    expect(wrapper.find('.kr-link').exists()).toBe(false)
  })

  it('warns about the measurement basis only when there is IT energy', async () => {
    const result = { ...kpiWindow(FACILITY, LAST_YEAR), nonConformantBasis: true }
    await render(KpiResults, { result })
    expect(wrapper.find('.kr-warnings').text()).toContain('conformant basis')
    await wrapper.setProps({
      result: { ...result, eitBasis: { lowest: null, shares: [0, 0, 0, 0] } },
    })
    expect(wrapper.find('.kr-warnings').exists()).toBe(false)
  })

  it('tells which quantities a ledger entry adds to, and hides an empty ledger', async () => {
    const result = kpiWindow(FACILITY, LAST_YEAR)
    await render(KpiResults, { result })
    expect(wrapper.text()).toContain('ERES_PPA')
    expect(wrapper.text()).not.toContain('ERES_PPA_NC')
    await wrapper.setProps({ result: { ...result, ledger: [{ ...result.ledger[0], nc: true }] } })
    expect(wrapper.text()).toContain('ERES_PPA, ERES_PPA_NC')
    await wrapper.setProps({ result: { ...result, ledger: [] } })
    expect(wrapper.text()).not.toContain('Energy attribute ledger')
  })

  it("shows the server's answer for a facility without KPIs instead of an error", async () => {
    await render(KpiResults, { error: { status: 409, message: 'Facility is in design' } })
    expect(wrapper.text()).toContain('No KPIs for this period')
    expect(wrapper.text()).toContain('Facility is in design')
  })
})

describe('KpiGapMap', () => {
  it('lists what needs attention and opens the first such slot', async () => {
    await render(KpiGapMap, { gapMap: kpiGapMap(FACILITY, THIS_YEAR) })
    const attention = wrapper.find('.kg-attention').text()
    expect(attention).toContain('2 meters expected, 1 found.')
    expect(attention).toContain('Certification, Back-up generator emission factor')
    expect(attention).toContain('10 of 21 days have missing inputs')
    expect(wrapper.find('.kg-detail__title').text()).toContain('eed.win_fre')
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  })

  it('opens the dialogs that close a gap, for a user who may change the setup', async () => {
    await render(KpiGapMap, { gapMap: kpiGapMap(FACILITY, THIS_YEAR) })
    const button = (label) => wrapper.findAll('button').find((b) => b.text() === label)
    expect(button('Edit profile…')).toBeUndefined()
    expect(button('Declare…')).toBeUndefined()

    await wrapper.setProps({ canManage: true })
    await button('Edit profile…').trigger('click')
    expect(wrapper.findComponent(KpiProfileDialog).props()).toMatchObject({
      visible: true,
      slotTag: 'eed.win_fre',
      record: { expectedBindings: 2 },
      foundMeters: 1,
    })
    await button('Declare…').trigger('click')
    expect(wrapper.findComponent(KpiDeclarationDialog).props()).toMatchObject({
      visible: true,
      definition: { key: 'certification' },
      suggestedDay: '2026-11-20',
    })
  })

  it('says so when nothing is missing', async () => {
    await render(KpiGapMap, { gapMap: kpiGapMap(FACILITY, LAST_YEAR) })
    expect(wrapper.find('.kg-attention').exists()).toBe(false)
    expect(wrapper.text()).toContain('Nothing missing.')
    expect(wrapper.text()).toContain('No day with problems in this period.')
  })

  it('shows the slot of the URL and brings it into view', async () => {
    await render(KpiGapMap, {
      gapMap: kpiGapMap(FACILITY, THIS_YEAR),
      selectedSlot: 'eed.reuse',
    })
    expect(wrapper.find('.kg-detail').text()).toContain('Heat supply contract')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('links a meter only when its owner can be read', async () => {
    const gapMap = kpiGapMap(FACILITY, LAST_YEAR)
    const [meter] = gapMap.slots[0].bindings
    await render(KpiGapMap, { gapMap, selectedSlot: 'eed.edc' })
    const hrefs = () => wrapper.findAll('.kg-detail a').map((a) => a.attributes('href'))
    expect(hrefs()[0]).toContain(`/${meter.ownerId}/dcis/${meter.dciId}`)
    Object.assign(meter, { ownerName: null, bindingObjectName: null, dciName: null })
    await wrapper.setProps({ gapMap: structuredClone(gapMap) })
    expect(hrefs()).toEqual([])
    expect(wrapper.find('.kg-detail').text()).toContain(`[${meter.ownerId}]`)
  })

  it('shows the findings of a selected day', async () => {
    await render(KpiGapMap, { gapMap: kpiGapMap(FACILITY, THIS_YEAR) })
    const rows = wrapper.findAll('#kg-days tbody tr')
    expect(rows).toHaveLength(10)
    await rows[0].trigger('click')
    await flushPromises()
    expect(wrapper.find('#kg-days').text()).toContain('Findings of 2026-12-10')
    expect(wrapper.find('#kg-days').text()).toContain('Number of meters differs')
  })
})
