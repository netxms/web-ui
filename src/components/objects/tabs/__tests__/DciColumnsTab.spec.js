import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, reactive, ref, toValue } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'

const { queryTable, confirmRequire, walk } = vi.hoisted(() => ({
  queryTable: vi.fn(),
  confirmRequire: vi.fn(),
  walk: {},
}))

vi.mock('@/queries/useDciConfigQueries', () => ({
  useQueryTable: () => ({ mutateAsync: queryTable, isPending: ref(false) }),
}))
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: confirmRequire }) }))
vi.mock('@/queries/useObjectQueries', () => ({
  useObject: (id) => ({
    data: computed(() => (toValue(id) === 300 ? { id: 300, class: 'Node', name: 'db-02' } : null)),
  }),
}))
vi.mock('@/composables/useSnmpWalk', async () => {
  const { ref: vueRef, shallowRef: vueShallowRef, computed: vueComputed } = await import('vue')
  return {
    useSnmpWalk: () => {
      walk.status = vueRef('idle')
      walk.rows = vueShallowRef([])
      walk.error = vueShallowRef(null)
      walk.start = vi.fn(() => {
        walk.status.value = 'running'
      })
      return {
        status: walk.status,
        rows: walk.rows,
        error: walk.error,
        running: vueComputed(() => walk.status.value === 'running'),
        start: walk.start,
      }
    },
  }
})

const { default: DciColumnsTab } = await import('../DciColumnsTab.vue')

const AppTableStub = {
  name: 'AppTable',
  props: ['columns', 'rows'],
  template: `<div class="table-stub">
    <div v-for="row in rows" :key="row.id" class="row">
      <span v-for="col in columns" :key="col.id" :class="'cell-' + col.id"><slot name="cell" :col="col" :row="row" /></span>
    </div>
    <slot v-if="!rows.length" name="empty" />
  </div>`,
}
const ColumnDialogStub = {
  name: 'DciTableColumnDialog',
  props: ['visible', 'column', 'existingNames'],
  emits: ['update:visible', 'save'],
  template: '<div class="column-dialog-stub" />',
}
const NodePickerStub = {
  name: 'ObjectPickerDialog',
  props: ['visible', 'title', 'selectable'],
  emits: ['update:visible', 'select'],
  template: '<div class="node-picker-stub" />',
}

const node = { id: 100, class: 'Node', name: 'web-01' }
const template = { id: 200, class: 'Template', name: 'Linux' }

let wrapper

function column(name, extra = {}) {
  return {
    name,
    displayName: name,
    dataType: 'string',
    instanceColumn: false,
    convertSnmpStringToHex: false,
    snmpOid: null,
    flags: 0,
    ...extra,
  }
}

function mountTab({ owner = node, ...formFields } = {}) {
  const form = reactive({
    type: 'table',
    origin: 'agent',
    name: 'System.Processes',
    flags: 0,
    sourceNode: 0,
    snmpAgentName: '',
    columns: [],
    ...formFields,
  })
  wrapper = mount(DciColumnsTab, {
    props: { form, objectId: owner.id, ownerObject: owner },
    global: {
      plugins: [PrimeVue],
      stubs: {
        AppTable: AppTableStub,
        DciTableColumnDialog: ColumnDialogStub,
        ObjectPickerDialog: NodePickerStub,
      },
      directives: { tooltip: {} },
    },
  })
  return form
}

const button = (text) => wrapper.findAll('button').find((b) => b.text() === text)
const rowButton = (rowIndex, label) =>
  wrapper.findAll('.row')[rowIndex].find(`button[aria-label="${label}"]`)
const names = (form) => form.columns.map((c) => c.name)

afterEach(() => {
  wrapper?.unmount()
  vi.clearAllMocks()
})

describe('DciColumnsTab list', () => {
  it('shows each column with its type, instance mark and aggregation from the flags', () => {
    mountTab({
      columns: [
        column('PID', { dataType: 'uint32', instanceColumn: true, flags: 0x0130 }),
        column('NAME'),
      ],
    })
    const rows = wrapper.findAll('.row')
    expect(rows).toHaveLength(2)
    expect(rows[0].find('.cell-dataType').text()).toBe('Unsigned Integer (32-bit)')
    expect(rows[0].find('.cell-instance i').exists()).toBe(true)
    expect(rows[0].find('.cell-aggregation').text()).toBe('Max')
    expect(rows[1].find('.cell-instance i').exists()).toBe(false)
  })

  it('adds, edits, moves and deletes columns', async () => {
    const form = mountTab({ columns: [column('PID'), column('NAME')] })
    const dialog = () => wrapper.findComponent({ name: 'DciTableColumnDialog' })

    await button('Add Column').trigger('click')
    expect(dialog().props('visible')).toBe(true)
    expect(dialog().props('column')).toBeNull()
    expect(dialog().props('existingNames')).toEqual(['PID', 'NAME'])
    dialog().vm.$emit('save', column('USER'))
    await nextTick()
    expect(names(form)).toEqual(['PID', 'NAME', 'USER'])

    await rowButton(1, 'Edit').trigger('click')
    expect(dialog().props('column').name).toBe('NAME')
    expect(dialog().props('existingNames')).toEqual(['PID', 'USER'])
    dialog().vm.$emit('save', column('COMMAND'))
    await nextTick()
    expect(names(form)).toEqual(['PID', 'COMMAND', 'USER'])

    await rowButton(2, 'Move up').trigger('click')
    expect(names(form)).toEqual(['PID', 'USER', 'COMMAND'])
    await rowButton(0, 'Move down').trigger('click')
    expect(names(form)).toEqual(['USER', 'PID', 'COMMAND'])
    expect(rowButton(0, 'Move up').attributes('disabled')).toBeDefined()

    await rowButton(1, 'Delete').trigger('click')
    expect(names(form)).toEqual(['USER', 'COMMAND'])
  })
})

