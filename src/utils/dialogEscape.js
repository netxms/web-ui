import Dialog from 'primevue/dialog'

/**
 * PrimeVue 4 listens for Escape on the document once per open Dialog, so one Escape in a dialog
 * opened from another closes both. Patched so only the dialog on top (highest mask z-index)
 * answers it; ConfirmDialog renders the same Dialog component. Call before the app mounts.
 */
export function closeOnlyTopDialogOnEscape() {
  const onKeyDown = Dialog.methods.onKeyDown
  if (onKeyDown.topDialogOnly) return
  function topDialogOnly(event) {
    if (event.code === 'Escape' && !isTopmost(this.mask)) return
    onKeyDown.call(this, event)
  }
  topDialogOnly.topDialogOnly = true
  Dialog.methods.onKeyDown = topDialogOnly
}

function isTopmost(mask) {
  if (!mask) return true
  const zIndex = (element) => Number(element.style.zIndex) || 0
  return [...document.querySelectorAll('.p-dialog-mask')].every(
    (other) => other === mask || zIndex(other) <= zIndex(mask),
  )
}
