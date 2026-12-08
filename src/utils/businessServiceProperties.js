/**
 * The business service and prototype fields of the object PATCH that changed: check status
 * thresholds, a prototype's instance discovery. Nothing for a server before netxms df9076064b,
 * which sends none of them (null thresholds) and would ignore them.
 *
 * @param {object} draft - edited copy of the adapted object
 * @param {object} orig - the adapted object as loaded
 * @returns {object}
 */
export function businessServicePatch(draft, orig) {
  const patch = {}
  const isService = draft.class === 'BusinessService'
  const isPrototype = draft.class === 'BusinessServiceProto'
  if ((!isService && !isPrototype) || orig?.objectStatusThreshold == null) return patch

  for (const key of ['objectStatusThreshold', 'dciStatusThreshold']) {
    if (draft[key] !== orig[key]) patch[key] = draft[key]
  }

  if (isPrototype) {
    const next = draft.instanceDiscovery ?? {}
    const prev = orig.instanceDiscovery ?? {}
    if (next.method !== prev.method) patch.instanceDiscoveryMethod = next.method
    if ((next.source ?? 0) !== (prev.source ?? 0)) patch.instanceSource = next.source ?? 0
    if (next.data !== prev.data) patch.instanceDiscoveryData = next.data || null
    if (next.filter !== prev.filter) patch.instanceDiscoveryFilter = next.filter || null
  }
  return patch
}
