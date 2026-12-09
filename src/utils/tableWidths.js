/**
 * Column widths in px for a table that fills `available` px: each column takes a share in
 * proportion to its weight, but never less than its floor; the others share what the floored ones
 * leave. Whole pixels adding up to `available` while the floors fit; past that every column sits at
 * its floor and the sum is wider (the table scrolls).
 *
 * @param {number[]} weights
 * @param {number[]} floors
 * @param {number} available
 * @returns {number[]}
 */
export function fitWidths(weights, floors, available) {
  const widths = [...floors]
  let open = weights.map((_, i) => i)
  let space = Math.floor(available)

  while (open.length) {
    const weightSum = open.reduce((sum, i) => sum + weights[i], 0)
    const shareOf = (i) => (weightSum > 0 ? (space * weights[i]) / weightSum : space / open.length)
    const floored = open.filter((i) => shareOf(i) < floors[i])
    if (floored.length === 0) {
      distribute(widths, open, shareOf, space)
      break
    }
    for (const i of floored) space -= floors[i]
    open = open.filter((i) => !floored.includes(i))
  }
  return widths
}

/** Whole pixels for the open columns, the rounding remainder to the largest fractions. */
function distribute(widths, open, shareOf, space) {
  const shares = open.map((i) => ({ i, share: shareOf(i) }))
  for (const { i, share } of shares) widths[i] = Math.floor(share)
  let left = space - shares.reduce((sum, { i }) => sum + widths[i], 0)
  shares.sort((a, b) => (b.share % 1) - (a.share % 1))
  for (const { i } of shares) {
    if (left <= 0) break
    widths[i] += 1
    left -= 1
  }
}

/**
 * How many leading data columns stay pinned while the table scrolls sideways: through the first
 * one at least `textWidth` wide, so a narrow icon column does not get pinned alone.
 *
 * @param {Array<{ width?: number }>} columns
 * @param {number} textWidth - px
 */
export function pinnedColumnCount(columns, textWidth) {
  const index = columns.findIndex((col) => (col.width ?? 150) >= textWidth)
  return index === -1 ? Math.min(columns.length, 1) : index + 1
}
