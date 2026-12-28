import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import KpiProxies from '../KpiProxies.vue'
import KpiProxyDialog from '../KpiProxyDialog.vue'
import KpiProxyEndDialog from '../KpiProxyEndDialog.vue'
import catalogDocument from '../../../../../mocks/v1/kpi/catalog.json'

const save = vi.fn()
const end = vi.fn()
const failure = ref(null)
const profile = ref([])
const proxies = ref([])
const query = (data) => ({ data, error: ref(null), isLoading: ref(false), refetch: vi.fn() })
const mutation = (mutate) => ({ mutate, reset: vi.fn(), isPending: ref(false), error: failure })

vi.mock('@/queries/useKpiQueries', () => ({
  useKpiCatalog: () => query(ref(catalogDocument)),
  useKpiMeteringProfile: () => query(profile),
  useKpiProxies: () => query(proxies),
  useSaveKpiProxy: () => mutation(save),
  useEndKpiProxy: () => mutation(end),
}))
vi.mock('@/queries/useUserQueries', () => ({
  useUserDirectory: () => ({ users: ref([{ id: 1, name: 'admin' }]) }),
}))

const Dialog = {
  props: ['visible', 'header'],
  template: '<div v-if="visible" class="dialog"><slot /><slot name="footer" /></div>',
}

const proxy = (id, extra = {}) => ({
  id,
  slot: 'eed.edc',
  kind: 'DEDUCT',
  dailyQuantity: 48,
  validFrom: '2026-01-01',
  validTo: null,
  justification: `Office floor ${id}`,
  createdBy: 1,
  createdAt: '2026-01-05T08:00:00Z',
  supersededBy: null,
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
const select = (index) => wrapper.findAllComponents({ name: 'Select' })[index]
const labelled = (label) => wrapper.find(`button[aria-label="${label}"]`)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }))
  vi.useFakeTimers({ now: new Date(2026, 5, 15, 12), toFake: ['Date'] })
  failure.value = null
  profile.value = [
    { slot: 'eed.edc', state: 'METERED' },
    { slot: 'eed.reuse', state: 'PROXIED' },
  ]
  proxies.value = []
})

afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

describe('KpiProxyDialog', () => {
  it('adds a proxy in the unit of the quantity', async () => {
    await render(KpiProxyDialog, { visible: true, slotTag: 'eed.win' })
    expect(wrapper.text()).toContain('Amount per day, m³')
    expect(wrapper.text()).toContain('ignored until the metering profile')
    expect(button('Add').attributes('disabled')).toBeDefined()
    wrapper.findComponent({ name: 'InputNumber' }).vm.$emit('update:modelValue', 1.25)
    await wrapper.find('textarea').setValue(' Tank deliveries ')
    await button('Add').trigger('click')
    const [variables, { onSuccess }] = save.mock.calls[0]
    expect(variables).toEqual({
      facilityId: 7,
      id: null,
      proxy: {
        slot: 'eed.win',
        kind: 'ADD',
        dailyQuantity: 1.25,
        validFrom: '2026-06-15',
        validTo: null,
        justification: 'Tank deliveries',
      },
    })
    onSuccess()
    // The engine ignores it, so no value changes.
    expect(wrapper.emitted('saved')).toEqual([[null]])
  })

  it('offers a deduction only for a metered quantity', async () => {
    await render(KpiProxyDialog, { visible: true })
    expect(
      select(0)
        .props('options')
        .map((o) => o.value),
    ).not.toContain('power.feed')
    const deduct = () =>
      select(1)
        .props('options')
        .find((o) => o.value === 'DEDUCT')
    select(0).vm.$emit('update:modelValue', 'eed.edc')
    await flushPromises()
    expect(deduct().disabled).toBe(false)
    select(1).vm.$emit('update:modelValue', 'DEDUCT')
    await flushPromises()
    expect(wrapper.text()).toContain('Subtracted from the metered value.')
    select(0).vm.$emit('update:modelValue', 'eed.reuse')
    await flushPromises()
    expect(deduct().disabled).toBe(true)
    expect(wrapper.text()).toContain('Stands in for a meter.')
  })

  it('replaces the amount and keeps the kind, open until the server took it', async () => {
    await render(KpiProxyDialog, { visible: true, proxy: proxy(3) })
    expect(select(0).props('disabled')).toBe(true)
    wrapper.findComponent({ name: 'InputNumber' }).vm.$emit('update:modelValue', 50)
    await flushPromises()
    await button('Replace').trigger('click')
    const [variables, { onSuccess }] = save.mock.calls[0]
    expect(variables).toMatchObject({ id: 3, proxy: { kind: 'DEDUCT', dailyQuantity: 50 } })
    failure.value = { status: 400, message: 'Proxy declaration is already superseded' }
    await flushPromises()
    expect(wrapper.text()).toContain('already superseded')
    expect(wrapper.emitted('update:visible')).toBeUndefined()
    onSuccess()
    expect(wrapper.emitted('saved')).toEqual([[{ from: '2026-01-01', to: null }]])
  })

  it('says that a deduction of a quantity no longer metered can only be ended', async () => {
    profile.value = [{ slot: 'eed.edc', state: 'PROXIED' }]
    await render(KpiProxyDialog, { visible: true, proxy: proxy(3) })
    expect(wrapper.text()).toContain('accepts only the end of this deduction')
  })
})

