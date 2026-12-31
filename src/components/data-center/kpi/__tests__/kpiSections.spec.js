import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter } from 'vue-router'
import KpiDailyRecords from '../KpiDailyRecords.vue'
import KpiDeclarationDialog from '../KpiDeclarationDialog.vue'
import KpiGapMap from '../KpiGapMap.vue'
import KpiProfileDialog from '../KpiProfileDialog.vue'
import KpiProxyDialog from '../KpiProxyDialog.vue'
import KpiResults from '../KpiResults.vue'
import { kpiDailyRecords, kpiGapMap, kpiWindow } from '../../../../../mocks/v1/_lib/kpi.js'

const catalog = ref({
  slots: [{ tag: 'eed.win_fre', component: 'WIN_FRE' }],
  definitionSets: [{ id: 'EED-2026', parameters: { wueUnitScale: 1000 } }],
  declarationKeys: [{ key: 'certification', format: 'CERTIFICATION', values: null }],
})
const declarations = ref([])
const dayGapMap = ref(null)
const downloadCsv = vi.hoisted(() => vi.fn())
vi.mock('@/utils/csvExport', async (original) => ({ ...(await original()), downloadCsv }))
const idle = () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: ref(false), error: ref(null) })
vi.mock('@/queries/useKpiQueries', () => ({
  useKpiCatalog: () => ({ data: catalog }),
  useKpiDeclarations: () => ({ data: declarations }),
  useKpiGapMap: () => ({ data: dayGapMap, error: ref(null), isFetching: ref(false) }),
  useSetKpiProfileRecord: () => idle(),
  useDeclareKpiValue: () => idle(),
  useKpiMeteringProfile: () => ({ data: ref([]) }),
  useSaveKpiProxy: () => idle(),
}))

const $plural = (count, word) => `${count} ${word}s`
const FACILITY = { id: 7, name: 'DC-1' }
const THIS_YEAR = { url: '/kpi?from=2026-11-20&to=2026-12-10' }
const LAST_YEAR = { url: '/kpi?from=2025-03-01&to=2025-03-10' }

const setupTarget = { name: 'infrastructure', query: { section: 'setup' } }
const slotTarget = (slot) => ({ name: 'infrastructure', query: { slot } })

let router
let wrapper

