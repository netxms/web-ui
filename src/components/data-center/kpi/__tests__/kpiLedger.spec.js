import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import KpiLedger from '../KpiLedger.vue'
import KpiLedgerEntryDialog from '../KpiLedgerEntryDialog.vue'
import KpiLedgerWithdrawDialog from '../KpiLedgerWithdrawDialog.vue'

const save = vi.fn()
const failure = ref(null)
const entries = ref([])
const qualification = ref(null)
const status = ref({ snapshots: [{ year: 2025, status: 'FROZEN' }] })
const query = (data) => ({ data, error: ref(null), isLoading: ref(false), refetch: vi.fn() })

vi.mock('@/queries/useKpiQueries', () => ({
  useKpiLedger: () => query(entries),
  useKpiLedgerQualification: () => query(qualification),
  useKpiStatus: () => query(status),
  useSaveKpiLedgerEntry: () => ({
    mutate: save,
    reset: vi.fn(),
    isPending: ref(false),
    error: failure,
  }),
}))
vi.mock('@/queries/useUserQueries', () => ({
  useUserDirectory: () => ({ users: ref([{ id: 1, name: 'admin' }]) }),
}))

const Dialog = {
  props: ['visible', 'header'],
  template: '<div v-if="visible" class="dialog"><slot /><slot name="footer" /></div>',
}

const entry = (id, extra = {}) => ({
  id,
  kind: 'GOO',
  energyType: 'RENEWABLE',
  quantity: 1000,
  periodFrom: '2026-01-01',
  periodTo: '2026-12-31',
  assetCommissioned: '2021-06-15',
  productionFrom: '2026-01-01',
  productionTo: '2026-12-31',
  sameZone: true,
  externalRef: `GO-${id}`,
  justification: `Batch ${id}`,
  createdBy: 1,
  createdAt: '2026-02-01T08:00:00Z',
  supersededBy: null,
  ...extra,
})

const contribution = (e, extra = {}) => ({
  entry: e,
  qualifies: true,
  quantity: 'ERES_GOO',
  nc: false,
  reason: 'NONE',
  windowVolume: e.quantity,
  ...extra,
})

let wrapper

async function render(component, props) {
  wrapper = mount(component, {
    props: { facilityId: 7, ...props },
    global: { plugins: [PrimeVue], stubs: { Dialog }, directives: { tooltip: {} } },
  })
  await flushPromises()
}

const button = (label) => wrapper.findAll('button').find((b) => b.text() === label)
const labelled = (label) => wrapper.find(`button[aria-label="${label}"]`)
const select = (index) => wrapper.findAllComponents({ name: 'Select' })[index]
const setQuantity = (value) =>
  wrapper.findComponent({ name: 'InputNumber' }).vm.$emit('update:modelValue', value)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }))
  vi.useFakeTimers({ now: new Date(2026, 5, 15, 12), toFake: ['Date'] })
  failure.value = null
  qualification.value = null
})

afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

describe('KpiLedger', () => {
  beforeEach(() => {
    entries.value = [
      entry(1, { supersededBy: 3 }),
      entry(2, { quantity: 0 }),
      entry(3, { quantity: 1500 }),
      entry(4, { periodFrom: '2025-01-01', periodTo: '2025-12-31' }),
      entry(5, { periodFrom: '2025-07-01', periodTo: '2026-06-30' }),
    ]
    qualification.value = {
      dayFrom: '2026-01-01',
      setId: 'EED-2026',
      setVersion: '2',
      contributions: [
        contribution(entries.value[1]),
        contribution(entries.value[2], { nc: true }),
        contribution(entries.value[4], { windowVolume: 495.9, reason: 'PERIOD_PARTLY_OUTSIDE' }),
      ],
      volumes: { ERES_GOO: 1995.9, ERES_GOO_NC: 1500 },
    }
  })

  it('lists the current entries of the year with what they count for, withdrawn ones last', async () => {
    await render(KpiLedger, { year: 2026 })
    const rows = wrapper
      .find('table')
      .findAll('tbody tr')
      .map((row) => row.text())
    expect(rows.map((row) => /\[(\d)\]/.exec(row)[1])).toEqual(['3', '5', '2'])
    expect(rows[0]).toContain('ERES_GOO, ERES_GOO_NC')
    expect(rows[1]).toContain('495.9')
    expect(rows[1]).toContain('partly outside')
    expect(rows[2]).toContain('Withdrawn')
    expect(rows[2]).not.toContain('ERES_GOO')
    expect(wrapper.text()).toContain('1,995.9')
    expect(button('Add entry…')).toBeUndefined()
    expect(select(0).props('options')).toEqual([2026, 2025])
  })

  it('shows every version of an entry to a user who may only read', async () => {
    await render(KpiLedger, { year: 2026 })
    await wrapper.find('tbody tr').trigger('click')
    const versions = wrapper.findAll('.dialog li').map((item) => item.text())
    expect(versions).toHaveLength(2)
    expect(versions[0]).toContain('1,500.0 kWh')
    expect(versions[0]).toContain('asset commissioned 2021-06-15')
    expect(versions[1]).toContain('Batch 1')
    expect(versions[1]).toContain('by admin')
  })

  it('says why days or the whole year do not count', async () => {
    await render(KpiLedger, { year: 2026 })
    expect(wrapper.text()).not.toContain('in operation')
    qualification.value = { ...qualification.value, dayFrom: '2026-04-01' }
    await flushPromises()
    expect(wrapper.text()).toContain('in operation from 2026-04-01')
    qualification.value = { ...qualification.value, dayFrom: null, contributions: [] }
    await flushPromises()
    expect(wrapper.text()).toContain('not in operation in 2026')
  })

  it('goes to the year of an entry saved for another one', async () => {
    await render(KpiLedger, { year: 2026, canManage: true })
    expect(labelled('Withdraw Guarantee of origin [2]').attributes('disabled')).toBeDefined()
    await button('Add entry…').trigger('click')
    const dialog = wrapper.findComponent(KpiLedgerEntryDialog)
    expect(dialog.props()).toMatchObject({ visible: true, entry: null })
    dialog.vm.$emit('saved', entries.value[4])
    expect(wrapper.emitted('update:year')).toBeUndefined()
    dialog.vm.$emit('saved', entries.value[3])
    expect(wrapper.emitted('update:year')).toEqual([[2025]])
  })
})