describe('DciColumnsTab instance column', () => {
  const WARNING = 'No instance (key) column'

  it('warns until a column is the instance column', () => {
    mountTab({ columns: [column('NAME')] })
    expect(wrapper.text()).toContain(WARNING)
    wrapper.unmount()
    mountTab({ columns: [column('PID', { instanceColumn: true })] })
    expect(wrapper.text()).not.toContain(WARNING)
  })

  it('offers the SNMP instance OID column on an SNMP table only, which also ends the warning', async () => {
    mountTab()
    expect(wrapper.find('#columns-instance-oid').exists()).toBe(false)
    wrapper.unmount()

    const form = mountTab({ origin: 'snmp', name: '1.3.6.1.2.1.2.2.1.1' })
    expect(wrapper.text()).toContain(WARNING)
    await wrapper.find('#columns-instance-oid').setValue(true)
    expect(form.flags).toBe(0x200000)
    expect(wrapper.text()).not.toContain(WARNING)
  })
})

describe('DciColumnsTab Query...', () => {
  const processes = {
    table: {
      columns: [
        { name: 'PID', displayName: 'PID', dataType: 1, instanceColumn: true },
        { name: 'NAME', displayName: 'Name', dataType: 4, instanceColumn: false },
      ],
    },
  }

  it('fills an empty list from the owner node without asking', async () => {
    queryTable.mockResolvedValue(processes)
    const form = mountTab()
    await button('Query...').trigger('click')
    await flushPromises()
    expect(confirmRequire).not.toHaveBeenCalled()
    expect(queryTable).toHaveBeenCalledWith({
      objectId: 100,
      origin: 'agent',
      name: 'System.Processes',
    })
    expect(names(form)).toEqual(['PID', 'NAME'])
    expect(form.columns[0]).toMatchObject({ dataType: 'uint32', instanceColumn: true })
    expect(wrapper.text()).toContain('2 columns read from web-01.')
  })

  it('asks before replacing columns, and reads the source node when there is one', async () => {
    queryTable.mockResolvedValue(processes)
    const form = mountTab({ sourceNode: 300, columns: [column('OLD')] })
    await button('Query...').trigger('click')
    expect(confirmRequire).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Replace columns', acceptLabel: 'Replace' }),
    )
    expect(queryTable).not.toHaveBeenCalled()

    confirmRequire.mock.calls[0][0].accept()
    await flushPromises()
    expect(queryTable).toHaveBeenCalledWith(expect.objectContaining({ objectId: 300 }))
    expect(names(form)).toEqual(['PID', 'NAME'])
    expect(wrapper.text()).toContain('2 columns read from db-02.')
  })

  it('on a template, reads from a node the user picks', async () => {
    queryTable.mockResolvedValue(processes)
    mountTab({ owner: template })
    await button('Query...').trigger('click')
    const picker = wrapper.findComponent({ name: 'ObjectPickerDialog' })
    expect(picker.props('visible')).toBe(true)
    expect(picker.props('selectable')(node)).toBe(true)
    expect(picker.props('selectable')(template)).toBe(false)
    expect(queryTable).not.toHaveBeenCalled()

    picker.vm.$emit('select', node)
    await flushPromises()
    expect(queryTable).toHaveBeenCalledWith(expect.objectContaining({ objectId: 100 }))
  })

  it('says why a read failed and leaves the columns alone', async () => {
    queryTable.mockRejectedValue({ status: 404, data: { reason: 'Metric is not supported' } })
    const form = mountTab()
    await button('Query...').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('The source does not support this table.')
    expect(form.columns).toEqual([])
  })

  it('is off for an origin it cannot read, and without a name', () => {
    mountTab({ origin: 'push' })
    expect(button('Query...').attributes('disabled')).toBeDefined()
    wrapper.unmount()
    mountTab({ name: '  ' })
    expect(button('Query...').attributes('disabled')).toBeDefined()
  })

  it('walks the parent of an SNMP table OID and makes a column per column number', async () => {
    const base = '1.3.6.1.2.1.2.2.1'
    const form = mountTab({ origin: 'snmp', name: `.${base}.1`, snmpAgentName: 'second' })
    await button('Query...').trigger('click')
    expect(walk.start).toHaveBeenCalledWith({ objectId: 100, oid: base, snmpAgentName: 'second' })

    walk.rows.value = [
      { oid: `${base}.1.1`, type: 'INTEGER', name: 'ifIndex.1', objectOid: `${base}.1` },
      { oid: `${base}.2.1`, type: 'OCTET STRING', name: 'ifDescr.1', objectOid: `${base}.2` },
    ]
    walk.status.value = 'completed'
    await nextTick()
    expect(names(form)).toEqual(['ifIndex', 'ifDescr'])
    expect(form.columns[0].snmpOid).toBe(`${base}.1`)
  })
})
