/**
 * DCF_DISABLE_STATUS_POLL and DCF_DISABLE_CONF_POLL as the object document names them under
 * `polling.flags`. A Node takes them with its polling group; every other pollable class in the
 * object PATCH, and only the ones of the poll types it accepts.
 */
export const POLL_SWITCHES = [
  { name: 'disableStatusPoll', label: 'Disable status polling' },
  { name: 'disableConfigurationPoll', label: 'Disable configuration polling' },
]

/**
 * The poll switches the object has, from its adapted `polling.flags`.
 *
 * @param {object | null | undefined} object
 * @returns {Array<{ name: string, label: string }>}
 */
export function pollSwitchesOf(object) {
  const flags = object?.polling?.flags ?? {}
  return POLL_SWITCHES.filter((s) => s.name in flags)
}

/**
 * The changed poll switches, as the object PATCH takes them.
 *
 * @param {object} draft - edited copy of the adapted object
 * @param {object} orig - the adapted object as loaded
 * @returns {{ polling?: { flags: object } }}
 */
export function pollSwitchesPatch(draft, orig) {
  const flags = {}
  for (const { name } of pollSwitchesOf(orig)) {
    const value = draft.polling?.flags?.[name] === true
    if (value !== (orig.polling.flags[name] === true)) flags[name] = value
  }
  return Object.keys(flags).length ? { polling: { flags } } : {}
}
