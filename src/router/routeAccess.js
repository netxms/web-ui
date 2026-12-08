/**
 * Rights of which any one opens the route: `meta.requiredRight` is a `usePermissions().can` key,
 * a list of them, or a function of the route returning either.
 *
 * @param {import('vue-router').RouteLocation} route
 * @returns {string[]|null} null when the route needs no right
 */
export function requiredRightsOf(route) {
  const meta = route?.meta ?? {}
  const required =
    typeof meta.requiredRight === 'function' ? meta.requiredRight(route) : meta.requiredRight
  if (!required) return null
  return Array.isArray(required) ? required : [required]
}

/**
 * @param {import('vue-router').RouteLocation} route
 * @param {Record<string, boolean>} can
 */
export function canOpenRoute(route, can) {
  const keys = requiredRightsOf(route)
  return !keys || keys.some((key) => can?.[key])
}
