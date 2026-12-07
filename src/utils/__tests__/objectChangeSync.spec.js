import { describe, it, expect } from 'vitest'
import {
  patchObjects,
  treeNeedsReload,
  listNeedsReload,
  documentOutdated,
  parentAdded,
  findObjectIds,
  SUB_TREE_DEPTH,
} from '../objectChangeSync'

const changes = (...objects) => new Map(objects.map((object) => [object.id, object]))
const none = new Set()

// Root 2 > container 10 > nodes 15 and 16; container 11 is empty.
const tree = () => [
  {
    id: 10,
    name: 'Office',
    status: 0,
    children: [
      { id: 15, name: 'sw1', status: 0 },
      { id: 16, name: 'sw2', status: 0 },
    ],
  },
  { id: 11, name: 'Lab', status: 0 },
]

describe('patchObjects', () => {
  it('writes the summary fields an entry already has, deep in a tree', () => {
    const data = tree()
    const patched = patchObjects(data, changes({ id: 15, name: 'core-sw1', status: 4 }), none)
    expect(patched[0].children[0]).toEqual({ id: 15, name: 'core-sw1', status: 4 })
  })

  it('keeps the identity of everything the change does not touch', () => {
    const data = tree()
    const patched = patchObjects(data, changes({ id: 15, status: 4 }), none)
    expect(patched).not.toBe(data)
    expect(patched[0]).not.toBe(data[0])
    expect(patched[0].children[1]).toBe(data[0].children[1])
    expect(patched[1]).toBe(data[1])
  })

  it('returns the data itself when every value is the same', () => {
    const data = tree()
    expect(patchObjects(data, changes({ id: 15, name: 'sw1', status: 0 }), none)).toBe(data)
  })

  it('leaves out the timestamp, which moves with every poll', () => {
    const data = [{ id: 15, status: 0, timestamp: '2026-12-07T10:00:00Z' }]
    const patched = patchObjects(
      data,
      changes({ id: 15, status: 0, timestamp: '2026-12-07T10:01:00Z' }),
      none,
    )
    expect(patched).toBe(data)
  })

  it('adds no field the entry does not have', () => {
    const doc = { id: 15, name: 'sw1', categoryId: 3 }
    const patched = patchObjects(
      doc,
      changes({ id: 15, name: 'sw1', category: 4, alias: 'x' }),
      none,
    )
    expect(patched).toBe(doc)
  })

  it('compares object values by content', () => {
    const rights = { read: true, modify: false }
    const data = [{ id: 15, effectiveRights: rights, ipAddress: { address: '10.0.0.1' } }]
    const same = changes({
      id: 15,
      effectiveRights: { read: true, modify: false },
      ipAddress: { address: '10.0.0.1' },
    })
    expect(patchObjects(data, same, none)).toBe(data)
    const lost = changes({ id: 15, effectiveRights: { read: true, modify: true } })
    expect(patchObjects(data, lost, none)[0].effectiveRights.modify).toBe(true)
  })

  it('drops a removed object with what is nested under it', () => {
    expect(patchObjects(tree(), new Map(), new Set([10]))).toEqual([
      { id: 11, name: 'Lab', status: 0 },
    ])
    expect(patchObjects(tree(), new Map(), new Set([16]))[0].children).toEqual([
      { id: 15, name: 'sw1', status: 0 },
    ])
  })

  it('leaves the id lists of a full document alone', () => {
    const doc = { id: 10, status: 0, children: [15, 16], parents: [2] }
    const patched = patchObjects(doc, changes({ id: 10, status: 2 }), new Set([16]))
    expect(patched).toEqual({ id: 10, status: 2, children: [15, 16], parents: [2] })
  })
})

describe('findObjectIds', () => {
  it('finds matches in a document, a list and a nested tree', () => {
    const isOffice = (object) => object.name === 'Office' || object.name === 'sw2'
    expect(findObjectIds(tree(), isOffice)).toEqual(new Set([10, 16]))
    expect(findObjectIds({ id: 10, name: 'Office', children: [15] }, isOffice)).toEqual(
      new Set([10]),
    )
  })
})

