import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import Tooltip from 'primevue/tooltip'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'

const { getObject, issueMobileDeviceToken, revokeMobileDeviceToken, confirmRequire, notify } =
  vi.hoisted(() => ({
    getObject: vi.fn(),
    issueMobileDeviceToken: vi.fn(),
    revokeMobileDeviceToken: vi.fn(),
    confirmRequire: vi.fn(),
    notify: vi.fn(),
  }))

vi.mock('@/api/objectsApi', () => ({ getObject, issueMobileDeviceToken, revokeMobileDeviceToken }))
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: confirmRequire }) }))
vi.mock('@/utils/notify', () => ({ notify }))

const { default: MobileDeviceActionDialogs } = await import('../MobileDeviceActionDialogs.vue')

const DEVICE = { id: 80, name: 'pos-01', class: 'MobileDevice', status: 0 }
const TOKEN = 'abcdefghijklmnopqrstuvwxyz234567'

let wrapper

async function mountDialogs() {
  wrapper = mount(MobileDeviceActionDialogs, {
    attachTo: document.body,
    global: {
      plugins: [PrimeVue, [VueQueryPlugin, { queryClient: new QueryClient() }]],
      directives: { tooltip: Tooltip },
    },
  })
  await nextTick()
}

async function dispatch(name) {
  document.dispatchEvent(new CustomEvent(name, { detail: { object: DEVICE } }))
  await flushPromises()
  await nextTick()
}

const dialog = () => document.querySelector('.p-dialog')
const answerConfirm = (accept) =>
  confirmRequire.mockImplementation((options) => (accept ? options.accept() : options.reject()))

afterEach(() => {
  wrapper?.unmount()
  vi.clearAllMocks()
})

describe('MobileDeviceActionDialogs', () => {
  it('issues a first token without asking and shows it once', async () => {
    getObject.mockResolvedValue({ ...DEVICE, tokenIssueTime: null })
    issueMobileDeviceToken.mockResolvedValue({ token: TOKEN, issueTime: '2027-01-02T10:00:00Z' })
    await mountDialogs()
    await dispatch('mobileDevice:issueToken')

    expect(confirmRequire).not.toHaveBeenCalled()
    expect(issueMobileDeviceToken).toHaveBeenCalledWith(80)
    expect(dialog().textContent).toContain('pos-01')
    expect(dialog().querySelector('input').value).toBe(TOKEN)

    const close = [...dialog().querySelectorAll('button')].find((b) =>
      b.textContent.includes('Close'),
    )
    close.click()
    await nextTick()
    await flushPromises()
    expect(document.body.textContent).not.toContain(TOKEN)
    expect(document.querySelector('input')?.value ?? '').not.toBe(TOKEN)
  })

  it('asks before replacing a token the device already has', async () => {
    getObject.mockResolvedValue({ ...DEVICE, tokenIssueTime: '2027-01-01T08:00:00Z' })
    answerConfirm(false)
    await mountDialogs()
    await dispatch('mobileDevice:issueToken')

    expect(confirmRequire).toHaveBeenCalledTimes(1)
    expect(confirmRequire.mock.calls[0][0]).toMatchObject({
      message: 'Issue a new agent token for',
      subject: 'pos-01',
    })
    expect(issueMobileDeviceToken).not.toHaveBeenCalled()
    expect(dialog()).toBeNull()

    answerConfirm(true)
    issueMobileDeviceToken.mockResolvedValue({ token: TOKEN, issueTime: '2027-01-02T10:00:00Z' })
    await dispatch('mobileDevice:issueToken')
    expect(issueMobileDeviceToken).toHaveBeenCalledWith(80)
    expect(dialog().querySelector('input').value).toBe(TOKEN)
  })

  it('revokes only after confirmation', async () => {
    answerConfirm(false)
    await mountDialogs()
    await dispatch('mobileDevice:revokeToken')
    expect(revokeMobileDeviceToken).not.toHaveBeenCalled()

    answerConfirm(true)
    revokeMobileDeviceToken.mockResolvedValue(null)
    await dispatch('mobileDevice:revokeToken')
    expect(revokeMobileDeviceToken).toHaveBeenCalledWith(80)
    expect(notify).toHaveBeenCalledWith({ summary: 'Agent token revoked', detail: 'pos-01' })
  })

  it('reports a failed request, leaving 403 to the API client', async () => {
    getObject.mockResolvedValue({ ...DEVICE, tokenIssueTime: null })
    issueMobileDeviceToken.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }))
    await mountDialogs()
    await dispatch('mobileDevice:issueToken')
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', summary: 'Could not issue agent token' }),
    )
    expect(dialog()).toBeNull()

    notify.mockClear()
    issueMobileDeviceToken.mockRejectedValue(Object.assign(new Error('denied'), { status: 403 }))
    await dispatch('mobileDevice:issueToken')
    expect(notify).not.toHaveBeenCalled()
  })
})