async function render(component, props) {
  wrapper = mount(component, {
    props: { slotTarget, ...(component === KpiGapMap && { facilityId: 7, setupTarget }), ...props },
    global: { plugins: [router, PrimeVue], directives: { tooltip: {} }, mocks: { $plural } },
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

  it('shows inputs of the provider, which have no metering profile to edit', async () => {
    const gapMap = kpiGapMap(FACILITY, LAST_YEAR)
    const [meter] = gapMap.slots
    gapMap.slots.push({
      ...meter,
      tag: 'env.temp.outdoor',
      unit: '°C',
      context: true,
      requiredByProvider: true,
      profile: null,
      effective: null,
      primaryBindings: 0,
      bindings: [],
    })
    const value = { setId: 3, effectiveFrom: '2025-01-01', value: 3e-7 }
    gapMap.modelParameters = [
      {
        name: 'loss.b',
        unit: null,
        description: 'Linear loss',
        missing: false,
        values: [
          { ...value, objectId: 20, objectName: 'UPS-A' },
          { ...value, objectId: 21, objectName: null },
        ],
      },
      { name: 'site.base', unit: 'kW', description: 'Base load', missing: true, values: [] },
    ]
    await render(KpiGapMap, { gapMap, canManage: true })
    const attention = wrapper.find('.kg-attention')
    expect(attention.text()).toContain('no metric supplies it')
    expect(attention.text()).toContain('No value: site.base')
    expect(attention.findAll('a').at(-1).attributes('href')).toBe('/infrastructure?section=setup')
    expect(wrapper.find('.kg-detail__title').text()).toContain('env.temp.outdoor')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Edit profile…')).toBe(false)
    expect(wrapper.text()).toContain('Provider input')
    expect(wrapper.text()).toContain('Model parameters on 2025-03-10')
    const rows = wrapper.findAll('tr').map((row) => row.text())
    expect(rows.some((row) => /loss\.b.*UPS-A.*3e-7.*2025-01-01/.test(row))).toBe(true)
    expect(rows.some((row) => /loss\.b.*\[21\]/.test(row))).toBe(true)
    expect(rows.some((row) => /site\.base.*No value/.test(row))).toBe(true)
  })

  it('names the input a finding is about', async () => {
    const gapMap = kpiGapMap(FACILITY, { url: '/kpi?from=2026-12-10&to=2026-12-10' })
    const finding = { component: 'EIT', dciId: null, from: null, to: null, detail: null }
    gapMap.days[0].diagnostics = [
      { ...finding, code: 'CONTEXT_INPUT_MISSING', inputName: 'env.temp.outdoor' },
      { ...finding, code: 'MODEL_PARAMETER_MISSING', inputName: 'loss.a' },
    ]
    await render(KpiGapMap, { gapMap })
    await wrapper.find('#kg-days tbody tr').trigger('click')
    await flushPromises()
    const text = wrapper.find('#kg-days').text()
    expect(text).toContain('input of the KPI provider: Environment - Outdoor temperature')
    expect(text).toContain('No model parameter value for the day: loss.a')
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

  it('offers a proxy for a proxied quantity that has none', async () => {
    const gapMap = kpiGapMap(FACILITY, THIS_YEAR)
    await render(KpiGapMap, { gapMap, selectedSlot: 'eed.reuse', canManage: true })
    const button = () => wrapper.findAll('button').find((b) => b.text() === 'Add proxy…')
    expect(button()).toBeUndefined()
    gapMap.slots.find((slot) => slot.tag === 'eed.reuse').proxies = []
    await wrapper.setProps({ gapMap: structuredClone(gapMap) })
    await button().trigger('click')
    const dialog = wrapper.findComponent(KpiProxyDialog)
    expect(dialog.props()).toMatchObject({
      visible: true,
      slotTag: 'eed.reuse',
      suggestedDay: '2026-11-20',
    })
    dialog.vm.$emit('saved', null)
    dialog.vm.$emit('saved', { from: '2026-11-20', to: null })
    expect(wrapper.emitted('proxy-changed')).toEqual([[{ from: '2026-11-20', to: null }]])
  })

  it('offers to compute days without a record to a user who may do so', async () => {
    const gapMap = kpiGapMap(FACILITY, { url: '/kpi?from=2024-12-01&to=2025-01-10' })
    await render(KpiGapMap, { gapMap })
    const button = () =>
      wrapper.findAll('.kg-attention button').find((b) => b.text() === 'Compute missing days…')
    expect(wrapper.find('.kg-attention').text()).toContain('31 of 41 days')
    expect(button()).toBeUndefined()
    await wrapper.setProps({ canManage: true })
    await button().trigger('click')
    expect(wrapper.emitted('compute-missing')).toEqual([[{ from: '2024-12-01', to: '2025-01-10' }]])
  })
})

describe('KpiDailyRecords', () => {
  const props = () => ({
    facilityId: 7,
    facilityName: 'DC-1',
    records: kpiDailyRecords(FACILITY, THIS_YEAR),
  })

  it('shows the newest day first and marks what is not measured', async () => {
    await render(KpiDailyRecords, props())
    const [first] = wrapper.findAll('tbody tr')
    expect(first.text()).toContain('2026-12-10')
    expect(first.text()).toContain('Missing')
    expect(first.text()).toContain('Proxy')
    expect(first.text()).not.toContain('Measured')
    expect(wrapper.text()).toContain('21 days')
  })

  it('shows the details and findings of a selected day', async () => {
    dayGapMap.value = kpiGapMap(FACILITY, { url: '/kpi?from=2026-12-10&to=2026-12-10' })
    await render(KpiDailyRecords, props())
    await wrapper.find('tbody tr').trigger('click')
    await flushPromises()
    const details = wrapper.find('.kd-details').text()
    expect(details).toContain('PDU or busway 12.0 %, rack 88.0 %')
    expect(details).toContain('99.8 %')
    expect(details).toContain('Number of meters differs')
    await wrapper.setProps({ records: [] })
    expect(wrapper.find('.kd-details').exists()).toBe(false)
    expect(wrapper.text()).toContain('No day of this period has a record.')
  })

  it('exports the values in full precision with their quality', async () => {
    const { records, ...rest } = props()
    records[0].components.EIT.value = 2580.123456
    await render(KpiDailyRecords, { ...rest, records })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Export to CSV')
      .trigger('click')
    const [name, csv] = downloadCsv.mock.calls[0]
    expect(name).toBe('DC-1-daily-KPI-records-2026-11-20-2026-12-10')
    const [header, first] = csv.split('\r\n')
    expect(header).toContain('IT equipment energy (kWh),"IT equipment energy, quality"')
    expect(first).toContain('2026-11-20,Settled,2580.123456,Measured')
  })
})
