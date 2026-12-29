const OPER_STATE_LABELS = { 0: 'Unknown', 1: 'Up', 2: 'Down', 3: 'Testing', 4: 'Dormant', 5: 'N/P' }

/** @param {number} state - an interface's operState */
export function operStateLabel(state) {
  return OPER_STATE_LABELS[state] ?? '?'
}

/** The number on a port's box: its place on the front panel, else its bridge port. */
export function portNumber(port) {
  return port.physicalLocation?.port ?? (port.bridgePortNumber || null)
}

/** Lane of a split (breakout) port, 0 included; null when the port is not split. */
export function portLane(port) {
  return port.physicalLocation?.lane ?? null
}

/** "49", or "49:1" for a lane of a split port. */
export function portLabel(port) {
  const lane = portLane(port)
  const number = portNumber(port) ?? '-'
  return lane === null ? `${number}` : `${number}:${lane}`
}

/** Chassis → module → PIC → port → lane; a port that is not split goes before the lanes. */
export function compareByLocation(a, b) {
  const la = a.physicalLocation
  const lb = b.physicalLocation
  return (
    (la?.chassis ?? 0) - (lb?.chassis ?? 0) ||
    (la?.module ?? 0) - (lb?.module ?? 0) ||
    (la?.pic ?? 0) - (lb?.pic ?? 0) ||
    (la?.port ?? 0) - (lb?.port ?? 0) ||
    (la?.lane ?? -1) - (lb?.lane ?? -1)
  )
}

// NDD_PN_* in nddrv.h. 0 (UNKNOWN), 1 (CUSTOM) and 4 (UD_LR) are the default.
const PN_LR_UD = 2 // row-major, top-to-bottom:    1 2 3 4 / 5 6 7 8
const PN_LR_DU = 3 // row-major, bottom-to-top:    5 6 7 8 / 1 2 3 4
const PN_DU_LR = 5 // column-major, bottom-to-top: 2 4 6 8 / 1 3 5 7

/**
 * Front-panel places of one PIC. Only the lanes of a split port share a place: some drivers report
 * one location for several interfaces (Te0/0/0 and Gi0/0/0), and those are different ports.
 */
function groupIntoPlaces(sortedPorts) {
  const places = []
  for (const port of sortedPorts) {
    const first = places.at(-1)?.[0]
    if (first && portLane(first) !== null && portNumber(first) === portNumber(port)) {
      places.at(-1).push(port)
    } else {
      places.push([port])
    }
  }
  return places
}

function layoutPlaces(places, rows, scheme) {
  // By number, so that a missing port leaves a gap; in sequence when numbers cannot tell the
  // places apart.
  const numbers = places.map(([port]) => port.physicalLocation?.port ?? null)
  const byNumber = !numbers.includes(null) && new Set(numbers).size === numbers.length
  const firstNumber = Math.min(1, ...numbers)
  const indexes = places.map((_, i) => (byNumber ? numbers[i] - firstNumber : i))

  const columns = Math.ceil((Math.max(...indexes) + 1) / rows)
  const grid = Array.from({ length: rows }, () => Array(columns).fill(null))
  places.forEach((place, i) => {
    const rowMajor = scheme === PN_LR_UD || scheme === PN_LR_DU
    const row = rowMajor ? Math.floor(indexes[i] / columns) : indexes[i] % rows
    const column = rowMajor ? indexes[i] % columns : Math.floor(indexes[i] / rows)
    const bottomUp = scheme === PN_LR_DU || scheme === PN_DU_LR
    grid[bottomUp ? rows - 1 - row : row][column] = place
  })
  return grid
}

/**
 * One chassis/module as on the front panel, its PICs side by side.
 *
 * @param {object[]} ports
 * @param {number} rows
 * @param {number} scheme - NDD_PN_*
 * @returns {Array<Array<object[]|null>>} rows of places: the port, or all lanes of a split port;
 *   null for an empty place
 */
export function buildPortGrid(ports, rows, scheme) {
  const byPic = new Map()
  for (const port of [...ports].sort(compareByLocation)) {
    const pic = port.physicalLocation?.pic ?? 0
    if (!byPic.has(pic)) byPic.set(pic, [])
    byPic.get(pic).push(port)
  }
  const grids = [...byPic.values()].map((picPorts) =>
    layoutPlaces(groupIntoPlaces(picPorts), rows, scheme),
  )
  if (!grids.length) return []
  return Array.from({ length: rows }, (_, row) => grids.flatMap((grid) => grid[row]))
}

/** `chassis/module/pic/port`, with `:lane` on a split port. */
export function formatLocation({ chassis, module, pic, port, lane }) {
  const text = `${chassis ?? 0}/${module ?? 0}/${pic ?? 0}/${port ?? 0}`
  return lane == null ? text : `${text}:${lane}`
}

function isNextLocation(previous, next) {
  if (['chassis', 'module', 'pic'].some((key) => previous[key] !== next[key])) return false
  if (previous.lane == null && next.lane == null) return next.port === previous.port + 1
  return previous.lane != null && next.port === previous.port && next.lane === previous.lane + 1
}

/**
 * "0/1/0/1 - 0/1/0/8, 0/1/0/49:1 - 0/1/0/49:4". As legacy, a port with no known location is left
 * out.
 *
 * @param {Array<{ physicalLocation?: object }>} ports
 */
export function formatPortRanges(ports) {
  const runs = []
  for (const port of ports.filter((p) => p.physicalLocation).sort(compareByLocation)) {
    const run = runs.at(-1)
    if (run && compareByLocation(run.last, port) === 0) continue
    if (run && isNextLocation(run.last.physicalLocation, port.physicalLocation)) run.last = port
    else runs.push({ first: port, last: port })
  }
  return runs
    .map(({ first, last }) =>
      (first === last ? [first] : [first, last])
        .map((port) => formatLocation(port.physicalLocation))
        .join(' - '),
    )
    .join(', ')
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
