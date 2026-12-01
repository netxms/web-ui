import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'

const { nodeDocument, nodeLoading, decommission, recommission, toastAdd } = vi.hoisted(() => ({
  nodeDocument: { value: null },
  nodeLoading: { value: false },
  decommission: vi.fn(),
  recommission: vi.fn(),
  toastAdd: vi.fn(),
}))

vi.mock('@/queries/useObjectQueries', async () => {
  const { computed: c } = await import('vue')
  return {
    useObject: () => ({
      data: c(() => nodeDocument.value),
      isLoading: c(() => nodeLoading.value),
    }),
    useDecommissionNode: () => ({ mutateAsync: decommission, isPending: ref(false) }),
    useRecommissionNode: () => ({ mutateAsync: recommission, isPending: ref(false) }),
  }
})

vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: toastAdd }) }))

const { default: DecommissionNodeDialog } = await import('../DecommissionNodeDialog.vue')

const NODE = { id: 10, name: 'server-01', class: 'Node' }

let wrapper

async function openDialog() {
  wrapper = mount(DecommissionNodeDialog, {
    props: { visible: false, object: NODE },
    attachTo: document.body,
    global: { plugins: [PrimeVue] },
  })
  await wrapper.setProps({ visible: true })
  // PrimeVue's Dialog mounts its teleported content a tick after it opens.
  await nextTick()
}

function button(label) {
  return [...document.querySelectorAll('.p-dialog button')].find(
    (b) => b.textContent.trim() === label,
  )
}

function dialogText() {
  return document.querySelector('.p-dialog')?.textContent ?? ''
}

async function click(label) {
  button(label).click()
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  nodeDocument.value = { ...NODE, state: { decommissioned: false } }
  nodeLoading.value = false
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('DecommissionNodeDialog', () => {
  it('decommissions a node that is not decommissioned yet', async () => {
    decommission.mockResolvedValue({ expirationTime: '2027-01-01T00:00:00Z' })
    await openDialog()

    expect(dialogText()).toContain('becomes unmanaged now')
    expect(button('Recommission')).toBeUndefined()
    await click('Decommission')

    expect(decommission).toHaveBeenCalledWith({ id: 10, body: { clearIpAddresses: false } })
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ summary: 'server-01 decommissioned' }),
    )
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })

  it('waits for the node document before offering either action', async () => {
    nodeDocument.value = null
    nodeLoading.value = true
    await openDialog()

    expect(dialogText()).toContain('Reading')
    expect(button('Decommission').disabled).toBe(true)
  })

  it('moves the date of a decommissioned node', async () => {
    nodeDocument.value = { ...NODE, state: { decommissioned: true } }
    decommission.mockResolvedValue({ expirationTime: '2027-01-01T00:00:00Z' })
    await openDialog()

    expect(dialogText()).toContain('already decommissioned')
    expect(button('Decommission')).toBeUndefined()
    await click('Change date')

    expect(decommission).toHaveBeenCalledOnce()
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ summary: 'server-01: deletion date changed' }),
    )
  })

  it('recommissions a decommissioned node and points at Manage', async () => {
    nodeDocument.value = { ...NODE, state: { decommissioned: true } }
    recommission.mockResolvedValue(undefined)
    await openDialog()
    await click('Recommission')

    expect(recommission).toHaveBeenCalledWith(10)
    expect(decommission).not.toHaveBeenCalled()
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: 'server-01 recommissioned',
        detail: expect.stringContaining('Manage'),
      }),
    )
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })

  it('stays open with the server reason when recommission is refused', async () => {
    nodeDocument.value = { ...NODE, state: { decommissioned: true } }
    recommission.mockRejectedValue(
      Object.assign(new Error('Node is not decommissioned'), { status: 409 }),
    )
    await openDialog()
    await click('Recommission')

    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', detail: 'Node is not decommissioned' }),
    )
    expect(wrapper.emitted('update:visible')).toBeUndefined()
  })

  it('leaves a 403 to the client-wide toast', async () => {
    nodeDocument.value = { ...NODE, state: { decommissioned: true } }
    recommission.mockRejectedValue(Object.assign(new Error('Access denied'), { status: 403 }))
    await openDialog()
    await click('Recommission')

    expect(toastAdd).not.toHaveBeenCalled()
  })
})
