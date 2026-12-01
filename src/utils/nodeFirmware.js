const ROLE_LABELS = {
  main: 'Firmware',
  patch: 'Firmware Patch',
  bootloader: 'Boot Loader',
  'management-controller': 'Management Controller Firmware',
}

/**
 * Overview Inventory lines for a node's `firmware` list, one per entry in the server's order.
 * Legacy shows the name before the version, or the version alone when the name is empty.
 *
 * @param {Array<{ role?: string, name?: string, version?: string }>|null|undefined} firmware
 * @returns {Array<{ key: string, label: string, value: string }>}
 */
export function firmwareInventoryFields(firmware) {
  if (!Array.isArray(firmware)) return []
  return firmware
    .map((entry, index) => ({
      key: `firmware-${index}`,
      label: ROLE_LABELS[entry?.role] ?? 'Other Firmware',
      value: [entry?.name, entry?.version].filter(Boolean).join(' '),
    }))
    .filter((field) => field.value)
}
