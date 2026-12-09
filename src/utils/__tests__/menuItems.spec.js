import { describe, it, expect } from 'vitest'
import { withItemsFirst, withoutStraySeparators } from '@/utils/menuItems'

const SEP = { separator: true }
const ids = (items) => items.map((item) => (item.separator ? '|' : item.id))

describe('withoutStraySeparators', () => {
  it('drops separators at either end and doubled ones', () => {
    const items = [SEP, { id: 'a' }, SEP, SEP, { id: 'b' }, SEP]
    expect(ids(withoutStraySeparators(items))).toEqual(['a', '|', 'b'])
  })
})

describe('withItemsFirst', () => {
  const menu = [{ id: 'open' }, SEP, { id: 'poll' }, { id: 'tools' }, SEP, { id: 'delete' }]

  it('moves the items to the top as their own group, leaving no empty group behind', () => {
    const first = [menu[2], menu[3]]
    expect(ids(withItemsFirst(menu, first))).toEqual(['poll', 'tools', '|', 'open', '|', 'delete'])
  })

  it('keeps the menu as it is with nothing to move', () => {
    expect(withItemsFirst(menu, [])).toBe(menu)
  })
})
