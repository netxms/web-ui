// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  buildPortGrid,
  formatPortRanges,
  operStateLabel,
  portCountLabel,
  portLabel,
  portNumber,
  portsInView,
} from '@/utils/portGrid'

/** Eight 50px boxes, 4px apart, from x = 10. */
const boxes = Array.from({ length: 8 }, (_, i) => ({
  id: 100 + i,
  left: 10 + i * 54,
  right: 60 + i * 54,
}))

describe('portsInView', () => {
  it('cuts nothing when every box fits', () => {
    expect(portsInView(boxes, { left: 0, right: 500 })).toEqual({
      inView: boxes.map((b) => b.id),
      cutLeft: false,
      cutRight: false,
    })
  })

  it('leaves a box partly past the right edge out of view', () => {
    // The fourth box ends at 222.
    const view = portsInView(boxes, { left: 0, right: 220 })
    expect(view.inView).toEqual([100, 101, 102])
    expect(view).toMatchObject({ cutLeft: false, cutRight: true })
  })

  it('reports both edges when scrolled into the middle', () => {
    const view = portsInView(boxes, { left: 100, right: 280 })
    expect(view.inView).toEqual([102, 103, 104])
    expect(view).toMatchObject({ cutLeft: true, cutRight: true })
  })

  it('takes a box flush with the edge, within a pixel, as whole', () => {
    expect(portsInView(boxes, { left: 10.6, right: 438.5 }).cutLeft).toBe(false)
    expect(portsInView(boxes, { left: 10.6, right: 438.5 }).cutRight).toBe(false)
  })
})

describe('portCountLabel', () => {
  it('counts the ports when all are in view', () => {
    expect(portCountLabel(null, 28)).toBe('28 ports')
    expect(portCountLabel(null, 1)).toBe('1 port')
    expect(portCountLabel([1, 2, 3], 3)).toBe('3 ports')
  })

  it('names the range in view, in any order', () => {
    expect(portCountLabel([1, 3, 5, 2, 4, 6], 28)).toBe('Ports 1-6 of 28')
  })

  it('lists the separate runs of row-major numbering', () => {
    expect(portCountLabel([1, 2, 3, 15, 16, 17], 28)).toBe('Ports 1-3, 15-17 of 28')
    expect(portCountLabel([5], 28)).toBe('Port 5 of 28')
  })

  it('falls back to a count when a port has no number', () => {
    expect(portCountLabel([1, null, 3], 28)).toBe('3 of 28 ports in view')
    expect(portCountLabel([], 28)).toBe('0 of 28 ports in view')
  })
})

describe('portNumber', () => {
  it('prefers the front-panel place, 0 included, then the bridge port', () => {
    expect(portNumber({ physicalLocation: { port: 7 }, bridgePortNumber: 12 })).toBe(7)
    expect(portNumber({ physicalLocation: { port: 0 }, bridgePortNumber: 12 })).toBe(0)
    expect(portNumber({ physicalLocation: null, bridgePortNumber: 12 })).toBe(12)
    expect(portNumber({ physicalLocation: null, bridgePortNumber: 0 })).toBeNull()
  })
})

const port = (name, number, { pic = 0, lane, module = 1 } = {}) => ({
  name,
  physicalLocation: { chassis: 1, module, pic, port: number, ...(lane != null && { lane }) },
})
const numbered = (...numbers) => numbers.map((n) => port(`p${n}`, n))

/** The grid as names: lanes of one place joined with "+", "." for an empty place. */
const names = (grid) =>
  grid.map((row) => row.map((place) => place?.map((p) => p.name).join('+') ?? '.').join(' '))

const UD_LR = 4

describe('portLabel', () => {
  it('adds the lane of a split port', () => {
    expect(portLabel(port('a', 49))).toBe('49')
    expect(portLabel(port('a', 49, { lane: 0 }))).toBe('49:0')
    expect(portLabel({ physicalLocation: null })).toBe('-')
  })
})