describe('KpiLedgerEntryDialog', () => {
  it('covers the reporting year and sends only what applies to the kind', async () => {
    await render(KpiLedgerEntryDialog, { visible: true, year: 2026, entry: entry(3) })
    expect(wrapper.text()).toContain('First day of production')
    select(0).vm.$emit('update:modelValue', 'OS_ADJ')
    setQuantity(-20)
    await flushPromises()
    expect(wrapper.text()).not.toContain('First day of production')
    expect(wrapper.text()).not.toContain('Asset commissioned')
    await button('Correct').trigger('click')
    const [variables, { onSuccess }] = save.mock.calls[0]
    expect(variables).toEqual({
      facilityId: 7,
      id: 3,
      entry: {
        kind: 'OS_ADJ',
        energyType: 'RENEWABLE',
        quantity: -20,
        periodFrom: '2026-01-01',
        periodTo: '2026-12-31',
        assetCommissioned: null,
        productionFrom: null,
        productionTo: null,
        sameZone: false,
        externalRef: 'GO-3',
        justification: 'Batch 3',
      },
    })
    expect(wrapper.emitted('update:visible')).toBeUndefined()
    onSuccess()
    expect(wrapper.emitted('saved')).toEqual([[variables.entry]])
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })

  it('refuses a quantity or a production period the server would refuse', async () => {
    await render(KpiLedgerEntryDialog, { visible: true, year: 2026 })
    const add = () => button('Add').attributes('disabled')
    await wrapper.find('textarea').setValue('Contract')
    expect(add()).toBeDefined()
    setQuantity(-1)
    await flushPromises()
    expect(wrapper.text()).toContain('Only an on-site adjustment can be negative.')
    select(0).vm.$emit('update:modelValue', 'OS_ADJ')
    await flushPromises()
    expect(add()).toBeUndefined()
    select(1).vm.$emit('update:modelValue', 'NUCLEAR')
    await flushPromises()
    expect(wrapper.text()).toContain('Nuclear energy cannot be negative.')

    setQuantity(5)
    select(0).vm.$emit('update:modelValue', 'GOO')
    await flushPromises()
    expect(add()).toBeUndefined()
    const productionFrom = wrapper.findAllComponents({ name: 'DatePicker' })[3]
    productionFrom.vm.$emit('update:modelValue', new Date(2026, 0, 1))
    await flushPromises()
    expect(wrapper.text()).toContain('Give both days of production or none.')
    expect(add()).toBeDefined()
  })

  it('warns when the entry covers a year with a frozen snapshot', async () => {
    await render(KpiLedgerEntryDialog, { visible: true, year: 2026 })
    expect(wrapper.text()).not.toContain('frozen')
    wrapper
      .findAllComponents({ name: 'DatePicker' })[0]
      .vm.$emit('update:modelValue', new Date(2025, 6, 1))
    await flushPromises()
    expect(wrapper.text()).toContain('The annual snapshot of 2025 is frozen')
  })
})

describe('KpiLedgerWithdrawDialog', () => {
  it('keeps what the entry states and asks only why', async () => {
    await render(KpiLedgerWithdrawDialog, { visible: false, entry: entry(3) })
    await wrapper.setProps({ visible: true })
    expect(button('Withdraw').attributes('disabled')).toBeDefined()
    await wrapper.find('textarea').setValue(' Sold to another facility ')
    await button('Withdraw').trigger('click')
    const [{ id, entry: sent }] = save.mock.calls[0]
    expect(id).toBe(3)
    expect(sent).toMatchObject({
      kind: 'GOO',
      quantity: 0,
      sameZone: true,
      externalRef: 'GO-3',
      justification: 'Sold to another facility',
    })
    expect(sent).not.toHaveProperty('id')
    expect(sent).not.toHaveProperty('supersededBy')
  })
})
