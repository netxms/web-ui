import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'

let mutateAsync = vi.fn()
vi.mock('@/queries/useDciConfigQueries', () => ({
  useQueryMetricValue: () => ({ mutateAsync, isPending: ref(false), reset: vi.fn() }),
}))

const nodesById = new Map([[600, { id: 600, class: 'Node', name: 'app-03' }]])
vi.mock('@/queries/useObjectQueries', async () => {
  const { computed, toValue } = await import('vue')
  return {
    useObject: (id) => ({ data: computed(() => nodesById.get(toValue(id)) ?? null) }),
    useObjectsByIds: () => ({ objectsById: computed(() => nodesById) }),
  }
})

const { default: DciQueryDialog } = await import('../DciQueryDialog.vue')

const node = { id: 502, class: 'Node', name: 'web-01' }

// The tree picker behind it needs the whole object store; a pick is all these tests need.
const ObjectPickerFieldStub = {
  props: ['modelValue', 'emptyLabel'],
  emits: ['update:modelValue'],
  template: `<div>
    {{ modelValue || emptyLabel }}
    <button type="button" @click="$emit('update:modelValue', 600)">Pick</button>
  </div>`,
}

/** Mounted closed, then opened, as the picker and the General tab drive it. */
async function openDialog(props) {
  const wrapper = mount(DciQueryDialog, {
    props: { visible: false, origin: 'agent', object: node, ...props },
    attachTo: document.body,
    // A real Transition, so the Dialog's `show` (on enter) fires.
    global: {
      plugins: [PrimeVue],
      stubs: { transition: false, ObjectPickerField: ObjectPickerFieldStub },
    },
  })
  await wrapper.setProps({ visible: true })
  await nextTick()
  await flushPromises()
  return wrapper
}

const input = () => document.querySelector('.p-dialog input')
const button = (label) =>
  [...document.querySelectorAll('.p-dialog button')].find((b) => b.textContent.trim() === label)
const byTestId = (id) => document.querySelector(`[data-testid="${id}"]`)

async function type(value) {
  input().value = value
  input().dispatchEvent(new Event('input'))
  await nextTick()
}

describe('DciQueryDialog', () => {
  beforeEach(() => {
    mutateAsync = vi.fn().mockResolvedValue({ value: '12.75' })
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('reads a complete name as soon as it opens', async () => {
    await openDialog({ name: 'System.CPU.Usage' })
    expect(mutateAsync).toHaveBeenCalledWith({
      objectId: 502,
      origin: 'agent',
      name: 'System.CPU.Usage',
    })
    expect(byTestId('query-value').textContent).toBe('12.75')
    expect(document.body.textContent).toContain('before transformation')
  })

  it('shows an empty value as such', async () => {
    mutateAsync.mockResolvedValue({ value: '' })
    await openDialog({ name: 'Agent.Version' })
    expect(byTestId('query-value').textContent).toBe('(empty value)')
  })

  it('waits for the argument of a (*) metric, with the * selected', async () => {
    await openDialog({ name: 'FileSystem.Free(*)' })
    expect(mutateAsync).not.toHaveBeenCalled()
    expect(input().selectionStart).toBe(16)
    expect(input().selectionEnd).toBe(17)
    expect(button('Query').disabled).toBe(true)
    expect(document.body.textContent).toContain('Replace * with the argument')

    await type('FileSystem.Free(/var)')
    expect(button('Query').disabled).toBe(false)
    button('Query').click()
    await flushPromises()
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'FileSystem.Free(/var)' }),
    )
  })

  it('hides a value once the name it was read for changes', async () => {
    await openDialog({ name: 'System.CPU.Usage' })
    expect(byTestId('query-value')).not.toBeNull()
    await type('System.CPU.Usage5')
    expect(byTestId('query-value')).toBeNull()
  })

  it('says why a read failed', async () => {
    mutateAsync.mockRejectedValue({ status: 404, data: { reason: 'No such instance' } })
    await openDialog({ name: 'FileSystem.Free(/nope)' })
    expect(byTestId('query-error').textContent).toContain('No such instance.')
  })

  it('names the missing right without asking the server', async () => {
    const limited = { ...node, effectiveRights: { read: true, readSnmpData: false } }
    await openDialog({ origin: 'snmp', name: '.1.3.6.1.2.1.1.5.0', object: limited })
    expect(mutateAsync).not.toHaveBeenCalled()
    expect(byTestId('query-blocker').textContent).toContain(
      'You need the Read SNMP data right on web-01.',
    )
    expect(button('Query').disabled).toBe(true)
  })

  it('reads a template through a chosen node', async () => {
    await openDialog({
      name: 'System.CPU.Usage',
      object: { id: 901, class: 'Template', name: 'Linux' },
    })
    expect(mutateAsync).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('(choose a node)')
    expect(byTestId('query-blocker')).toBeNull()
    expect(button('Query').disabled).toBe(true)

    button('Pick').click()
    await nextTick()
    button('Query').click()
    await flushPromises()
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ objectId: 600 }))
  })

  it('notes that SNMP reads ignore the DCI overrides', async () => {
    await openDialog({ origin: 'snmp', name: '.1.3.6.1.2.1.1.5.0', snmpOverrides: true })
    expect(document.body.textContent).toContain("this DCI's overrides are not used")
  })

  it('offers Select with the name as typed when asked to', async () => {
    const wrapper = await openDialog({ name: 'FileSystem.Free(*)', selectable: true })
    expect(button('Select').disabled).toBe(true)
    await type('FileSystem.Free(/)')
    button('Select').click()
    expect(wrapper.emitted('select')).toEqual([['FileSystem.Free(/)']])
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })

  it('has no Select by default', async () => {
    await openDialog({ name: 'System.CPU.Usage' })
    expect(button('Select')).toBeUndefined()
  })
})
