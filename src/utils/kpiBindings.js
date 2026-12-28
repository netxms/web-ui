/** Metrics and objects a KPI slot reads, as links. */
import { canOpen, objectText } from './kpiDisplay'
import { dciTarget, objectTarget } from './routeTargets'

/**
 * Both ends of a binding from the gap map; `target` is null for what the user cannot open.
 *
 * @param {object} binding
 */
export function bindingEnds(binding) {
  const { dciId, dciName, ownerId, ownerName, bindingObjectId, bindingObjectName } = binding
  const end = (id, name) => ({
    text: objectText(id, name),
    target: canOpen(id, name) ? objectTarget({ id }) : null,
  })
  return {
    dci: {
      text: dciName ?? `[${dciId}]`,
      target: canOpen(ownerId, ownerName) ? dciTarget({ id: ownerId }, dciId) : null,
    },
    owner: end(ownerId, ownerName),
    boundTo: end(bindingObjectId, bindingObjectName),
  }
}
