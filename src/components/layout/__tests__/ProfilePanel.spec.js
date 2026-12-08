import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, reactive } from 'vue'
import { mount } from '@vue/test-utils'

// The real auth store needs a vue-query injection context at setup.
const user = ref(null)
const authStoreStub = reactive({ user, logout: () => {} })
vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => authStoreStub,
}))

const ProfilePanel = (await import('@/components/layout/ProfilePanel.vue')).default

beforeEach(() => {
  user.value = null
})

function mountPanel() {
  return mount(ProfilePanel, {
    global: {
      stubs: {
        Popover: { template: '<div><slot /></div>', methods: { hide() {}, toggle() {} } },
        Button: true,
        RouterLink: true,
        ChangePasswordDialog: {
          name: 'ChangePasswordDialog',
          props: ['visible', 'userId'],
          template: '<div class="password-dialog-stub" />',
        },
      },
      mocks: { $router: { push() {} } },
    },
  })
}

describe('ProfilePanel identity block', () => {
  it('derives the avatar initial from the username', () => {
    user.value = { id: 1, username: 'admin' }
    expect(mountPanel().text()).toContain('A')
  })

  it('renders the username exactly once', () => {
    user.value = { id: 1, username: 'admin' }
    const matches = mountPanel().text().match(/admin/g) ?? []
    expect(matches).toHaveLength(1)
  })

  it('falls back to a placeholder when no user is loaded', () => {
    user.value = null
    expect(mountPanel().text()).toContain('?')
  })
})

describe('ProfilePanel password change', () => {
  it('opens Change Password for the signed-in account, whatever its rights', async () => {
    user.value = { id: 12, username: 'operator' }
    const wrapper = mountPanel()
    const dialog = () => wrapper.findComponent({ name: 'ChangePasswordDialog' })
    expect(dialog().props('visible')).toBe(false)

    await wrapper.findAll('button').find((b) => b.text() === 'Change password').trigger('click')
    expect(dialog().props('visible')).toBe(true)
    expect(dialog().props('userId')).toBe(12)
  })
})
