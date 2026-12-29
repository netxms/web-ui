// Chromium lists these zones by names that current tz databases keep only as optional links, so
// a server may be unable to resolve them.
const RENAMED_ZONES = {
  'Africa/Asmera': 'Africa/Asmara',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Catamarca': 'America/Argentina/Catamarca',
  'America/Coral_Harbour': 'America/Atikokan',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Godthab': 'America/Nuuk',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Louisville': 'America/Kentucky/Louisville',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Europe/Kiev': 'Europe/Kyiv',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
}

const FORMER_NAMES = Object.fromEntries(
  Object.entries(RENAMED_ZONES).map(([former, name]) => [name, former]),
)

let zoneNames = null

/** IANA zone names the browser knows, sorted, with UTC (which browsers leave out). */
export function timeZoneNames() {
  zoneNames ??= [
    ...new Set(['UTC', ...Intl.supportedValuesOf('timeZone').map((z) => RENAMED_ZONES[z] ?? z)]),
  ].sort()
  return zoneNames
}

/**
 * Zones whose current or former name contains the text; a space matches the underscore.
 *
 * @param {string} query
 * @returns {string[]} always a new array
 */
export function filterTimeZones(query) {
  const text = query.trim().toLowerCase().replace(/\s+/g, '_')
  return timeZoneNames().filter((name) =>
    [name, FORMER_NAMES[name]].some((n) => n?.toLowerCase().includes(text)),
  )
}

/**
 * The object's own time zone for the object PATCH, only when it changed: the server resolves the
 * name again on every write and may not know one set from another client. Null inherits.
 *
 * @returns {object} `{ timeZone }` or empty
 */
export function timeZonePatch(draft, orig) {
  const zone = (draft.ownTimeZone ?? '').trim()
  return zone !== (orig?.ownTimeZone ?? '') ? { timeZone: zone || null } : {}
}
