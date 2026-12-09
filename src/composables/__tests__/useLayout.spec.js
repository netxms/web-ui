import { describe, it, expect, vi, afterEach } from 'vitest'
import { prefs } from '@/utils/appStorage'

/** A stand-in for the window's media query; `change` fires its listeners. */
function stubMedia(matches) {
  const listeners = []
  globalThis.matchMedia = vi.fn(() => ({
    matches,
    addEventListener: (_type, listener) => listeners.push(listener),
  }))
  return { change: (next) => listeners.forEach((listener) => listener({ matches: next })) }
}

// The layout state is module-level, read once on import.
async function load() {
  vi.resetModules()
  const { useLayout } = await import('@/composables/useLayout')
  return useLayout()
}

afterEach(() => {
  delete globalThis.matchMedia
  prefs.set('sidebarCollapsed', false)
})

describe('useLayout sidebar', () => {
  it('treats a browser without matchMedia as wide', async () => {
    const layout = await load()

    expect(layout.isSidebarOverlay.value).toBe(false)
  })

  it('collapses a docked sidebar and remembers it', async () => {
    stubMedia(false)
    const layout = await load()

    layout.hideSidebar()

    expect(layout.isSidebarCollapsed.value).toBe(true)
    expect((await load()).isSidebarCollapsed.value).toBe(true)
  })

  it('opens and closes a drawer below 1024 px without touching the docked choice', async () => {
    prefs.set('sidebarCollapsed', true)
    stubMedia(true)
    const layout = await load()

    expect(layout.isSidebarOverlay.value).toBe(true)
    expect(layout.isSidebarDrawerOpen.value).toBe(false)

    layout.showSidebar()
    expect(layout.isSidebarDrawerOpen.value).toBe(true)
    expect(layout.isSidebarCollapsed.value).toBe(true)

    layout.hideSidebar()
    expect(layout.isSidebarDrawerOpen.value).toBe(false)
    expect(prefs.get('sidebarCollapsed')).toBe(true)
  })

  it('closes the drawer when the window crosses the width', async () => {
    const media = stubMedia(true)
    const layout = await load()
    layout.showSidebar()

    media.change(false)

    expect(layout.isSidebarOverlay.value).toBe(false)
    expect(layout.isSidebarDrawerOpen.value).toBe(false)
  })
})
