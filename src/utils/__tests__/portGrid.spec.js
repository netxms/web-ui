// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { operStateLabel, portCountLabel, portNumber, portsInView } from '@/utils/portGrid'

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
  it('prefers the front-panel place, then the bridge port', () => {
    expect(portNumber({ physicalLocation: { port: 7 }, bridgePortNumber: 12 })).toBe(7)
    expect(portNumber({ physicalLocation: { port: 0 }, bridgePortNumber: 12 })).toBe(12)
    expect(portNumber({ physicalLocation: { port: 0 }, bridgePortNumber: 0 })).toBeNull()
  })
})

describe('operStateLabel', () => {
  it('names known states and marks the rest', () => {
    expect(operStateLabel(1)).toBe('Up')
    expect(operStateLabel(5)).toBe('N/P')
    expect(operStateLabel(42)).toBe('?')
  })
})
