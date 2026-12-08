import { beforeEach, describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import PrimeVue from 'primevue/config'
import DciGeneralTab from '../DciGeneralTab.vue'
import DciMetricPickerDialog from '../../DciMetricPickerDialog.vue'
import DciQueryDialog from '../../DciQueryDialog.vue'
import MibOidPickerDialog from '@/components/mibs/MibOidPickerDialog.vue'
import { notifyNotImplemented } from '@/utils/notImplemented'

// PrimeVue's Select binds a matchMedia listener on mount; jsdom does not provide one.
window.matchMedia =
  window.matchMedia ??
  (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))

vi.mock('@/queries/useObjectQueries', () => ({
  useObject: () => ({ data: ref(null) }),
  useObjectSnmpConfig: () => ({ data: ref(null) }),
}))

vi.mock('@/queries/useMappingTableQueries', () => ({
  useMappingTables: () => ({ data: ref([]), isLoading: ref(false), error: ref(null) }),
  useMappingTable: () => ({ data: ref(null) }),
}))

vi.mock('@/utils/notImplemented', () => ({ notifyNotImplemented: vi.fn() }))

const { queryTable } = vi.hoisted(() => ({ queryTable: vi.fn() }))
vi.mock('@/queries/useDciConfigQueries', () => ({
  useQueryTable: () => ({ mutateAsync: queryTable }),
}))

const stubs = {
  DciMetricPickerDialog: true,
  DciQueryDialog: true,
  MibOidPickerDialog: true,
  ObjectPickerField: true,
}

function mountTab(formFields, dciType = 'item', ownerObject = { id: 100, class: 'Node' }) {
  const form = reactive({
    origin: 'agent',
    name: '',
    description: '',
    dataType: 'int32',
    flags: 0,
    sourceNode: 0,
    pollingScheduleType: 'default',
    retentionType: 'default',
    mappingTableId: 0,
    snmpPort: 0,
    snmpVersion: 0,
    ...formFields,
  })
  const wrapper = mount(DciGeneralTab, {
    props: { form, dciType, objectId: 100, ownerObject },
    global: { plugins: [PrimeVue], stubs },
  })
  return { form, wrapper }
}

const selectButton = (wrapper) =>
  wrapper.findAll('button').find((button) => button.text() === 'Select...')

describe('DciGeneralTab metric picker', () => {
  beforeEach(() => {
    notifyNotImplemented.mockClear()
  })

  it.each([
    ['agent', 'item', 'agentMetric'],
    ['agent', 'table', 'agentTable'],
    ['driver', 'item', 'driverMetric'],
    ['internal', 'item', 'internalMetric'],
    ['internal', 'table', 'internalTable'],
  ])('opens the %s list on a %s DCI', async (origin, dciType, kind) => {
    const { wrapper } = mountTab({ origin }, dciType)

    await selectButton(wrapper).trigger('click')

    const dialog = wrapper.findComponent(DciMetricPickerDialog)
    expect(dialog.props('kind')).toBe(kind)
    expect(dialog.props('visible')).toBe(true)
    expect(notifyNotImplemented).not.toHaveBeenCalled()
  })

  it('offers no list for a device driver table, which the server cannot collect', () => {
    const { wrapper } = mountTab({ origin: 'driver' }, 'table')

    expect(selectButton(wrapper)).toBeUndefined()
    expect(wrapper.findComponent(DciMetricPickerDialog).exists()).toBe(false)
  })

  it.each([
    ['trafficobserver', 'item', 'Traffic observer metric list'],
    ['trafficobserver', 'table', 'Traffic observer metric list'],
    ['winperf', 'item', 'Windows performance counter list'],
    ['smclp', 'item', 'SM-CLP target list'],
  ])('still has no route for the %s list on a %s DCI', async (origin, dciType, label) => {
    const { wrapper } = mountTab({ origin }, dciType)

    await selectButton(wrapper).trigger('click')

    expect(notifyNotImplemented).toHaveBeenCalledWith(label)
    expect(wrapper.findComponent(DciMetricPickerDialog).exists()).toBe(false)
  })

  it('reads the owner by default', () => {
    const { wrapper } = mountTab({ origin: 'agent' })

    expect(wrapper.findComponent(DciMetricPickerDialog).props('objectId')).toBe(100)
  })

  it('reads an overriding source node, even one whose object could not be loaded', () => {
    const { wrapper } = mountTab({ origin: 'agent', sourceNode: 200 })

    const dialog = wrapper.findComponent(DciMetricPickerDialog)
    expect(dialog.props('objectId')).toBe(200)
    expect(dialog.props('object')).toBeNull()
  })

  it('sets name, description and data type from a picked metric', () => {
    const { form, wrapper } = mountTab({ origin: 'agent' })

    wrapper.findComponent(DciMetricPickerDialog).vm.$emit('select', {
      name: 'System.CPU.Usage',
      description: 'CPU usage',
      dataType: 'float',
    })

    expect(form).toMatchObject({
      name: 'System.CPU.Usage',
      description: 'CPU usage',
      dataType: 'float',
    })
  })
})

