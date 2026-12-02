import { describe, it, expect } from 'vitest'
import { decodeTimeFrame, encodeTimeFrame, frameLabel } from '@/utils/eppTimeFrames'

const ANY_TIME = { startTime: 0, endTime: 1439 }

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

/** The date mask with these bits set; it runs past 2^32, so no bitwise operators. */
const bits = (...lists) => lists.flat().reduce((sum, bit) => sum + Math.pow(2, bit), 0)

describe('time frame codec', () => {
  it('round-trips a restricted frame', () => {
    const frame = {
      startTime: 480,
      endTime: 1020,
      dayOfWeek: 62,
      dayOfMonth: '1-5, 8, 11-13, L',
      month: 0b100000000001,
    }
    expect(decodeTimeFrame(encodeTimeFrame(frame))).toEqual(frame)
  })

  it('sets every bit of the mask for a frame that restricts nothing', () => {
    const { time, date } = encodeTimeFrame({
      startTime: 480,
      endTime: 1020,
      dayOfWeek: 0,
      dayOfMonth: '',
      month: 0,
    })
    expect(time).toBe(8001700)
    expect(date).toBe(bits(range(0, 50)))
    expect(decodeTimeFrame({ time, date })).toMatchObject({ dayOfWeek: 127, month: 4095 })
  })

  it('writes weekdays as the legacy client does, Monday at bit 32 and Sunday at 38', () => {
    const sunday = encodeTimeFrame({ ...ANY_TIME, dayOfWeek: 1, dayOfMonth: '1', month: 1 })
    expect(sunday.date).toBe(bits([1, 38, 39]))
    const weekdays = encodeTimeFrame({ ...ANY_TIME, dayOfWeek: 62, dayOfMonth: '1', month: 1 })
    expect(weekdays.date).toBe(bits([1], range(32, 36), [39]))
  })

  // TimeFrame.java with its default "1-31": no last-day bit, Monday to Friday, every month.
  it('reads a legacy frame over every day of the month without adding Sunday', () => {
    const legacy = { time: 2359, date: bits(range(1, 31), range(32, 36), range(39, 50)) }
    expect(decodeTimeFrame(legacy)).toMatchObject({ dayOfWeek: 62, dayOfMonth: '1-31' })
  })

  it('reads day 31 alone as a day of the month, not as Sunday', () => {
    const decoded = decodeTimeFrame(
      encodeTimeFrame({ ...ANY_TIME, dayOfWeek: 62, dayOfMonth: '31', month: 0 }),
    )
    expect(decoded).toMatchObject({ dayOfWeek: 62, dayOfMonth: '31' })
  })
})

describe('frameLabel', () => {
  it('says "Always" for a frame that restricts nothing', () => {
    const decoded = decodeTimeFrame(
      encodeTimeFrame({ startTime: 0, endTime: 1439, dayOfWeek: 0, dayOfMonth: '', month: 0 }),
    )
    expect(frameLabel(decoded)).toBe('Always')
  })

  it('names hours, days and months', () => {
    expect(
      frameLabel({ startTime: 480, endTime: 1020, dayOfWeek: 2, dayOfMonth: '1', month: 1 }),
    ).toBe('08:00–17:00, 1st of January, Mon only')
    expect(
      frameLabel({ startTime: 0, endTime: 1439, dayOfWeek: 30, dayOfMonth: '1-8, L', month: 0 }),
    ).toBe('1st–8th, last day of each month, Mon, Tue, Wed, Thu only')
  })
})
