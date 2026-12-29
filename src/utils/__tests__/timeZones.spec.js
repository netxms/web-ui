// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { filterTimeZones, timeZoneNames, timeZonePatch } from '../timeZones'

describe('timeZoneNames', () => {
  it('has UTC and current names instead of former ones, each once', () => {
    const names = timeZoneNames()
    expect(names).toEqual(expect.arrayContaining(['UTC', 'Europe/Riga', 'Asia/Kolkata']))
    expect(names).not.toContain('Asia/Calcutta')
    expect(new Set(names).size).toBe(names.length)
  })
})

describe('filterTimeZones', () => {
  it('matches part of a name in any case, with a space for the underscore', () => {
    expect(filterTimeZones('riga')).toEqual(['Europe/Riga'])
    expect(filterTimeZones(' new york ')).toEqual(['America/New_York'])
  })

  it('finds a renamed zone by its former name', () => {
    expect(filterTimeZones('kiev')).toEqual(['Europe/Kyiv'])
  })

  it('returns a new array for a blank query', () => {
    expect(filterTimeZones('')).toEqual(timeZoneNames())
    expect(filterTimeZones('')).not.toBe(filterTimeZones(''))
  })
})

describe('timeZonePatch', () => {
  it('sends a changed zone, null when it is cleared', () => {
    expect(timeZonePatch({ ownTimeZone: ' Asia/Tokyo ' }, { ownTimeZone: '' })).toEqual({
      timeZone: 'Asia/Tokyo',
    })
    expect(timeZonePatch({ ownTimeZone: '' }, { ownTimeZone: 'Asia/Tokyo' })).toEqual({
      timeZone: null,
    })
  })

  it('sends nothing when unchanged or when the server has no time zones', () => {
    expect(timeZonePatch({ ownTimeZone: 'Asia/Tokyo' }, { ownTimeZone: 'Asia/Tokyo' })).toEqual({})
    expect(timeZonePatch({ ownTimeZone: null }, { ownTimeZone: '' })).toEqual({})
    expect(timeZonePatch({}, {})).toEqual({})
  })
})