describe('treeNeedsReload', () => {
  it('is false for a change in place', () => {
    expect(treeNeedsReload(tree(), 2, [{ id: 15, parentIds: [10] }])).toBe(false)
    expect(treeNeedsReload(tree(), 2, [{ id: 10, parentIds: [2] }])).toBe(false)
  })

  it('sees an object created under a listed parent, the root included', () => {
    expect(treeNeedsReload(tree(), 2, [{ id: 20, parentIds: [11] }])).toBe(true)
    expect(treeNeedsReload(tree(), 2, [{ id: 21, parentIds: [2] }])).toBe(true)
  })

  it('sees a move between listed parents', () => {
    expect(treeNeedsReload(tree(), 2, [{ id: 15, parentIds: [11] }])).toBe(true)
  })

  it('sees an object moved out of the tree', () => {
    expect(treeNeedsReload(tree(), 2, [{ id: 15, parentIds: [99] }])).toBe(true)
  })

  it('sees a second parent added or one of two taken away', () => {
    expect(treeNeedsReload(tree(), 2, [{ id: 15, parentIds: [10, 11] }])).toBe(true)
    const twice = tree()
    twice[1].children = [{ id: 15, name: 'sw1', status: 0 }]
    expect(treeNeedsReload(twice, 2, [{ id: 15, parentIds: [10, 11] }])).toBe(false)
    expect(treeNeedsReload(twice, 2, [{ id: 15, parentIds: [10] }])).toBe(true)
  })

  it('ignores objects whose parents the tree does not show', () => {
    expect(treeNeedsReload(tree(), 2, [{ id: 30, parentIds: [99] }])).toBe(false)
    expect(treeNeedsReload(tree(), 2, [{ id: 30, parentIds: [] }])).toBe(false)
  })

  it('ignores a child of an entry at the last level, which the server lists without children', () => {
    let nodes = []
    for (let level = SUB_TREE_DEPTH - 1; level >= 0; level--) {
      nodes = [{ id: 100 + level, ...(nodes.length ? { children: nodes } : {}) }]
    }
    const last = 100 + SUB_TREE_DEPTH - 1
    expect(treeNeedsReload(nodes, 2, [{ id: 500, parentIds: [last] }])).toBe(false)
    expect(treeNeedsReload(nodes, 2, [{ id: 500, parentIds: [last - 1] }])).toBe(true)
  })
})

describe('listNeedsReload', () => {
  const list = [{ id: 15 }, { id: 16 }]
  const childOf10 = (object) => object.parentIds.includes(10)

  it('is false while membership holds', () => {
    expect(listNeedsReload(list, [{ id: 15, parentIds: [10] }], childOf10)).toBe(false)
    expect(listNeedsReload(list, [{ id: 30, parentIds: [11] }], childOf10)).toBe(false)
  })

  it('sees an object that joined or left', () => {
    expect(listNeedsReload(list, [{ id: 30, parentIds: [10] }], childOf10)).toBe(true)
    expect(listNeedsReload(list, [{ id: 15, parentIds: [11] }], childOf10)).toBe(true)
  })
})

describe('documentOutdated', () => {
  it('compares the timestamps', () => {
    const doc = { id: 15, timestamp: '2026-12-07T10:00:00Z' }
    expect(documentOutdated(doc, { timestamp: '2026-12-07T10:00:00Z' })).toBe(false)
    expect(documentOutdated(doc, { timestamp: '2026-12-07T10:00:05Z' })).toBe(true)
    expect(documentOutdated({ id: 15 }, { timestamp: '2026-12-07T10:00:00Z' })).toBe(true)
  })
})

describe('parentAdded', () => {
  it('sees a parent the document does not list', () => {
    expect(parentAdded({ parents: [10, 3] }, { parentIds: [10] })).toBe(false)
    expect(parentAdded({ parents: [10] }, { parentIds: [11] })).toBe(true)
    expect(parentAdded({}, { parentIds: [11] })).toBe(false)
  })
})