describe('DciGeneralTab table pick', () => {
  const pick = (wrapper, name = 'System.Processes') =>
    wrapper.findComponent(DciMetricPickerDialog).vm.$emit('select', { name, description: name })

  beforeEach(() => {
    queryTable.mockReset()
  })

  it('fills the columns of a table DCI that has none from the picked table', async () => {
    queryTable.mockResolvedValue({
      table: { columns: [{ name: 'PID', displayName: 'PID', dataType: 1, instanceColumn: true }] },
    })
    const { form, wrapper } = mountTab({ origin: 'agent', columns: [] }, 'table')
    pick(wrapper)
    await flushPromises()
    expect(queryTable).toHaveBeenCalledWith({
      objectId: 100,
      origin: 'agent',
      name: 'System.Processes',
    })
    expect(form.columns).toMatchObject([{ name: 'PID', dataType: 'uint32', instanceColumn: true }])
  })

  it('keeps columns already defined, and an item DCI has none to fill', async () => {
    const { wrapper } = mountTab({ origin: 'agent', columns: [{ name: 'X' }] }, 'table')
    pick(wrapper)
    const item = mountTab({ origin: 'internal', columns: [] }, 'item')
    pick(item.wrapper)
    await flushPromises()
    expect(queryTable).not.toHaveBeenCalled()
  })

  it('stays quiet when the read fails, as legacy does', async () => {
    queryTable.mockRejectedValue({ status: 503 })
    const { form, wrapper } = mountTab({ origin: 'script', columns: [] }, 'table')
    pick(wrapper, 'Tables::Disks')
    await flushPromises()
    expect(form.columns).toEqual([])
  })
})

describe('DciGeneralTab SNMP walk', () => {
  it('walks the owner node through the additional agent the DCI names', () => {
    const { wrapper } = mountTab({ origin: 'snmp', snmpAgentName: ' ups ' })

    const dialog = wrapper.findComponent(MibOidPickerDialog)
    expect(dialog.props('walkObjectId')).toBe(100)
    expect(dialog.props('walkSnmpAgent')).toBe('ups')
  })

  it('walks the source node when one overrides the owner', () => {
    const { wrapper } = mountTab({ origin: 'snmp', sourceNode: 200 })

    expect(wrapper.findComponent(MibOidPickerDialog).props('walkObjectId')).toBe(200)
  })

  it('offers no walk on a template, which has nothing to walk', () => {
    const { wrapper } = mountTab({ origin: 'snmp' }, 'item', { id: 100, class: 'Template' })

    expect(wrapper.findComponent(MibOidPickerDialog).props('walkObjectId')).toBeNull()
  })
})

describe('DciGeneralTab Query...', () => {
  const queryButton = (wrapper) =>
    wrapper.findAll('button').find((button) => button.text() === 'Query...')

  it.each(['internal', 'agent', 'snmp', 'websvc', 'script', 'driver', 'smclp', 'netconf'])(
    'reads a %s metric as typed',
    async (origin) => {
      const { wrapper } = mountTab({ origin, name: 'Some.Metric' })

      await queryButton(wrapper).trigger('click')

      const dialog = wrapper.findComponent(DciQueryDialog)
      expect(dialog.props()).toMatchObject({ visible: true, origin, name: 'Some.Metric' })
      expect(dialog.props('objectId')).toBe(100)
    },
  )

  it.each(['push', 'winperf', 'ssh', 'mqtt', 'otlp', 'computed'])(
    'offers nothing for %s, which the server cannot read on demand',
    (origin) => {
      const { wrapper } = mountTab({ origin, name: 'Some.Metric' })

      expect(queryButton(wrapper)).toBeUndefined()
    },
  )

  it('leaves table DCIs to the columns page', () => {
    const { wrapper } = mountTab({ origin: 'agent', name: 'FileSystem.Volumes' }, 'table')

    expect(queryButton(wrapper)).toBeUndefined()
  })

  it('needs a name', () => {
    const { wrapper } = mountTab({ origin: 'agent', name: '  ' })

    expect(queryButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('reads the source node when one overrides the owner', () => {
    const { wrapper } = mountTab({ origin: 'agent', name: 'Agent.Version', sourceNode: 200 })

    expect(wrapper.findComponent(DciQueryDialog).props('objectId')).toBe(200)
  })

  it('flags SNMP overrides, which the read does not use', () => {
    const plain = mountTab({ origin: 'snmp', name: '.1.3.6.1.2.1.1.5.0' }).wrapper
    expect(plain.findComponent(DciQueryDialog).props('snmpOverrides')).toBe(false)

    const overriding = mountTab({ origin: 'snmp', name: '.1.3.6.1.2.1.1.5.0', snmpPort: 1161 })
    expect(overriding.wrapper.findComponent(DciQueryDialog).props('snmpOverrides')).toBe(true)
  })
})
