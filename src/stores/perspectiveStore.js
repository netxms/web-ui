import { nextTick, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from '@/stores/authStore'
import { userPrefs } from '@/utils/appStorage'

/** Catalog perspectives: the route param naming the item open in each. */
const CATALOG_ITEM_PARAMS = {
  '/logs': 'logName',
  '/tools': 'toolId',
  '/configuration': 'sectionId',
}

/** `{ [root]: itemId }`; an absent root means its overview was last open. */
const LAST_ITEM_FIELD = 'perspectives.lastItem'

function catalogRootOf(path) {
  return Object.keys(CATALOG_ITEM_PARAMS).find(
    (root) => path === root || path.startsWith(`${root}/`),
  )
}

function lastItems() {
  const stored = userPrefs.get(LAST_ITEM_FIELD)
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
}

export const usePerspectiveStore = defineStore('perspective', () => {
  const authStore = useAuthStore()
  const lastPathByRoot = ref({})

  function savePath(root, path) {
    lastPathByRoot.value[root] = path
  }

  /**
   * Where this tab last left the perspective; for a catalog perspective, else the item the
   * account last had open there in any session.
   *
   * @param {string} root
   * @returns {string|null}
   */
  function getLastPath(root) {
    const inTab = lastPathByRoot.value[root]
    if (inTab) return inTab
    const item = CATALOG_ITEM_PARAMS[root] ? lastItems()[root] : null
    return typeof item === 'string' && item ? `${root}/${encodeURIComponent(item)}` : null
  }

  /** The catalog perspective this tab is in, and its item (null on the overview). */
  let current = null

  function writeCurrent() {
    if (!current) return
    const items = { ...lastItems() }
    if (current.item) items[current.root] = current.item
    else delete items[current.root]
    if (Object.keys(items).length > 0) userPrefs.set(LAST_ITEM_FIELD, items)
    else userPrefs.remove(LAST_ITEM_FIELD)
  }

  /** @param {import('vue-router').RouteLocationNormalized} route */
  function noteCatalogItem(route) {
    const root = catalogRootOf(route.path)
    const item = root ? route.params[CATALOG_ITEM_PARAMS[root]] : null
    current = root ? { root, item: typeof item === 'string' && item ? item : null } : null
    writeCurrent()
  }

  // The sign-in sync replaces the preferences with the server's copy, which predates where a tab
  // opened on a deep link is now. It ignores writes until the replace settles, hence the tick.
  watch(userPrefs.revision, () => nextTick(writeCurrent))

  // The store outlives a sign-out, and remembered paths name objects the previous account could
  // read.
  watch(
    () => authStore.sessionGuid,
    () => {
      lastPathByRoot.value = {}
    },
  )

  return { lastPathByRoot, savePath, getLastPath, noteCatalogItem }
})
