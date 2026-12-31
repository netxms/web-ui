import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import KpiModelParameters from '../KpiModelParameters.vue'
import KpiModelParametersDialog from '../KpiModelParametersDialog.vue'
import KpiModelParametersEndDialog from '../KpiModelParametersEndDialog.vue'

const PROVIDER = {
  id: 'model',
  displayName: 'Model-based',
  modelParameters: [
    { name: 'site.base', unit: 'kW', description: 'Base load', scope: 'FACILITY' },
    { name: 'loss.a', unit: 'kW', description: 'Constant loss', scope: 'POWER_DOMAIN' },
    { name: 'loss.b', unit: null, description: 'Linear loss', scope: 'POWER_DOMAIN' },
  ],
}

const save = vi.fn()
const failure = ref(null)
const status = ref(null)
const parameterSets = ref([])
const query = (data) => ({ data, error: ref(null), isLoading: ref(false), refetch: vi.fn() })

vi.mock('@/queries/useKpiQueries', () => ({
  useKpiCatalog: () => query(ref({ providers: [{ id: 'kpidirect' }, PROVIDER] })),
  useKpiStatus: () => query(status),
  useKpiModelParameterSets: () => query(parameterSets),
  useSaveKpiModelParameterSet: () => ({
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

const set = (id, extra = {}) => ({
  id,
  providerId: 'model',
  objectId: 20,
  objectName: 'UPS-A',
  effectiveFrom: '2026-01-01',
  values: { 'loss.a': 0.75, 'loss.b': 3e-7 },
  justification: `Fit ${id}`,
  createdBy: 1,
  createdAt: '2026-01-05T08:00:00Z',
  supersededBy: null,
  inForce: true,
  ...extra,
})

const FACILITY = {
  id: 7,
  class: 'Facility',
  children: [
    { id: 21, class: 'PowerDomain', name: 'UPS-B' },
    { id: 30, class: 'Container', children: [{ id: 20, class: 'PowerDomain', name: 'UPS-A' }] },
  ],
}

let wrapper

async function render(component, props) {
  wrapper = mount(component, {
    props,
    global: { plugins: [PrimeVue], stubs: { Dialog }, directives: { tooltip: {} } },
  })
  await flushPromises()
}

const renderDialog = (component, props) =>
  render(component, {
    visible: true,
    facilityId: 7,
    ...(component === KpiModelParametersDialog && {
      providers: [PROVIDER],
      domains: [{ id: 20, name: 'UPS-A' }],
    }),
    ...props,
  })

const button = (label) => wrapper.findAll('button').find((b) => b.text() === label)
const labelled = (label) => wrapper.find(`button[aria-label="${label}"]`)
const disabled = (label) => button(label).attributes('disabled') !== undefined
const labels = () => wrapper.findAll('label').map((l) => l.text())
const field = (name) => {
  const label = wrapper.findAll('label').find((l) => l.text().startsWith(name))
  return wrapper.find(`[id="${label.attributes('for')}"]`)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }))
  vi.useFakeTimers({ now: new Date(2026, 5, 15, 12), toFake: ['Date'] })
  failure.value = null
  status.value = { providerId: 'model' }
  parameterSets.value = []
})

afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

describe('KpiModelParametersDialog', () => {
  it('adds a complete set for the facility, with power domain parameters all or none', async () => {
    await renderDialog(KpiModelParametersDialog)
    expect(wrapper.text()).toContain('only all together')
    await wrapper.find('textarea').setValue(' First fit ')
    expect(disabled('Add')).toBe(true)
    await field('site.base').setValue('12.25')
    expect(disabled('Add')).toBe(false)
    await field('loss.a').setValue('0.5')
    expect(disabled('Add')).toBe(true)
    await field('loss.b').setValue('0,1')
    expect(wrapper.text()).toContain('Not a number')
    expect(disabled('Add')).toBe(true)
    await field('loss.b').setValue('3e-7')
    await button('Add').trigger('click')
    const [variables, { onSuccess }] = save.mock.calls[0]
    expect(variables).toEqual({
      facilityId: 7,
      id: null,
      set: {
        providerId: 'model',
        objectId: null,
        effectiveFrom: '2026-06-15',
        values: { 'site.base': 12.25, 'loss.a': 0.5, 'loss.b': 3e-7 },
        justification: 'First fit',
      },
    })
    onSuccess()
    expect(wrapper.emitted('saved')).toEqual([['model', { from: '2026-06-15', to: null }]])
  })

  it('leaves facility parameters out for a power domain, also when they were entered', async () => {
    await renderDialog(KpiModelParametersDialog)
    await field('site.base').setValue('12.25')
    await field('loss.a').setValue('0.5')
    wrapper.findComponent({ name: 'Select' }).vm.$emit('update:modelValue', 20)
    await flushPromises()
    expect(labels().some((label) => label.startsWith('site.base'))).toBe(false)
    expect(field('loss.a').element.value).toBe('0.5')
    await field('loss.b').setValue('0')
    await wrapper.find('textarea').setValue('Fit')
    await button('Add').trigger('click')
    expect(save.mock.calls[0][0].set).toMatchObject({
      objectId: 20,
      values: { 'loss.a': 0.5, 'loss.b': 0 },
    })
  })

  it('replaces a set with its values prefilled, open until the server took it', async () => {
    const current = set(3)
    await renderDialog(KpiModelParametersDialog, { parameterSet: current, sets: [current] })
    expect(wrapper.findComponent({ name: 'Select' }).exists()).toBe(false)
    expect(field('loss.b').element.value).toBe('3e-7')
    await field('loss.a').setValue('1.75')
    await button('Replace').trigger('click')
    const [variables, { onSuccess }] = save.mock.calls[0]
    expect(variables).toMatchObject({
      id: 3,
      set: {
        objectId: 20,
        effectiveFrom: '2026-01-01',
        values: { 'loss.a': 1.75, 'loss.b': 3e-7 },
      },
    })
    failure.value = { status: 400, message: 'Set of model parameters is already superseded' }
    await flushPromises()
    expect(wrapper.text()).toContain('already superseded')
    expect(wrapper.emitted('update:visible')).toBeUndefined()
    onSuccess()
    expect(wrapper.emitted('saved')).toEqual([['model', { from: '2026-01-01', to: null }]])
  })

  it('does not turn a set with values into the end of one, but keeps an end', async () => {
    await renderDialog(KpiModelParametersDialog, { parameterSet: set(3) })
    await field('loss.a').setValue('')
    await field('loss.b').setValue('')
    expect(disabled('Replace')).toBe(true)
    wrapper.unmount()

    await renderDialog(KpiModelParametersDialog, { parameterSet: set(4, { values: {} }) })
    expect(wrapper.text()).toContain('the previous set ends on this day')
    expect(disabled('Replace')).toBe(false)
    await field('loss.a').setValue('1')
    expect(disabled('Replace')).toBe(true)
  })

  it('refuses values for a provider the server no longer has', async () => {
    await renderDialog(KpiModelParametersDialog, { parameterSet: set(3), providers: [] })
    expect(wrapper.text()).toContain('is not registered on the server')
    expect(disabled('Replace')).toBe(true)
  })
})

describe('KpiModelParametersEndDialog', () => {
  it('adds a set without values from the first day without parameters', async () => {
    const sets = [set(3), set(5, { effectiveFrom: '2026-09-01', inForce: false })]
    await renderDialog(KpiModelParametersEndDialog, { parameterSet: sets[0], sets })
    expect(wrapper.text()).toContain('The set that starts on 2026-09-01 stays in place.')
    expect(disabled('End')).toBe(true)
    await wrapper.find('textarea').setValue('UPS removed')
    await button('End').trigger('click')
    const [variables, { onSuccess }] = save.mock.calls[0]
    expect(variables).toEqual({
      facilityId: 7,
      id: null,
      set: {
        providerId: 'model',
        objectId: 20,
        effectiveFrom: '2026-06-15',
        values: {},
        justification: 'UPS removed',
      },
    })
    onSuccess()
    expect(wrapper.emitted('saved')).toEqual([['model', { from: '2026-06-15', to: '2026-08-31' }]])
  })

  it('accepts only days on which this set is in force', async () => {
    const sets = [set(3, { effectiveFrom: '2026-07-01' }), set(5, { effectiveFrom: '2026-09-01' })]
    await renderDialog(KpiModelParametersEndDialog, { parameterSet: sets[0], sets })
    await wrapper.find('textarea').setValue('UPS removed')
    expect(disabled('End')).toBe(false)
    const pick = async (...day) => {
      wrapper.findComponent({ name: 'DatePicker' }).vm.$emit('update:modelValue', new Date(...day))
      await flushPromises()
    }
    await pick(2026, 6, 1)
    expect(wrapper.text()).toContain('The set starts on 2026-07-01')
    expect(disabled('End')).toBe(true)
    await pick(2026, 8, 1)
    expect(wrapper.text()).toContain('Another set takes over on 2026-09-01')
    expect(disabled('End')).toBe(true)
    await pick(2026, 7, 31)
    expect(disabled('End')).toBe(false)
  })
})

describe('KpiModelParameters', () => {
  beforeEach(() => {
    parameterSets.value = [
      set(1, { values: { 'loss.a': 0.5, 'loss.b': 1 }, supersededBy: 3, inForce: false }),
      set(2, { objectId: 21, objectName: null, values: {}, inForce: false }),
      set(3),
      set(4, { objectId: null, objectName: null, values: { 'site.base': 12.25 } }),
    ]
  })

  it('lists current sets, those in force first, and the versions of one', async () => {
    await render(KpiModelParameters, { facility: FACILITY })
    const rows = wrapper.findAll('tbody tr').map((row) => row.text())
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatch(/Whole facility.*site\.base = 12\.25 kW.*In force.*Model-based/)
    expect(rows[1]).toContain('loss.a = 0.75 kW, loss.b = 3e-7')
    expect(rows[2]).toMatch(/\[21\].*None, ends the previous set.*Ended/)
    expect(wrapper.find('button[aria-label^="End "]').exists()).toBe(false)

    await wrapper.findAll('tbody tr')[1].trigger('click')
    const versions = wrapper.findAll('.dialog li').map((item) => item.text())
    expect(versions).toHaveLength(2)
    expect(versions[0]).toContain('Current version')
    expect(versions[1]).toContain('loss.a = 0.5 kW, loss.b = 1, from 2026-01-01')
    expect(versions[1]).toContain('by admin')
  })

  it('offers the end only of a set with values, and every power domain of the facility', async () => {
    await render(KpiModelParameters, { facility: FACILITY, canManage: true })
    expect(labelled('End model parameters of UPS-A from 2026-01-01').exists()).toBe(true)
    expect(labelled('End model parameters of [21] from 2026-01-01').exists()).toBe(false)
    wrapper.vm.add()
    await flushPromises()
    const dialog = wrapper.findComponent(KpiModelParametersDialog)
    expect(dialog.props()).toMatchObject({ visible: true, parameterSet: null })
    expect(dialog.props('providers').map((p) => p.id)).toEqual(['model'])
    expect(dialog.props('domains').map((d) => d.name)).toEqual(['UPS-A', 'UPS-B'])
  })

  it("reports only changes that affect days, and only of the facility's own provider", async () => {
    await render(KpiModelParameters, { facility: FACILITY, canManage: true })
    const days = { from: '2026-02-01', to: null }
    const dialog = wrapper.findComponent(KpiModelParametersDialog)
    dialog.vm.$emit('saved', 'model', null)
    dialog.vm.$emit('saved', 'other', days)
    expect(wrapper.emitted('changed')).toBeUndefined()
    dialog.vm.$emit('saved', 'model', days)
    expect(wrapper.emitted('changed')).toEqual([[days]])
  })
})
