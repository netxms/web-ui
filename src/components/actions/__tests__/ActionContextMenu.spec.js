import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import ActionContextMenu from '@/components/actions/ActionContextMenu.vue'
import { SUBMENU_SWITCH_DELAY_MS } from '@/components/actions/SubmenuDelayContextMenu'

// PrimeVue's overlay listens for a touch-capable media query on mount; jsdom has no
// matchMedia at all.
window.matchMedia ??= () => ({
  matches: false,
  addEventListener: () => {},
  removeEventListener: () => {},
})

/** The menu is opened from a right click, which PrimeVue reads only for its coordinates. */
const openEvent = () => ({
  pageX: 10,
  pageY: 10,
  preventDefault: () => {},
  stopPropagation: () => {},
})

function press(key) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  window.dispatchEvent(event)
  return event
}

let rename
let remove
let wrapper

function mountMenu(items) {
  return mount(ActionContextMenu, {
    props: { items },
    global: { plugins: [PrimeVue] },
    attachTo: document.body,
  })
}

beforeEach(() => {
  rename = vi.fn()
  remove = vi.fn()
})

describe('ActionContextMenu shortcuts', () => {
  const items = () => [
    { id: 'rename', label: 'Rename', shortcut: 'F2', command: rename },
    { id: 'delete', label: 'Delete', shortcut: 'Del', command: remove },
    { id: 'poll', label: 'Poll', items: [{ id: 'status', label: 'Status', shortcut: 'F2' }] },
  ]

  it('runs the item whose shortcut was pressed while the menu is open', async () => {
    wrapper = mountMenu(items())
    wrapper.vm.show(openEvent())
    await wrapper.vm.$nextTick()

    press('F2')

    expect(rename).toHaveBeenCalledTimes(1)
    expect(rename.mock.calls[0][0].item.id).toBe('rename')
  })

  it('claims the key so nothing else acts on it', async () => {
    wrapper = mountMenu(items())
    wrapper.vm.show(openEvent())
    await wrapper.vm.$nextTick()

    expect(press('Delete').defaultPrevented).toBe(true)
    expect(remove).toHaveBeenCalledTimes(1)
  })

  it('ignores shortcuts while the menu is closed', () => {
    wrapper = mountMenu(items())

    press('F2')

    expect(rename).not.toHaveBeenCalled()
  })

  it('stops listening once the menu closes', async () => {
    wrapper = mountMenu(items())
    wrapper.vm.show(openEvent())
    await wrapper.vm.$nextTick()
    wrapper.vm.hide()
    await wrapper.vm.$nextTick()

    press('F2')

    expect(rename).not.toHaveBeenCalled()
  })

  it('leaves disabled items alone', async () => {
    wrapper = mountMenu([
      { id: 'rename', label: 'Rename', shortcut: 'F2', disabled: true, command: rename },
    ])
    wrapper.vm.show(openEvent())
    await wrapper.vm.$nextTick()

    press('F2')

    expect(rename).not.toHaveBeenCalled()
  })
})

describe('ActionContextMenu submenu switching', () => {
  const items = () => [
    { id: 'tools', label: 'Tools', items: [{ id: 'ssh', label: 'SSH terminal' }] },
    { id: 'maintenance', label: 'Maintenance', items: [{ id: 'enter', label: 'Enter' }] },
    { id: 'rename', label: 'Rename' },
  ]

  const itemRow = (label) =>
    [...document.querySelectorAll('li[role="menuitem"]')].find(
      (li) => li.querySelector('.p-contextmenu-item-content').textContent.trim() === label,
    )
  const content = (label) => itemRow(label).querySelector('.p-contextmenu-item-content')
  const expanded = (label) => itemRow(label).getAttribute('aria-expanded') === 'true'

  async function hover(label, type = 'mouseenter') {
    content(label).dispatchEvent(new MouseEvent(type))
    await wrapper.vm.$nextTick()
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    wrapper = mountMenu(items())
    wrapper.vm.show(openEvent())
    await wrapper.vm.$nextTick()
    await hover('Tools')
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('opens the first submenu at once', () => {
    expect(expanded('Tools')).toBe(true)
  })

  it('keeps the open submenu while the pointer brushes a sibling', async () => {
    await hover('Maintenance')
    expect(expanded('Tools')).toBe(true)
    expect(expanded('Maintenance')).toBe(false)

    await vi.advanceTimersByTimeAsync(SUBMENU_SWITCH_DELAY_MS)
    expect(expanded('Maintenance')).toBe(true)
    expect(expanded('Tools')).toBe(false)
  })

  it('does not switch when the pointer reaches the open submenu first', async () => {
    await hover('Maintenance')
    await hover('Maintenance', 'mouseleave')
    await hover('SSH terminal')

    await vi.advanceTimersByTimeAsync(SUBMENU_SWITCH_DELAY_MS)
    expect(expanded('Tools')).toBe(true)
    expect(expanded('Maintenance')).toBe(false)
  })

  it('closes the open submenu only after resting on a plain item', async () => {
    await hover('Rename')
    expect(expanded('Tools')).toBe(true)

    await vi.advanceTimersByTimeAsync(SUBMENU_SWITCH_DELAY_MS)
    expect(expanded('Tools')).toBe(false)
  })
})

describe('ActionContextMenu submenu placement', () => {
  const WINDOW_HEIGHT = 600
  let itemTop
  let submenuHeight

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(WINDOW_HEIGHT)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({
      top: itemTop,
      bottom: itemTop + 30,
      left: 0,
      right: 0,
      width: 0,
      height: 30,
    }))
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function () {
      return this.classList.contains('p-contextmenu-submenu') ? submenuHeight : 30
    })
  })

  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
  })

  /** Real transitions, so the submenu's enter hook positions it. */
  async function openTools() {
    wrapper = mount(ActionContextMenu, {
      props: {
        items: [{ id: 'tools', label: 'Tools', items: [{ id: 'ssh', label: 'SSH terminal' }] }],
      },
      global: { plugins: [PrimeVue], stubs: { transition: false } },
      attachTo: document.body,
    })
    wrapper.vm.show(openEvent())
    await wrapper.vm.$nextTick()
    // Earlier specs leave their portalled menus in <body>.
    const menu = [...document.querySelectorAll('.p-contextmenu')].at(-1)
    menu
      .querySelector('li[role="menuitem"] .p-contextmenu-item-content')
      .dispatchEvent(new MouseEvent('mouseenter'))
    await wrapper.vm.$nextTick()
    return menu.querySelector('.p-contextmenu-submenu')
  }

  it('starts level with its item when it fits below', async () => {
    itemTop = 100
    submenuHeight = 200
    expect((await openTools()).style.top).toBe('0px')
  })

  it('moves up only as far as it must to fit', async () => {
    itemTop = 500
    submenuHeight = 200
    // Bottom edge 4px above the window's bottom: 596 - 200 = 396.
    expect((await openTools()).style.top).toBe('-104px')
  })

  it('never goes above the top of the window', async () => {
    itemTop = 500
    submenuHeight = 700
    expect((await openTools()).style.top).toBe('-496px')
  })
})
