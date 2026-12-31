import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import KpiDeclarationDialog from '../KpiDeclarationDialog.vue'
import KpiDeclarations from '../KpiDeclarations.vue'
import KpiMeteringProfile from '../KpiMeteringProfile.vue'
import KpiProfileDialog from '../KpiProfileDialog.vue'
import catalogDocument from '../../../../../mocks/v1/kpi/catalog.json'

const mutate = vi.fn()
const deleteRecord = vi.fn()
const failure = ref(null)
const profile = ref([])
const declarations = ref([])
const query = (data) => ({
  data,
  error: ref(null),
  isLoading: ref(false),
  refetch: vi.fn(),
})
const mutation = () => ({ mutate, reset: vi.fn(), isPending: ref(false), error: failure })

vi.mock('@/queries/useKpiQueries', () => ({
  useKpiCatalog: () => query(ref(catalogDocument)),
  useKpiMeteringProfile: () => query(profile),
  useKpiDeclarations: () => query(declarations),
  useSetKpiProfileRecord: () => mutation(),
  useDeclareKpiValue: () => mutation(),
  useDeleteKpiProfileRecord: () => ({ mutateAsync: deleteRecord }),
}))
vi.mock('@/queries/useUserQueries', () => ({ useUserDirectory: () => ({ users: ref([]) }) }))
const requireConfirm = vi.fn()
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: requireConfirm }) }))
const addToast = vi.fn()
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: addToast }) }))

const Dialog = {
  props: ['visible', 'header'],
  template: '<div v-if="visible" class="dialog"><slot /><slot name="footer" /></div>',
}

async function render(component, props) {
  const wrapper = mount(component, {
    props: { facilityId: 7, ...props },
    global: { plugins: [PrimeVue], stubs: { Dialog }, directives: { tooltip: {} } },
  })
  await flushPromises()
  return wrapper
}

const press = (wrapper, label) =>
  wrapper
    .findAll('button')
    .find((b) => b.text() === label)
    .trigger('click')

const definition = (key) => catalogDocument.declarationKeys.find((d) => d.key === key)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }))
  failure.value = null
  profile.value = [
    {
      slot: 'eed.eit',
      state: 'METERED',
      expectedBindings: 4,
      summingLevel: { class: 'PowerDomain', domainType: 'PDU' },
      comments: 'Row PDUs',
    },
  ]
  declarations.value = []
})

describe('KpiProfileDialog', () => {
  it('suggests the meters found for a quantity without a record', async () => {
    const wrapper = await render(KpiProfileDialog, {
      visible: true,
      slotTag: 'eed.win',
      foundMeters: 3,
    })
    expect(wrapper.text()).toContain('Not specified')
    expect(mutate).not.toHaveBeenCalled()
    await press(wrapper, 'Save')
    expect(mutate.mock.calls[0][0]).toEqual({
      facilityId: 7,
      record: {
        slot: 'eed.win',
        state: 'METERED',
        expectedBindings: 3,
        summingLevel: null,
        comments: '',
      },
    })
  })

  it('keeps the stored level, and closes only when the server took the record', async () => {
    const wrapper = await render(KpiProfileDialog, {
      visible: true,
      slotTag: 'eed.eit',
      record: profile.value[0],
    })
    await press(wrapper, 'Save')
    const [{ record }, { onSuccess }] = mutate.mock.calls[0]
    expect(record).toEqual(profile.value[0])
    failure.value = { status: 400, message: 'Slot cannot be bound at given summing level' }
    await flushPromises()
    expect(wrapper.text()).toContain('Slot cannot be bound at given summing level')
    expect(wrapper.emitted('update:visible')).toBeUndefined()
    onSuccess()
    expect(wrapper.emitted('saved')).toEqual([['eed.eit']])
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })
})

describe('KpiDeclarationDialog', () => {
  it('declares from the suggested day and names the value that follows', async () => {
    const wrapper = await render(KpiDeclarationDialog, {
      visible: true,
      definition: definition('generatorEmissionFactor'),
      records: [{ key: 'generatorEmissionFactor', effectiveFrom: '2099-01-01', value: '650' }],
      suggestedDay: '2026-01-01',
    })
    const declare = wrapper.findAll('button').find((b) => b.text() === 'Declare')
    expect(declare.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('In force until 2099-01-01')
    await wrapper.findComponent({ name: 'InputNumber' }).vm.$emit('update:modelValue', 700.25)
    await press(wrapper, 'Declare')
    expect(mutate.mock.calls[0][0].declaration).toEqual({
      key: 'generatorEmissionFactor',
      value: '700.25',
      effectiveFrom: '2026-01-01',
    })
  })

  it('says that a value of the same day is replaced', async () => {
    const wrapper = await render(KpiDeclarationDialog, {
      visible: true,
      definition: definition('gridFlexibility'),
      records: [{ key: 'gridFlexibility', effectiveFrom: '2026-01-01', value: 'NO' }],
      suggestedDay: '2026-01-01',
    })
    expect(wrapper.text()).toContain('Replaces No, declared for the same day.')
  })
})

describe('KpiMeteringProfile', () => {
  it('has a row for every quantity, and only reads without the right', async () => {
    const wrapper = await render(KpiMeteringProfile)
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(
      catalogDocument.slots.filter((slot) => slot.tier === 'FIRST_CLASS').length,
    )
    expect(wrapper.text()).toContain('Power domain (PDU)')
    expect(wrapper.text()).toContain('Not declared')
    expect(wrapper.findAll('tbody button')).toHaveLength(0)
    await rows[0].trigger('click')
    expect(wrapper.find('.dialog').exists()).toBe(false)
  })

  it('clears a record after a confirmation and reports a refusal', async () => {
    const wrapper = await render(KpiMeteringProfile, { canManage: true })
    await wrapper.find('[aria-label="Clear IT equipment energy"]').trigger('click')
    expect(deleteRecord).not.toHaveBeenCalled()
    const { accept } = requireConfirm.mock.calls[0][0]
    deleteRecord.mockRejectedValueOnce(new Error('Database failure'))
    await accept()
    expect(addToast.mock.calls[0][0].detail).toBe('Database failure')
    expect(wrapper.emitted('changed')).toBeUndefined()
    await accept()
    expect(deleteRecord).toHaveBeenCalledWith({ facilityId: 7, slot: 'eed.eit' })
    expect(wrapper.emitted('changed')).toEqual([['eed.eit']])
  })
})

describe('KpiDeclarations', () => {
  it('shows the value in force today and the one that follows', async () => {
    declarations.value = [
      { key: 'gridEmissionFactor', effectiveFrom: '2020-01-01', value: '92.5' },
      { key: 'gridEmissionFactor', effectiveFrom: '2099-01-01', value: '80' },
    ]
    const wrapper = await render(KpiDeclarations)
    const row = wrapper.findAll('tbody tr').find((r) => r.text().includes('Grid emission factor'))
    expect(row.text()).toMatch(/92[.,]5 g CO2eq\/kWh/)
    expect(row.text()).toContain('80 g CO2eq/kWh from 2099-01-01')
    expect(wrapper.find('[aria-label^="Declare"]').exists()).toBe(false)
    await row.trigger('click')
    expect(wrapper.find('.dialog').text()).toContain('2099-01-01')
  })
})
