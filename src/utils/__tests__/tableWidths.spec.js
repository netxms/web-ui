import { describe, it, expect } from 'vitest'
import { fitWidths, pinnedColumnCount } from '@/utils/tableWidths'

const sum = (widths) => widths.reduce((total, w) => total + w, 0)

describe('fitWidths', () => {
  it('shares the space by weight, in whole pixels that add up', () => {
    const widths = fitWidths([200, 100, 100], [96, 96, 96], 1001)
    expect(widths).toEqual([501, 250, 250])
    expect(sum(widths)).toBe(1001)
  })

  it('holds a column at its floor and shares the rest among the others', () => {
    // Shares at 600 would be 400, 100, 50, 50.
    const widths = fitWidths([400, 100, 50, 50], [96, 96, 40, 96], 600)
    expect(widths[3]).toBe(96)
    expect(widths[2]).toBeGreaterThanOrEqual(40)
    expect(widths.every((w, i) => w >= [96, 96, 40, 96][i])).toBe(true)
    expect(sum(widths)).toBe(600)
  })

  it('puts every column at its floor once the floors do not fit, wider than the space', () => {
    const widths = fitWidths([300, 200, 100], [96, 96, 40], 200)
    expect(widths).toEqual([96, 96, 40])
  })

  it('splits evenly when no column has a weight', () => {
    expect(fitWidths([0, 0], [10, 10], 100)).toEqual([50, 50])
  })
})

describe('pinnedColumnCount', () => {
  it('pins the first column when it is a text column', () => {
    expect(pinnedColumnCount([{ width: 200 }, { width: 40 }], 96)).toBe(1)
  })

  it('pins a leading icon column together with the text column after it', () => {
    expect(pinnedColumnCount([{ width: 40 }, { width: 200 }, { width: 100 }], 96)).toBe(2)
  })

  it('counts a column without a width as a text column', () => {
    expect(pinnedColumnCount([{}, { width: 40 }], 96)).toBe(1)
  })

  it('pins one column when none is wide enough, and none without columns', () => {
    expect(pinnedColumnCount([{ width: 40 }, { width: 60 }], 96)).toBe(1)
    expect(pinnedColumnCount([], 96)).toBe(0)
  })
})
