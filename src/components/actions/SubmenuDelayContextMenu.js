import ContextMenu from 'primevue/contextmenu'

// PrimeVue swaps the open submenu on the first mouseenter, so a pointer cutting diagonally
// towards a submenu opens whichever sibling it brushes. Here a sibling takes over only after the
// pointer rests on it; leaving it first (into the open submenu, or out of the menu) cancels.
export const SUBMENU_SWITCH_DELAY_MS = 200

const base = ContextMenu.methods
const BaseSub = ContextMenu.components.ContextMenuSub

const VIEWPORT_MARGIN_PX = 4

/**
 * PrimeVue lines a submenu that does not fit below its item up with the item's bottom, so a tall
 * one runs off the top of the window. Like a desktop menu, it starts at its item and moves up only
 * as far as it must to fit, never past the top edge.
 */
function fitSubmenuVertically(list) {
  const itemTop = list.parentElement.getBoundingClientRect().top
  const bottomLimit = document.documentElement.clientHeight - VIEWPORT_MARGIN_PX
  const top = Math.max(VIEWPORT_MARGIN_PX, Math.min(itemTop, bottomLimit - list.offsetHeight))
  list.style.top = `${top - itemTop}px`
}

/**
 * Below PrimeVue's breakpoint a submenu opens inside its menu, which then grows past the bottom of
 * the window; there the menu ends at the bottom edge and scrolls. Above it submenus fly out, and a
 * scrolling menu would clip them.
 */
function fitMenuHeight(container, submenusInline) {
  const space =
    document.documentElement.clientHeight -
    container.getBoundingClientRect().top -
    VIEWPORT_MARGIN_PX
  const scrolls = submenusInline && space > 0
  container.style.maxHeight = scrolls ? `${space}px` : ''
  container.style.overflowY = scrolls ? 'auto' : ''
}

const ContextMenuSub = {
  // Renders its nested submenus by its own name.
  name: 'ContextMenuSub',
  extends: BaseSub,
  methods: {
    onEnter() {
      BaseSub.methods.onEnter.call(this)
      if (this.$refs.container) fitSubmenuVertically(this.$refs.container)
    },
  },
}

export default {
  // ContextMenuSub finds its host (classes, pass-through) by this name.
  name: 'ContextMenu',
  extends: ContextMenu,
  components: { ContextMenuSub },
  beforeUnmount() {
    clearTimeout(this.submenuSwitchTimer)
  },
  methods: {
    onItemMouseEnter(event) {
      clearTimeout(this.submenuSwitchTimer)
      const { processedItem } = event
      const siblingOpen = this.activeItemPath.some(
        (p) => p.parentKey === processedItem.parentKey && p.key !== processedItem.key,
      )
      if (!siblingOpen) {
        base.onItemMouseEnter.call(this, event)
        return
      }

      // currentTarget is only set while the event dispatches.
      const element = event.originalEvent.currentTarget
      const cancel = () => clearTimeout(timer)
      const timer = setTimeout(() => {
        element.removeEventListener('mouseleave', cancel)
        base.onItemMouseEnter.call(this, event)
      }, SUBMENU_SWITCH_DELAY_MS)
      element.addEventListener('mouseleave', cancel, { once: true })
      this.submenuSwitchTimer = timer
    },
    onItemClick(event) {
      clearTimeout(this.submenuSwitchTimer)
      base.onItemClick.call(this, event)
    },
    hide() {
      clearTimeout(this.submenuSwitchTimer)
      base.hide.call(this)
    },
    position() {
      base.position.call(this)
      fitMenuHeight(this.container, this.queryMatches)
    },
  },
}