describe('KpiProxyEndDialog', () => {
  it('ends a proxy today, or on the first day of an upcoming one', async () => {
    await render(KpiProxyEndDialog, { visible: true, proxy: proxy(3) })
    await button('End').trigger('click')
    const [variables, { onSuccess }] = end.mock.calls[0]
    expect(variables).toEqual({ facilityId: 7, id: 3, lastDay: '2026-06-15' })
    onSuccess()
    expect(wrapper.emitted('saved')).toEqual([[{ from: '2026-06-16', to: null }]])
    wrapper.unmount()

    await render(KpiProxyEndDialog, {
      visible: true,
      proxy: proxy(4, { validFrom: '2026-09-01' }),
    })
    await button('End').trigger('click')
    expect(end.mock.calls[1][0].lastDay).toBe('2026-09-01')
  })
})

describe('KpiProxies', () => {
  beforeEach(() => {
    proxies.value = [
      proxy(1, { dailyQuantity: 40, supersededBy: 4 }),
      proxy(2, { slot: 'eed.reuse', kind: 'ADD', validTo: '2026-03-31' }),
      proxy(4),
    ]
  })

  it('lists current proxies, those in force first, and the versions of one', async () => {
    await render(KpiProxies)
    const rows = wrapper.findAll('tbody tr').map((row) => row.text())
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContain('48 kWh')
    expect(rows[0]).toContain('In force')
    expect(rows[1]).toContain('Ended')
    expect(labelled('End proxy of Total facility energy').exists()).toBe(false)

    await wrapper.find('tbody tr').trigger('click')
    const versions = wrapper.findAll('.dialog li').map((item) => item.text())
    expect(versions).toHaveLength(2)
    expect(versions[0]).toContain('Current version')
    expect(versions[1]).toContain('40 kWh per day')
    expect(versions[1]).toContain('Office floor 1')
    expect(versions[1]).toContain('by admin')
  })

  it('reports only changes that affect days', async () => {
    await render(KpiProxies, { canManage: true })
    await labelled('Replace proxy of Total facility energy').trigger('click')
    const dialog = wrapper.findComponent(KpiProxyDialog)
    expect(dialog.props('proxy').id).toBe(4)
    dialog.vm.$emit('saved', null)
    dialog.vm.$emit('saved', { from: '2026-02-01', to: null })
    expect(wrapper.emitted('changed')).toEqual([[{ from: '2026-02-01', to: null }]])
    dialog.vm.$emit('update:visible', false)
    wrapper.vm.add()
    await flushPromises()
    expect(dialog.props()).toMatchObject({ visible: true, proxy: null })
  })
})
