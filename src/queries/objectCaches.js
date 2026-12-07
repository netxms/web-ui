import {
  patchObjects,
  treeNeedsReload,
  listNeedsReload,
  documentOutdated,
  parentAdded,
  findObjectIds,
} from '@/utils/objectChangeSync'
import { DASHBOARD_ROOT_ID } from '@/api/dashboardsApi'
import { NETWORK_MAP_ROOT_ID } from '@/api/networkMapsApi'

// Object changes written into every cached copy of the object, whichever query holds it.

/** More outdated open documents than this in one frame are marked stale instead of reread. */
export const MAX_DOCUMENT_REFETCHES = 50

/**
 * What a cached query holding objects takes from a change. Every role is patched; `tree` and
 * `belongs` say when its structure is out of date, `document` that it is one object's document
 * keyed by the id at that index (`delegated`: possibly partial, read through a map or dashboard).
 *
 * @param {readonly unknown[]} queryKey
 * @returns {null | {
 *   tree?: number, belongs?: (object: object) => boolean, document?: number, delegated?: boolean
 * }}
 */
function cacheRole(queryKey) {
  const [scope, kind] = queryKey
  if (scope === 'dashboards' && kind === 'tree') return { tree: DASHBOARD_ROOT_ID }
  if (scope === 'network-maps' && kind === 'tree') return { tree: NETWORK_MAP_ROOT_ID }
  if (scope !== 'objects') return null
  switch (kind) {
    case 'subTree':
      // A filtered tree leaves objects out on purpose.
      return queryKey[3] == null ? { tree: Number(queryKey[2]) } : {}
    case 'children': {
      const parentId = Number(queryKey[2])
      const classes = queryKey[3]
      return {
        belongs: (object) =>
          (object.parentIds ?? []).includes(parentId) &&
          (!classes?.length || classes.includes(object.class)),
      }
    }
    case 'list': {
      // A search by class alone, or else the perspective roots, which never gain members.
      const params = queryKey[2]
      const byClass =
        params && Array.isArray(params.class) && Object.keys(params).length === 1
          ? params.class
          : null
      return byClass ? { belongs: (object) => byClass.includes(object.class) } : {}
    }
    case 'detail':
      return { document: 2 }
    case 'delegated':
      return { document: 3, delegated: true }
    default:
      return null
  }
}

const isAncestors = (queryKey) => queryKey[0] === 'objects' && queryKey[1] === 'ancestors'

/**
 * One cache pass for one frame: summaries patched into every cached copy, lists and trees whose
 * structure changed refetched, outdated documents of changed objects refetched, and removed
 * objects dropped from lists and their documents refetched (to a 404, or a partial document
 * through a map or dashboard).
 *
 * @param {import('@tanstack/vue-query').QueryClient} queryClient
 * @param {Array<object>} objects - change summaries with `parentIds`
 * @param {number[]} [removed]
 */
export function applyObjectChanges(queryClient, objects, removed = []) {
  const changes = new Map(objects.map((object) => [Number(object.id), object]))
  const removedIds = new Set(removed.map(Number))
  if (changes.size === 0 && removedIds.size === 0) return

  const reload = []
  const outdated = []
  let relationsChanged = false

  for (const query of queryClient.getQueryCache().getAll()) {
    const data = query.state.data
    const role = cacheRole(query.queryKey)
    if (!role || data == null) continue

    if (role.document !== undefined) {
      const id = Number(query.queryKey[role.document])
      if (removedIds.has(id)) {
        reload.push(query)
        continue
      }
      const object = changes.get(id)
      if (object && !role.delegated) {
        if (documentOutdated(data, object)) outdated.push(query)
        if (parentAdded(data, object)) relationsChanged = true
      }
    } else if (
      (role.tree !== undefined && treeNeedsReload(data, role.tree, objects)) ||
      (role.belongs && listNeedsReload(data, objects, role.belongs))
    ) {
      reload.push(query)
      relationsChanged = true
    }

    const patched = patchObjects(data, changes, removedIds)
    // The rest of the entry is as old as before, so it keeps its age and refetches on schedule.
    if (patched !== data) {
      queryClient.setQueryData(query.queryKey, patched, { updatedAt: query.state.dataUpdatedAt })
    }
  }

  for (const query of reload) {
    queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true })
  }
  const refetchType = outdated.length <= MAX_DOCUMENT_REFETCHES ? 'active' : 'none'
  for (const query of outdated) {
    queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true, refetchType })
  }
  if (relationsChanged) {
    queryClient.invalidateQueries({ predicate: (query) => isAncestors(query.queryKey) })
  }
}

/**
 * Every cache {@link applyObjectChanges} keeps, refetched: for when changes were lost.
 *
 * @param {import('@tanstack/vue-query').QueryClient} queryClient
 */
export function reloadObjectCaches(queryClient) {
  return queryClient.invalidateQueries({
    predicate: (query) => cacheRole(query.queryKey) !== null || isAncestors(query.queryKey),
  })
}

/**
 * Writes an asset link into every cached copy. `assetId` names the asset linked to the object
 * itself, so the asset leaves the object that had it, and `objectId` takes it (none for an
 * unlink or a link to a component).
 *
 * @param {import('@tanstack/vue-query').QueryClient} queryClient
 * @param {number} assetId
 * @param {number|null} objectId
 */
export function patchAssetLink(queryClient, assetId, objectId) {
  const queries = queryClient
    .getQueryCache()
    .getAll()
    .filter((query) => query.state.data != null && cacheRole(query.queryKey) !== null)
  const holders = new Set()
  for (const query of queries) {
    findObjectIds(query.state.data, (object) => object.assetId === assetId, holders)
  }
  const changes = new Map([...holders].map((id) => [id, { id, assetId: 0 }]))
  if (objectId) changes.set(Number(objectId), { id: Number(objectId), assetId })
  if (changes.size === 0) return

  const none = new Set()
  for (const query of queries) {
    const patched = patchObjects(query.state.data, changes, none)
    if (patched !== query.state.data) {
      queryClient.setQueryData(query.queryKey, patched, { updatedAt: query.state.dataUpdatedAt })
    }
  }
}
