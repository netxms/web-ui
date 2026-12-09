import { describe, it, expect, vi, afterEach } from 'vitest'
import { prefs } from '@/utils/appStorage'

/** A window of `width` px: answers max-width queries; `resize` fires the ones that flip. */
function stubWindow(width) {
  const lists = []
  globalThis.matchMedia = vi.fn((query) => {
    const max = Number(/max-width: ([\d.]+)px/.exec(query)[1])
    const list = { max, listeners: [], addEventListener: (_type, fn) => list.listeners.push(fn) }
    Object.defineProperty(list, 'matches', { get: () => width <= list.max })
    lists.push(list)
    return list
  })
  return {
    resize(next) {
      const before = lists.map((list) => list.matches)
      width = next
      lists.forEach((list, i) => {
        if (list.matches !== before[i])
          list.listeners.forEach((fn) => fn({ matches: list.matches }))
      })
    },
  }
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
  prefs.set('navCollapsed', false)
})

describe('useLayout sidebar', () => {
  it('treats a browser without matchMedia as wide', async () => {
    const layout = await load()

    expect(layout.isSidebarOverlay.value).toBe(false)
  })

  it('docks only where a default-width sidebar leaves the view 48rem', async () => {
    // 90 px rail + 280 px sidebar + 2rem padding + 48rem view.
    stubWindow(1170)
    expect((await load()).isSidebarOverlay.value).toBe(false)

    stubWindow(1169)
    expect((await load()).isSidebarOverlay.value).toBe(true)

    stubWindow(1100)
    expect((await load()).isSidebarOverlay.value).toBe(true)
  })

  it('docks 30 px sooner with the navigation collapsed, and switches when it is toggled', async () => {
    const win = stubWindow(1150)
    const layout = await load()
    expect(layout.isSidebarOverlay.value).toBe(true)
    layout.showSidebar()

    layout.toggleNav()
    expect(layout.isSidebarOverlay.value).toBe(false)
    expect(layout.isSidebarDrawerOpen.value).toBe(false)

    win.resize(1139)
    expect(layout.isSidebarOverlay.value).toBe(true)
  })

  it('collapses a docked sidebar and remembers it', async () => {
    stubWindow(1440)
    const layout = await load()

    layout.hideSidebar()

    expect(layout.isSidebarCollapsed.value).toBe(true)
    expect((await load()).isSidebarCollapsed.value).toBe(true)
  })

  it('opens and closes a drawer without touching the docked choice', async () => {
    prefs.set('sidebarCollapsed', true)
    stubWindow(760)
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

  it('closes the drawer when the window grows wide enough to dock', async () => {
    const win = stubWindow(1100)
    const layout = await load()
    layout.showSidebar()

    win.resize(1200)

    expect(layout.isSidebarOverlay.value).toBe(false)
    expect(layout.isSidebarDrawerOpen.value).toBe(false)
  })

  it('keeps the drawer open across a threshold that belongs to the other navigation width', async () => {
    const win = stubWindow(1100)
    const layout = await load()
    layout.showSidebar()

    // Past the collapsed rail's threshold (1140), short of the expanded rail's (1170).
    win.resize(1150)

    expect(layout.isSidebarOverlay.value).toBe(true)
    expect(layout.isSidebarDrawerOpen.value).toBe(true)
  })
})
