import { ref } from 'vue'
import { prefs } from '@/utils/appStorage'

/** Below this window width the sidebar is a drawer over the content instead of a column. */
export const SIDEBAR_OVERLAY_QUERY = '(max-width: 1023.98px)'

const isNavCollapsed = ref(prefs.get('navCollapsed', false) === true)
const isSidebarVisible = ref(false)
// User preference, independent of whether the current route offers a sidebar at all.
const isSidebarCollapsed = ref(prefs.get('sidebarCollapsed', false) === true)
const isAiChatOpen = ref(false)

// jsdom has no matchMedia.
const overlayMedia = globalThis.matchMedia?.(SIDEBAR_OVERLAY_QUERY) ?? null
const isSidebarOverlay = ref(overlayMedia?.matches ?? false)
// Never stored: the drawer starts closed on every load and after every resize across the width.
const isSidebarDrawerOpen = ref(false)
overlayMedia?.addEventListener('change', (event) => {
  isSidebarOverlay.value = event.matches
  isSidebarDrawerOpen.value = false
})

/** For sign-out: `isAiChatOpen` is module state and would outlive the session. */
export function closeAiChat() {
  isAiChatOpen.value = false
}

export function useLayout() {
  function toggleNav() {
    isNavCollapsed.value = !isNavCollapsed.value
    prefs.set('navCollapsed', isNavCollapsed.value)
  }

  function toggleSidebar() {
    isSidebarVisible.value = !isSidebarVisible.value
  }

  /** Docked: un-collapse (remembered). Overlay: open the drawer. */
  function showSidebar() {
    if (isSidebarOverlay.value) {
      isSidebarDrawerOpen.value = true
      return
    }
    isSidebarCollapsed.value = false
    prefs.set('sidebarCollapsed', false)
  }

  /** Docked: collapse (remembered). Overlay: close the drawer. */
  function hideSidebar() {
    if (isSidebarOverlay.value) {
      isSidebarDrawerOpen.value = false
      return
    }
    isSidebarCollapsed.value = true
    prefs.set('sidebarCollapsed', true)
  }

  function setSidebarVisible(visible) {
    isSidebarVisible.value = visible
  }

  function toggleAiChat() {
    isAiChatOpen.value = !isAiChatOpen.value
  }

  return {
    isNavCollapsed,
    isSidebarVisible,
    isSidebarCollapsed,
    isSidebarOverlay,
    isSidebarDrawerOpen,
    isAiChatOpen,
    toggleNav,
    toggleSidebar,
    showSidebar,
    hideSidebar,
    setSidebarVisible,
    toggleAiChat,
    closeAiChat,
  }
}