describe('buildPortGrid', () => {
  it('follows the numbering scheme; an unknown one is up-down, left-right', () => {
    const ports = numbered(3, 1, 2, 4, 6, 5)
    expect(names(buildPortGrid(ports, 2, 0))).toEqual(['p1 p3 p5', 'p2 p4 p6'])
    expect(names(buildPortGrid(ports, 2, 2))).toEqual(['p1 p2 p3', 'p4 p5 p6'])
    expect(names(buildPortGrid(ports, 2, 3))).toEqual(['p4 p5 p6', 'p1 p2 p3'])
    expect(names(buildPortGrid(ports, 2, UD_LR))).toEqual(['p1 p3 p5', 'p2 p4 p6'])
    expect(names(buildPortGrid(ports, 2, 5))).toEqual(['p2 p4 p6', 'p1 p3 p5'])
  })

  it('leaves a gap for a missing port', () => {
    expect(names(buildPortGrid(numbered(1, 2, 4, 5), 2, UD_LR))).toEqual(['p1 . p5', 'p2 p4 .'])
  })

  it('draws every interface when several have the same location', () => {
    const asr = [port('Te0/0/0', 0), port('Gi0/0/0', 0)]
    expect(names(buildPortGrid(asr, 2, UD_LR))).toEqual(['Te0/0/0', 'Gi0/0/0'])

    const c7206 = [port('Gi0/1', 1), port('Fa0/2', 2), port('Gi0/2', 2), port('Gi0/3', 3)]
    expect(names(buildPortGrid(c7206, 2, UD_LR))).toEqual(['Gi0/1 Gi0/2', 'Fa0/2 Gi0/3'])
  })

  it('keeps the lanes of a split port in one place, in order', () => {
    const lanes = [2, 0, 3, 1].map((lane) => port(`49:${lane}`, 49, { lane }))
    const grid = buildPortGrid([...lanes, port('p50', 50), port('p48', 48)], 2, UD_LR)
    expect(grid[0].at(-1).map((p) => p.name)).toEqual(['49:0', '49:1', '49:2', '49:3'])
    expect(names(grid)[1]).toMatch(/p48 p50$/)
  })

  it('does not take a port that is not split for a lane', () => {
    const ports = [port('49:0', 49, { lane: 0 }), port('49:1', 49, { lane: 1 }), port('Fo49', 49)]
    expect(names(buildPortGrid(ports, 1, UD_LR))).toEqual(['Fo49 49:0+49:1'])
  })

  it('draws port 0 where the device numbers from 0', () => {
    expect(names(buildPortGrid(numbered(0, 1, 2, 3), 2, UD_LR))).toEqual(['p0 p2', 'p1 p3'])
  })

  it('puts the PICs of a module side by side', () => {
    const uplinks = [port('u0', 0, { pic: 1 }), port('u1', 1, { pic: 1 })]
    expect(names(buildPortGrid([...uplinks, ...numbered(0, 1, 2)], 2, UD_LR))).toEqual([
      'p0 p2 u0',
      'p1 . u1',
    ])
  })

  it('draws ports with no known location in sequence', () => {
    const ports = ['a', 'b', 'c'].map((name) => ({ name, physicalLocation: null }))
    expect(names(buildPortGrid(ports, 2, UD_LR))).toEqual(['a c', 'b .'])
    expect(buildPortGrid([], 2, UD_LR)).toEqual([])
  })
})

describe('formatPortRanges', () => {
  it('joins consecutive ports and consecutive lanes of a split port', () => {
    const lanes = [1, 2, 3, 4].map((lane) => port('', 49, { lane }))
    expect(formatPortRanges([port('', 9), ...lanes, ...numbered(2, 1, 3)])).toBe(
      '1/1/0/1 - 1/1/0/3, 1/1/0/9, 1/1/0/49:1 - 1/1/0/49:4',
    )
  })

  it('names a shared location once and leaves out an unknown one', () => {
    const ports = [...numbered(1, 2, 2, 3), { physicalLocation: null }, {}]
    expect(formatPortRanges(ports)).toBe('1/1/0/1 - 1/1/0/3')
  })

  it('does not join ports of different modules', () => {
    expect(formatPortRanges([port('', 1), port('', 2, { module: 2 })])).toBe('1/1/0/1, 1/2/0/2')
  })
})

describe('operStateLabel', () => {
  it('names known states and marks the rest', () => {
    expect(operStateLabel(1)).toBe('Up')
    expect(operStateLabel(5)).toBe('N/P')
    expect(operStateLabel(42)).toBe('?')
  })
})
