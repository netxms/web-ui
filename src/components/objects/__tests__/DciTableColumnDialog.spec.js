import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import Select from 'primevue/select'
import DciTableColumnDialog from '../DciTableColumnDialog.vue'

// PrimeVue's Select binds a matchMedia listener on mount; jsdom does not provide one.
window.matchMedia ??= () => ({
  matches: false,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
})

let wrapper

async function open(props = {}) {
  wrapper = mount(DciTableColumnDialog, {
    props: { visible: true, column: null, existingNames: [], ...props },
    attachTo: document.body,
    global: { plugins: [PrimeVue] },
  })
  await nextTick()
}

const dialog = () => document.querySelector('.p-dialog')
function field(labelText) {
  const label = [...dialog().querySelectorAll('label')].find(
    (l) => l.textContent.replace('*', '').trim() === labelText,
  )
  return document.getElementById(label.htmlFor)
}
const saveButton = () =>
  [...dialog().querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save')

async function type(labelText, value) {
  const el = field(labelText)
  el.value = value
  el.dispatchEvent(new Event('input'))
  await nextTick()
}

afterEach(() => {
  wrapper?.unmount()
})

describe('DciTableColumnDialog', () => {
  it('adds a column: display name defaults to the name, aggregation goes into the flags', async () => {
    await open()
    expect(dialog().textContent).toContain('Add Column')
    await type('Name', ' PID ')
    field('This column is the instance (key) column').click()
    await type('SNMP object ID', '.1.3.6.1.2.1.25.4.2.1.1')
    const aggregation = wrapper
      .findAllComponents(Select)
      .find((s) => s.props('options').some((o) => o.label === 'Average'))
    aggregation.vm.$emit('update:modelValue', 3)
    await nextTick()

    saveButton().click()
    await nextTick()
    expect(wrapper.emitted('save')[0][0]).toEqual({
      name: 'PID',
      displayName: 'PID',
      dataType: 'int32',
      instanceColumn: true,
      convertSnmpStringToHex: false,
      snmpOid: '1.3.6.1.2.1.25.4.2.1.1',
      flags: 0x30,
    })
    expect(wrapper.emitted('update:visible')[0]).toEqual([false])
  })

  it('refuses a name another column has, and an OID that is not one', async () => {
    await open({ existingNames: ['PID'] })
    await type('Name', 'PID')
    expect(dialog().textContent).toContain('A column with this name already exists.')
    expect(saveButton().disabled).toBe(true)

    await type('Name', 'NAME')
    await type('SNMP object ID', '1.3.x')
    expect(dialog().textContent).toContain('OID must be numbers separated by dots')
    expect(saveButton().disabled).toBe(true)

    await type('SNMP object ID', '')
    expect(saveButton().disabled).toBe(false)
  })

  it('edits a column as given and keeps what it does not show', async () => {
    const column = {
      name: 'USER',
      displayName: 'User',
      dataType: 'string',
      instanceColumn: false,
      convertSnmpStringToHex: true,
      snmpOid: null,
      flags: 0x0414,
      aggregationFunction: 'min',
    }
    await open({ column, existingNames: ['PID'] })
    expect(dialog().textContent).toContain('Edit Column')
    expect(field('Name').value).toBe('USER')
    expect(field('Display name').value).toBe('User')

    saveButton().click()
    await nextTick()
    expect(wrapper.emitted('save')[0][0]).toEqual({ ...column, snmpOid: null })
  })
})
