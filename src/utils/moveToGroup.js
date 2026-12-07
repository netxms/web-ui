import { canBindChild } from '@/utils/objectCreationRules'

/**
 * @typedef {(payload: {childId: number, oldParentId: number, newParentId: number}) => Promise} MoveFn
 *   the server's one-call move (`POST /v1/objects/{id}/move`)
 */

/**
 * Into the new group, out of every previous parent. An object whose parent list is unknown is
 * reported as failed: binding it would turn the move into a copy.
 *
 * @param {object} options
 * @param {Array<{id: number, name: string}>} options.objects - objects to move
 * @param {{id: number, name: string}} options.group - destination group
 * @param {(id: number) => Promise<{parents?: number[]}>} options.fetchParents - object detail
 * @param {(payload: {parentId: number, childId: number}) => Promise} options.bind
 * @param {(payload: {parentId: number, childId: number}) => Promise} options.unbind
 * @param {MoveFn} [options.move]
 * @returns {Promise<{succeeded: Array, failed: Array}>}
 */
export async function moveObjectsToGroup({ objects, group, fetchParents, bind, unbind, move }) {
  const results = await Promise.allSettled(
    objects.map(async (object) => {
      const detail = await fetchParents(object.id)
      if (!Array.isArray(detail?.parents)) {
        throw new Error('Current group membership is unknown')
      }
      await bindInPlaceOf({
        parentId: group.id,
        childId: object.id,
        replacedIds: detail.parents.filter((id) => id !== group.id),
        bind,
        unbind,
        // Already in the group: only the other parents go, which a move cannot express.
        move: detail.parents.includes(group.id) ? undefined : move,
      })
    }),
  )
  return splitResults(objects, results)
}

/**
 * The one-call move, out of the first replaced parent; false when the server has no such route
 * (404 or 405 from a server before it), so the caller binds and unbinds instead.
 */
async function moveInOneCall({ move, parentId, childId, replacedIds }) {
  if (!move || replacedIds.length === 0) return false
  try {
    await move({ childId, oldParentId: replacedIds[0], newParentId: parentId })
  } catch (error) {
    if (error?.status === 404 || error?.status === 405) return false
    throw error
  }
  return true
}

/**
 * Bind `childId` under `parentId` and unbind it from `replacedIds`. Where the server can move
 * in one call, it does so out of the first replaced parent and changes nothing when it refuses.
 * Otherwise binding goes first, so a refused bind changes nothing. The server takes one parent of some kinds only (a rack's room and
 * cooling zone, a power domain's facility line) and answers 409 to a second: then the old parents
 * go first, and come back when the bind still fails. Without an access list of its own an object
 * has the rights of its parents, so one left with none is out of everyone's reach, the next bind
 * included: a parent of the target holds it meanwhile, and without one the move is not tried.
 *
 * @param {object} options
 * @param {number} options.parentId
 * @param {number} options.childId
 * @param {number[]} options.replacedIds
 * @param {(payload: {parentId: number, childId: number}) => Promise} options.bind
 * @param {(payload: {parentId: number, childId: number}) => Promise} options.unbind
 * @param {MoveFn} [options.move]
 * @param {(id: number) => Promise<{class: string, parents?: number[]}>} [options.fetchObject]
 */
export async function bindInPlaceOf({
  parentId,
  childId,
  replacedIds,
  bind,
  unbind,
  move,
  fetchObject,
}) {
  const link = (id) => bind({ parentId: id, childId })
  const unlink = (id) => unbind({ parentId: id, childId })
  if (await moveInOneCall({ move, parentId, childId, replacedIds })) {
    for (const id of replacedIds.slice(1)) await unlink(id)
    return
  }
  try {
    await link(parentId)
  } catch (error) {
    if (error?.status !== 409 || !replacedIds.length || !fetchObject) throw error
    const holder = await interimParent({ parentId, childId, replacedIds, fetchObject })
    if (holder === undefined) throw error
    if (holder !== null) await link(holder)
    try {
      for (const id of replacedIds) await unlink(id)
      await link(parentId)
    } catch (again) {
      const restored = await Promise.all(
        replacedIds.map((id) =>
          link(id).then(
            () => true,
            () => false,
          ),
        ),
      )
      if (holder !== null && restored.every(Boolean)) await unlink(holder).catch(() => {})
      throw again
    }
    if (holder !== null) await unlink(holder)
    return
  }
  for (const id of replacedIds) await unlink(id)
}

/**
 * Where the child stays bound while its replaced parents go: null when a parent of its own stays
 * anyway, undefined when no parent of the target can hold it.
 */
async function interimParent({ parentId, childId, replacedIds, fetchObject }) {
  const [child, target] = await Promise.all([fetchObject(childId), fetchObject(parentId)])
  if ((child.parents ?? []).some((id) => !replacedIds.includes(id))) return null
  for (const id of target.parents ?? []) {
    if (canBindChild(child.class, (await fetchObject(id)).class)) return id
  }
  return undefined
}

/**
 * An Infrastructure move, as the legacy object browser does it: into the target, out of the one
 * parent the object moves from. Its other parents (a power domain, a second container) stay.
 *
 * @param {object} options
 * @param {Array<{object: {id: number, name: string}, sourceId: number}>} options.moves
 * @param {{id: number, name: string}} options.target - destination container
 * @param {(payload: {parentId: number, childId: number}) => Promise} options.bind
 * @param {(payload: {parentId: number, childId: number}) => Promise} options.unbind
 * @param {MoveFn} [options.move]
 * @param {(id: number) => Promise<{class: string, parents?: number[]}>} options.fetchObject
 * @returns {Promise<{succeeded: Array, failed: Array}>}
 */
export async function moveObjectsToContainer({ moves, target, bind, unbind, move, fetchObject }) {
  const results = await Promise.allSettled(
    moves.map(async ({ object, sourceId }) => {
      if (sourceId === target.id) return
      await bindInPlaceOf({
        parentId: target.id,
        childId: object.id,
        replacedIds: [sourceId],
        bind,
        unbind,
        move,
        fetchObject,
      })
    }),
  )
  return splitResults(
    moves.map((move) => move.object),
    results,
  )
}

function splitResults(objects, results) {
  const succeeded = []
  const failed = []

  results.forEach((result, index) => {
    const object = objects[index]
    if (result.status === 'fulfilled') {
      succeeded.push({ id: object.id, name: object.name })
    } else {
      failed.push({
        id: object.id,
        name: object.name,
        status: result.reason?.status,
        message: result.reason?.message,
      })
    }
  })

  return { succeeded, failed }
}
