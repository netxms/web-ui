/** A wireless domain's `zoneUIN` when it takes the zone of its controller. */
export const ZONE_INHERITED = -1

const INHERIT_LABEL = 'Inherit from wireless controller'

/**
 * "DMZ (100)", or the bare UIN for a zone missing from the list (deleted, or not readable).
 *
 * @param {number} uin
 * @param {Map<number, string>} zoneNames - from `useZoneNames()`
 * @returns {string}
 */
export function zoneLabel(uin, zoneNames) {
  const name = zoneNames?.get(uin)
  return name ? `${name} (${uin})` : String(uin)
}

/**
 * An object's zone on Overview: the zone's UIN and object (null when the list lacks it: deleted, or
 * not readable) with text to follow it, or only `text` where no zone applies. Null when the
 * document carries none (a class without a zone, or a server too old to send it).
 *
 * @param {object} object - adapted object
 * @param {Map<number, object>} zonesByUin - zone objects
 * @returns {{ uin?: number, zone?: object|null, after?: string, text?: string } | null}
 */
export function objectZone(object, zonesByUin) {
  const uin = object?.zoneUIN
  if (uin == null) return null
  const zone = (value) => ({ uin: value, zone: zonesByUin?.get(value) ?? null })
  if (object.class === 'WirelessDomain' && uin === ZONE_INHERITED) {
    const effective = object.effectiveZoneUIN
    // Null from servers before netxms 8ed882363f, which do not say which zone that is.
    if (effective == null) return { text: 'Inherited from wireless controller' }
    if (effective === ZONE_INHERITED) {
      return { text: 'None: no wireless controller, or controllers in different zones' }
    }
    return { ...zone(effective), after: ', inherited from wireless controller' }
  }
  return zone(uin)
}

/**
 * Choices of a wireless domain's zone: inherit first, then the zones by UIN. A stored UIN that
 * the list lacks is kept as a choice, so the selector still shows it.
 *
 * @param {number|null} current - the domain's stored `zoneUIN`
 * @param {Map<number, string>} zoneNames
 * @returns {Array<{ value: number, label: string }>}
 */
export function wirelessDomainZoneOptions(current, zoneNames) {
  const uins = [...(zoneNames?.keys() ?? [])].filter((uin) => Number.isFinite(uin))
  if (Number.isFinite(current) && current !== ZONE_INHERITED && !uins.includes(current)) {
    uins.push(current)
  }
  uins.sort((a, b) => a - b)
  return [
    { value: ZONE_INHERITED, label: INHERIT_LABEL },
    ...uins.map((uin) => ({ value: uin, label: zoneLabel(uin, zoneNames) })),
  ]
}

/**
 * Zones a node or cluster can move to: all but its own, by UIN.
 *
 * @param {number|null} current - the object's `zoneUIN`
 * @param {Map<number, string>} zoneNames
 * @returns {Array<{ value: number, label: string }>}
 */
export function zoneMoveOptions(current, zoneNames) {
  return [...(zoneNames?.keys() ?? [])]
    .filter((uin) => Number.isFinite(uin) && uin !== current)
    .sort((a, b) => a - b)
    .map((uin) => ({ value: uin, label: zoneLabel(uin, zoneNames) }))
}

/**
 * The wireless domain's zone for the object PATCH, only when it changed.
 *
 * @returns {object} `{ zoneUIN }` or empty
 */
export function wirelessDomainZonePatch(draft, orig) {
  if (draft.class !== 'WirelessDomain' || draft.zoneUIN == null) return {}
  return draft.zoneUIN !== orig?.zoneUIN ? { zoneUIN: draft.zoneUIN } : {}
}
