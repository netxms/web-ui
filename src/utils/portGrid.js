const OPER_STATE_LABELS = { 0: 'Unknown', 1: 'Up', 2: 'Down', 3: 'Testing', 4: 'Dormant', 5: 'N/P' }

/** @param {number} state - an interface's operState */
export function operStateLabel(state) {
  return OPER_STATE_LABELS[state] ?? '?'
}

/** The number on a port's box: its place on the front panel, else its bridge port. */
export function portNumber(port) {
  return port.physicalLocation?.port || port.bridgePortNumber || null
}

// Fractional layout sizes otherwise count a flush box as half a pixel past the edge.
const EDGE_TOLERANCE = 1

/**
 * Which boxes a scroller shows whole, in screen coordinates (so the same in RTL).
 *
 * @param {Array<{ id: number, left: number, right: number }>} boxes
 * @param {{ left: number, right: number }} viewport
 * @returns {{ inView: number[], cutLeft: boolean, cutRight: boolean }}
 */
export function portsInView(boxes, viewport) {
  const inView = []
  let cutLeft = false
  let cutRight = false
  for (const box of boxes) {
    const pastLeft = box.left < viewport.left - EDGE_TOLERANCE
    const pastRight = box.right > viewport.right + EDGE_TOLERANCE
    cutLeft ||= pastLeft
    cutRight ||= pastRight
    if (!pastLeft && !pastRight) inView.push(box.id)
  }
  return { inView, cutLeft, cutRight }
}

/** "1-9, 15-23" from port numbers in any order. */
function formatRanges(numbers) {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b)
  const parts = []
  let start = sorted[0]
  for (let i = 1; i <= sorted.length; i++) {
    if (sorted[i] === sorted[i - 1] + 1) continue
    parts.push(start === sorted[i - 1] ? `${start}` : `${start}-${sorted[i - 1]}`)
    start = sorted[i]
  }
  return parts.join(', ')
}

/**
 * The slot's count: "28 ports" when every box is in view, else which ones are ("Ports 1-18 of
 * 28"; row-major numbering gives "Ports 1-9, 15-23 of 28").
 *
 * @param {Array<number|null>|null} numbersInView - null when every port is in view
 * @param {number} total
 */
export function portCountLabel(numbersInView, total) {
  if (!numbersInView || numbersInView.length >= total) {
    return total === 1 ? '1 port' : `${total} ports`
  }
  if (!numbersInView.length || numbersInView.some((n) => n == null)) {
    return `${numbersInView.length} of ${total} ports in view`
  }
  const noun = new Set(numbersInView).size === 1 ? 'Port' : 'Ports'
  return `${noun} ${formatRanges(numbersInView)} of ${total}`
}
