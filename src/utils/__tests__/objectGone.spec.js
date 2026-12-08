// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { objectGoneReason } from '../objectGone'

const DOCUMENT = { id: 42, name: 'gw-01' }

describe('objectGoneReason', () => {
  it('reads a 404 after the document had loaded as deleted, a 403 as no longer readable', () => {
    expect(objectGoneReason(DOCUMENT, { status: 404 })).toBe('deleted')
    expect(objectGoneReason(DOCUMENT, { status: 403 })).toBe('unreadable')
  })

  it('leaves alone an object that never loaded, a loaded one, and any other failure', () => {
    expect(objectGoneReason(undefined, { status: 404 })).toBeNull()
    expect(objectGoneReason(DOCUMENT, null)).toBeNull()
    expect(objectGoneReason(DOCUMENT, { status: 502 })).toBeNull()
    expect(objectGoneReason(DOCUMENT, new Error('network'))).toBeNull()
  })
})
