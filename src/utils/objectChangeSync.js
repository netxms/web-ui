/**
 * Summary fields that a change frame carries and cached copies show. `timestamp` stays out: it
 * moves with every status poll, and an entry rewritten for it re-renders its view each time.
 */
export const SUMMARY_FIELDS = [
  'name',
  'alias',
  'status',
  'category',
  'ipAddress',
  'isInMaintenanceMode',
  'isMaintenanceApplicable',
  'isMaintenanceScheduled',
  'isDecommissioned',
  'assetId',
  'effectiveRights',
]

/**
 * `maxDepth` of `GET /v1/objects/{id}/sub-tree` when none is passed, as the console never does.
 * Entries at the last level come without their children.
 */
export const SUB_TREE_DEPTH = 10

/** `ipAddress` and `effectiveRights` are small objects the server always writes in one order. */
function sameValue(a, b) {
  if (a === b) return true
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b)
  }
  return false
}

const isObjectEntry = (item) => item !== null && typeof item === 'object'

/**
 * `data` with each object named in `changes` given the summary's value for every summary field it
 * already has (raw and adapted copies use the same names; a full document lacks some), and every
 * object in `removed` dropped from its list together with what is nested under it, through arrays
 * and `children`. Unchanged parts keep their identity; nothing changed returns `data` itself.
 * A full document's `children` and `parents` are id lists and stay as they are.
 *
 * @template T
 * @param {T} data - one document, a list, or a tree nested through `children`
 * @param {Map<number, object>} changes - summaries by id
 * @param {Set<number>} removed
 * @returns {T}
 */
export function patchObjects(data, changes, removed) {
  if (Array.isArray(data)) {
    let changed = false
    const next = []
    for (const item of data) {
      if (isObjectEntry(item) && removed.has(Number(item.id))) {
        changed = true
        continue
      }
      const patched = patchObjects(item, changes, removed)
      if (patched !== item) changed = true
      next.push(patched)
    }
    return changed ? next : data
  }
  if (!isObjectEntry(data)) return data

  let next = null
  const summary = changes.get(Number(data.id))
  if (summary) {
    for (const field of SUMMARY_FIELDS) {
      if (field in data && field in summary && !sameValue(data[field], summary[field])) {
        next ??= { ...data }
        next[field] = summary[field]
      }
    }
  }
  if (Array.isArray(data.children)) {
    const children = patchObjects(data.children, changes, removed)
    if (children !== data.children) {
      next ??= { ...data }
      next.children = children
    }
  }
  return next ?? data
}

/**
 * Ids of the objects `test` holds for in cached object data: one document, a list, or a tree
 * nested through `children`.
 *
 * @param {unknown} data
 * @param {(object: object) => boolean} test
 * @param {Set<number>} [into]
 * @returns {Set<number>} `into`
 */
export function findObjectIds(data, test, into = new Set()) {
  if (Array.isArray(data)) {
    for (const item of data) findObjectIds(item, test, into)
  } else if (isObjectEntry(data)) {
    if (data.id != null && test(data)) into.add(Number(data.id))
    if (Array.isArray(data.children)) findObjectIds(data.children, test, into)
  }
  return into
}

/**
 * Whether a cached `GET /v1/objects/{rootId}/sub-tree` answer no longer shows where `objects`
 * sit: one is missing under a parent the tree lists the children of (created, moved there, or
 * newly readable), or is listed under an object that is no longer its parent. The answer lists
 * the root's children, not the root, and an object with several parents under each of them.
 *
 * @param {Array<object>} nodes
 * @param {number} rootId
 * @param {Array<{ id: number, parentIds?: number[] }>} objects
 * @returns {boolean}
 */
export function treeNeedsReload(nodes, rootId, objects) {
  const root = Number(rootId)
  /** id -> the ids it is listed under */
  const placements = new Map()
  /** id -> the shallowest level it is listed at, 0 for the root's children */
  const levels = new Map()
  const visit = (list, parentId, level) => {
    for (const node of list) {
      if (!isObjectEntry(node)) continue
      const id = Number(node.id)
      if (!placements.has(id)) placements.set(id, new Set())
      placements.get(id).add(parentId)
      if (!levels.has(id) || levels.get(id) > level) levels.set(id, level)
      if (Array.isArray(node.children)) visit(node.children, id, level + 1)
    }
  }
  if (Array.isArray(nodes)) visit(nodes, root, 0)

  const listsChildren = (id) => id === root || levels.get(id) < SUB_TREE_DEPTH - 1
  return objects.some((object) => {
    const expected = (object.parentIds ?? []).map(Number).filter(listsChildren)
    const actual = placements.get(Number(object.id)) ?? new Set()
    return expected.length !== actual.size || expected.some((id) => !actual.has(id))
  })
}

/**
 * Whether a cached flat list (an object's children, the objects of some classes) no longer holds
 * exactly the objects among `objects` that `belongs` says it should.
 *
 * @param {Array<object>} list
 * @param {Array<object>} objects
 * @param {(object: object) => boolean} belongs
 * @returns {boolean}
 */
export function listNeedsReload(list, objects, belongs) {
  if (!Array.isArray(list)) return false
  const ids = new Set(list.filter(isObjectEntry).map((item) => Number(item.id)))
  return objects.some((object) => ids.has(Number(object.id)) !== belongs(object))
}

/**
 * Whether a cached full document predates the change. Summary fields can be patched in; the rest
 * (poll state, comments, relations) only comes with a new read.
 *
 * @param {object} doc
 * @param {{ timestamp?: string }} object
 * @returns {boolean}
 */
export function documentOutdated(doc, object) {
  return !doc?.timestamp || doc.timestamp !== object.timestamp
}

/**
 * Whether the object gained a parent its cached document does not list. The document lists
 * parents the user cannot read as well, so a lost parent cannot be told from an unreadable one.
 *
 * @param {object} doc
 * @param {{ parentIds?: number[] }} object
 * @returns {boolean}
 */
export function parentAdded(doc, object) {
  if (!Array.isArray(doc?.parents)) return false
  const parents = new Set(doc.parents.map(Number))
  return (object.parentIds ?? []).some((id) => !parents.has(Number(id)))
}
