import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'

const { mutateAsync, routerPush, zones } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  routerPush: vi.fn(),
  zones: { value: null },
}))

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal()),
  useRouter: () => ({ push: routerPush }),
}))
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))
vi.mock('@/queries/useObjectQueries', () => ({
  useObjects: () => ({ data: ref([{ id: 2, class: 'ServiceRoot' }]) }),
  useZones: () => zones.value,
  useCreateObject: () => ({ mutateAsync, isPending: ref(false) }),
}))

const CreateNodeDialog = (await import('../CreateNodeDialog.vue')).default

// The shell is a PrimeVue Dialog; the stub renders its slots in place and a Create button.
const ShellStub = defineComponent({
  props: { visible: Boolean, header: String, isValid: Boolean, isPending: Boolean },
  emits: ['create', 'update:visible'],
  setup(props, { slots, emit }) {
    return () =>
      h('div', { class: 'shell', 'data-valid': String(props.isValid) }, [
        h('h2', props.header),
        slots.intro?.(),
        slots.default?.(),
        h('div', { class: 'footer' }, slots['footer-extra']?.()),
        h('button', { class: 'create-btn', onClick: () => emit('create') }, 'Create'),
      ])
  },
})

// Records the value and lets a test pick, the way the tree picker hands back a tree node.
const PickerStub = defineComponent({
  props: { modelValue: Object, dialogTitle: String, label: String },
  emits: ['update:modelValue'],
  setup(props) {
    return () =>
      h('div', {
        class: 'picker',
        'data-title': props.dialogTitle,
        'data-value': props.modelValue?.name ?? '',
      })
  },
})

const DMZ = { id: 520, name: 'DMZ', class: 'Zone', uin: 7 }

async function mountDialog(props = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(CreateNodeDialog, {
    props: { visible: false, parentObject: { id: 2 }, ...props },
    global: {
      plugins: [PrimeVue, pinia],
      stubs: { CreateDialogShell: ShellStub, ObjectPickerInput: PickerStub },
    },
  })
  await wrapper.setProps({ visible: true })
  await flushPromises()
  return wrapper
}

const zonePicker = (wrapper) =>
  wrapper.findAllComponents(PickerStub).find((p) => p.props('dialogTitle') === 'Select Zone')

/** Text input or checkbox by the text of its label. */
function field(wrapper, label) {
  const target = wrapper.findAll('label').find((l) => l.text().replace(/\s*\*$/, '') === label)
  return wrapper.find(`[id="${target.attributes('for')}"]`)
}

const addressInput = (wrapper) => field(wrapper, 'Primary host name or IP address')
const nameInput = (wrapper) => field(wrapper, 'Name')

async function fillAndCreate(wrapper, { name } = {}) {
  if (name) await nameInput(wrapper).setValue(name)
  await addressInput(wrapper).setValue('10.0.0.5')
  await wrapper.find('.create-btn').trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  zones.value = ref([DMZ])
  mutateAsync.mockResolvedValue({ id: 901 })
})

describe('CreateNodeDialog', () => {
  it('sends the zone UIN, not the object id, for a zone picked from the tree', async () => {
    const wrapper = await mountDialog()
    // Tree nodes carry no UIN.
    zonePicker(wrapper).vm.$emit('update:modelValue', { id: 520, name: 'DMZ', class: 'Zone' })
    await fillAndCreate(wrapper, { name: 'node-a' })

    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ zoneUIN: 7 }))
  })

  it('blocks Create while a picked zone has no known UIN', async () => {
    zones.value = ref([])
    const wrapper = await mountDialog()
    zonePicker(wrapper).vm.$emit('update:modelValue', { id: 520, name: 'DMZ', class: 'Zone' })
    await nameInput(wrapper).setValue('node-a')
    await addressInput(wrapper).setValue('10.0.0.5')

    expect(wrapper.find('.shell').attributes('data-valid')).toBe('false')
  })

  it('opens with the prefilled name and zone', async () => {
    const wrapper = await mountDialog({ prefill: { name: 'branch-gw-07', zoneUin: 7 } })

    expect(nameInput(wrapper).element.value).toBe('branch-gw-07')
    expect(zonePicker(wrapper).attributes('data-value')).toBe('DMZ')
  })

  it('applies a prefilled zone once the zone list arrives', async () => {
    zones.value = ref([])
    const list = zones.value
    const wrapper = await mountDialog({ prefill: { name: 'gw', zoneUin: 7 } })
    expect(zonePicker(wrapper).attributes('data-value')).toBe('')

    list.value = [DMZ]
    await flushPromises()
    expect(zonePicker(wrapper).attributes('data-value')).toBe('DMZ')
  })

  it('names the node after its address when no name is entered', async () => {
    const wrapper = await mountDialog()
    await addressInput(wrapper).setValue(' 10.0.0.5 ')
    expect(nameInput(wrapper).attributes('placeholder')).toBe('10.0.0.5')

    await fillAndCreate(wrapper)
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ name: '10.0.0.5', primaryName: '10.0.0.5' }),
    )
  })

  it('requires an address unless the node is marked as having none', async () => {
    const wrapper = await mountDialog()
    await nameInput(wrapper).setValue('node-a')
    expect(wrapper.find('.shell').attributes('data-valid')).toBe('false')

    await field(wrapper, 'Node without IP address').setValue(true)
    expect(wrapper.find('.shell').attributes('data-valid')).toBe('true')

    await wrapper.find('.create-btn').trigger('click')
    await flushPromises()
    expect(mutateAsync.mock.calls[0][0].name).toBe('node-a')
    expect(mutateAsync.mock.calls[0][0].primaryName).toBeUndefined()
  })

  it('drops the entered address and requires a name for a node without address', async () => {
    const wrapper = await mountDialog()
    await addressInput(wrapper).setValue('10.0.0.5')
    await field(wrapper, 'Node without IP address').setValue(true)

    expect(addressInput(wrapper).element.value).toBe('')
    expect(wrapper.find('.shell').attributes('data-valid')).toBe('false')
  })

  it('opens without address when prefilled so', async () => {
    const wrapper = await mountDialog({ prefill: { name: 'tunnel-node', noIpAddress: true } })

    expect(addressInput(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.find('.shell').attributes('data-valid')).toBe('true')
  })

  it('sends the agent secret only when entered', async () => {
    const wrapper = await mountDialog()
    await fillAndCreate(wrapper)
    expect(mutateAsync.mock.calls[0][0].agent.sharedSecret).toBeUndefined()
    expect(mutateAsync.mock.calls[0][0].bacnet).toEqual({ port: 47808, proxy: undefined })
  })

  it('opens the new node by default', async () => {
    const wrapper = await mountDialog()
    await fillAndCreate(wrapper, { name: 'node-a' })

    expect(routerPush).toHaveBeenCalledWith({
      name: 'infrastructure',
      params: { objectId: 901 },
    })
    expect(mutateAsync.mock.calls[0][0].creationFlags & 0x0008).toBe(0)
  })

  it('in hand-off mode creates unmanaged, emits the node and does not navigate', async () => {
    const wrapper = await mountDialog({
      handOff: true,
      forceUnmanaged: true,
      header: 'Create Node and Bind Tunnel',
    })
    expect(wrapper.find('.footer').text()).toBe('')

    await fillAndCreate(wrapper, { name: 'node-a' })

    expect(mutateAsync.mock.calls[0][0].creationFlags & 0x0008).toBe(0x0008)
    expect(wrapper.emitted('created')[0][0]).toEqual({
      node: { id: 901, name: 'node-a' },
      unmanaged: false,
    })
    expect(routerPush).not.toHaveBeenCalled()
  })
})
