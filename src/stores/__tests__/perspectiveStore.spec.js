import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { ref, reactive } from 'vue'

// The real auth store resolves a vue-query client at setup, which needs an injection context.
const sessionGuid = ref(null)
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => reactive({ sessionGuid }) }))

const { usePerspectiveStore } = await import('@/stores/perspectiveStore')
const { userPrefs } = await import('@/utils/appStorage')

const at = (path, params = {}) => ({ path, params })

describe('perspectiveStore', () => {
  let pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    sessionGuid.value = 'session-a'
    localStorage.clear()
  })

  // Swapping the active pinia does not stop the previous one: its store watchers stay
  // subscribed to the shared auth refs and would answer the next test's session change.
  afterEach(() => {
    pinia._e.stop()
  })

  it('remembers the last path of each perspective', () => {
    const store = usePerspectiveStore()
    store.savePath('/dashboards', '/dashboards/42')

    expect(store.getLastPath('/dashboards')).toBe('/dashboards/42')
    expect(store.getLastPath('/logs')).toBeNull()
  })

  it('forgets the previous account paths when the session changes', async () => {
    const store = usePerspectiveStore()
    store.savePath('/dashboards', '/dashboards/42')

    sessionGuid.value = null
    sessionGuid.value = 'session-b'
    await flushPromises()

    expect(store.getLastPath('/dashboards')).toBeNull()
  })

  describe('catalog perspectives', () => {
    it('remember the item last open there with the account preferences', () => {
      const store = usePerspectiveStore()
      store.noteCatalogItem(
        at('/configuration/users-groups/12', { sectionId: 'users-groups', entityId: '12' }),
      )
      store.noteCatalogItem(at('/logs/EventLog', { logName: 'EventLog' }))

      expect(userPrefs.get('perspectives.lastItem')).toEqual({
        '/configuration': 'users-groups',
        '/logs': 'EventLog',
      })
      expect(store.getLastPath('/configuration')).toBe('/configuration/users-groups')
      expect(store.getLastPath('/logs')).toBe('/logs/EventLog')
      expect(store.getLastPath('/tools')).toBeNull()
    })

    it('forget the item once the overview is open again', () => {
      const store = usePerspectiveStore()
      store.noteCatalogItem(at('/tools/mac-search', { toolId: 'mac-search' }))
      store.noteCatalogItem(at('/tools'))

      expect(store.getLastPath('/tools')).toBeNull()
      expect(userPrefs.get('perspectives.lastItem')).toBeUndefined()
    })

    it('prefer where this tab left the perspective', () => {
      const store = usePerspectiveStore()
      store.noteCatalogItem(at('/logs/syslog', { logName: 'syslog' }))
      store.savePath('/logs', '/logs/EventLog?t=1h')

      expect(store.getLastPath('/logs')).toBe('/logs/EventLog?t=1h')
    })

    it('keep the item open now when the sign-in sync replaces the preferences', async () => {
      const store = usePerspectiveStore()
      store.noteCatalogItem(at('/tools/mac-search', { toolId: 'mac-search' }))

      userPrefs.replace({ theme: 'dark' }, '1')
      await flushPromises()

      expect(userPrefs.get('perspectives.lastItem')).toEqual({ '/tools': 'mac-search' })
      expect(userPrefs.get('theme')).toBe('dark')
    })

    it('take nothing from the previous account into the next sign-in', async () => {
      const store = usePerspectiveStore()
      store.noteCatalogItem(at('/tools/mac-search', { toolId: 'mac-search' }))
      store.noteCatalogItem(at('/login'))

      userPrefs.replace({}, '2')
      await flushPromises()

      expect(userPrefs.get('perspectives.lastItem')).toBeUndefined()
    })

    it('leave other perspectives to the tab', () => {
      const store = usePerspectiveStore()
      store.noteCatalogItem(at('/dashboards/42', { dashboardId: '42' }))

      expect(userPrefs.get('perspectives.lastItem')).toBeUndefined()
      expect(store.getLastPath('/dashboards')).toBeNull()
    })
  })
})
