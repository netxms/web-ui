import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'

const { setPassword } = vi.hoisted(() => ({ setPassword: vi.fn() }))

vi.mock('@/queries/useUserQueries', () => ({
  useSetPassword: () => ({ mutate: setPassword, isPending: ref(false) }),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 7 } }) }))

const { default: ChangePasswordDialog } = await import('../ChangePasswordDialog.vue')

let wrapper

async function open(userId) {
  wrapper = mount(ChangePasswordDialog, {
    props: { visible: true, userId },
    attachTo: document.body,
    global: { plugins: [PrimeVue] },
  })
  await nextTick()
}

const dialog = () => document.querySelector('.p-dialog')
const input = (id) => dialog().querySelector(`#${id}`)
const submit = () =>
  [...dialog().querySelectorAll('button')].find((b) => b.textContent.includes('Change Password'))

async function type(id, value) {
  const el = input(id)
  el.value = value
  el.dispatchEvent(new Event('input'))
  await nextTick()
}

afterEach(() => {
  wrapper?.unmount()
  vi.clearAllMocks()
})

describe('ChangePasswordDialog', () => {
  it('asks for the current password on your own account and sends it, empty included', async () => {
    await open(7)
    expect(input('current-password')).not.toBeNull()
    await type('new-password', 'n3w')
    await type('confirm-password', 'n3w')
    submit().click()
    await flushPromises()
    expect(setPassword).toHaveBeenCalledWith(
      { userId: 7, newPassword: 'n3w', oldPassword: '' },
      expect.anything(),
    )
  })

  it('resets another account without the current password', async () => {
    await open(9)
    expect(input('current-password')).toBeNull()
    await type('new-password', 'n3w')
    await type('confirm-password', 'n3w')
    submit().click()
    await flushPromises()
    expect(setPassword).toHaveBeenCalledWith({ userId: 9, newPassword: 'n3w' }, expect.anything())
  })

  it('says inline when the server refuses your own change', async () => {
    setPassword.mockImplementation((_request, { onError }) =>
      onError(Object.assign(new Error('Access denied'), { status: 403 })),
    )
    await open(7)
    await type('current-password', 'wrong')
    await type('new-password', 'n3w')
    await type('confirm-password', 'n3w')
    submit().click()
    await flushPromises()
    expect(dialog().querySelector('[role="alert"]').textContent).toBe(
      'The current password is wrong, or this account may not change its password.',
    )
  })
})
