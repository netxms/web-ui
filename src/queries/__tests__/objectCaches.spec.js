import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { QueryClient } from '@tanstack/vue-query'
import { objectKeys } from '../useObjectQueries'
import { dashboardKeys } from '../useDashboardQueries'
import { applyObjectChanges, patchAssetLink, MAX_DOCUMENT_REFETCHES } from '../objectCaches'

const TREE_KEY = objectKeys.subTree(2, undefined)
const T0 = '2026-12-07T10:00:00Z'
const T1 = '2026-12-07T10:00:30Z'

// Infrastructure root 2 > container 10 > node 15; container 11 is empty.
const tree = () => [
  { id: 10, name: 'Office', status: 0, children: [{ id: 15, name: 'sw1', status: 0 }] },
  { id: 11, name: 'Lab', status: 0 },
]

const summary = (id, parentIds, fields = {}) => ({
  id,
  class: 'Node',
  name: `o${id}`,
  status: 0,
  timestamp: T0,
  parentIds,
  ...fields,
})

const invalidated = (key) => queryClient.getQueryState(key)?.isInvalidated === true

let queryClient

beforeEach(() => {
  queryClient = new QueryClient()
})

afterEach(() => {
  queryClient.clear()
})

describe('applyObjectChanges', () => {
  it('patches a rename into the tree without reloading it', () => {
    queryClient.setQueryData(TREE_KEY, tree())
    applyObjectChanges(queryClient, [summary(15, [10], { name: 'core-sw1', status: 4 })])
    const data = queryClient.getQueryData(TREE_KEY)
    expect(data[0].children[0]).toMatchObject({ name: 'core-sw1', status: 4 })
    expect(invalidated(TREE_KEY)).toBe(false)
  })

  it('keeps the age of a patched entry', () => {
    queryClient.setQueryData(TREE_KEY, tree(), { updatedAt: 1000 })
    applyObjectChanges(queryClient, [summary(15, [10], { status: 4 })])
    expect(queryClient.getQueryState(TREE_KEY).dataUpdatedAt).toBe(1000)
  })

  it('reloads a tree whose structure changed, and the ancestor lists', () => {
    queryClient.setQueryData(TREE_KEY, tree())
    queryClient.setQueryData(objectKeys.ancestors(15), { ids: [10], complete: true })
    applyObjectChanges(queryClient, [summary(15, [11])])
    expect(invalidated(TREE_KEY)).toBe(true)
    expect(invalidated(objectKeys.ancestors(15))).toBe(true)
  })

  it('reloads a tree with a new object under one of its containers', () => {
    queryClient.setQueryData(TREE_KEY, tree())
    queryClient.setQueryData(dashboardKeys.tree(), [{ id: 70, name: 'Ops', status: 0 }])
    applyObjectChanges(queryClient, [summary(20, [11])])
    expect(invalidated(TREE_KEY)).toBe(true)
    expect(invalidated(dashboardKeys.tree())).toBe(false)
  })

  it('patches a filtered tree but never reloads it', () => {
    const key = objectKeys.subTree(2, 'Node')
    queryClient.setQueryData(key, tree())
    applyObjectChanges(queryClient, [summary(20, [11])])
    expect(invalidated(key)).toBe(false)
  })

  it('drops a removed object from lists and rereads its document', () => {
    queryClient.setQueryData(TREE_KEY, tree())
    queryClient.setQueryData(objectKeys.detail('15'), { id: 15, timestamp: T0 })
    applyObjectChanges(queryClient, [], [15])
    expect(queryClient.getQueryData(TREE_KEY)[0].children).toEqual([])
    expect(invalidated(TREE_KEY)).toBe(false)
    expect(invalidated(objectKeys.detail('15'))).toBe(true)
  })

  it('rereads a document older than the change and patches it meanwhile', () => {
    queryClient.setQueryData(objectKeys.detail(15), { id: 15, name: 'sw1', timestamp: T0 })
    queryClient.setQueryData(objectKeys.detail(16), { id: 16, name: 'sw2', timestamp: T1 })
    applyObjectChanges(queryClient, [
      summary(15, [10], { name: 'core-sw1', timestamp: T1 }),
      summary(16, [10], { name: 'sw2', timestamp: T1 }),
    ])
    expect(queryClient.getQueryData(objectKeys.detail(15)).name).toBe('core-sw1')
    expect(invalidated(objectKeys.detail(15))).toBe(true)
    expect(invalidated(objectKeys.detail(16))).toBe(false)
  })

  it('marks documents stale without rereading them past the refetch limit', () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const objects = []
    for (let id = 1; id <= MAX_DOCUMENT_REFETCHES + 1; id++) {
      queryClient.setQueryData(objectKeys.detail(id), { id, timestamp: T0 })
      objects.push(summary(id, [10], { timestamp: T1 }))
    }
    applyObjectChanges(queryClient, objects)
    expect(spy).toHaveBeenCalledTimes(MAX_DOCUMENT_REFETCHES + 1)
    for (const [filters] of spy.mock.calls) expect(filters.refetchType).toBe('none')
  })

  it('patches a document read through a map, and rereads it only once removed', () => {
    const key = objectKeys.delegated(600, 15)
    queryClient.setQueryData(key, { id: 15, status: 0, partial: true })
    applyObjectChanges(queryClient, [summary(15, [10], { status: 4, timestamp: T1 })])
    expect(queryClient.getQueryData(key).status).toBe(4)
    expect(invalidated(key)).toBe(false)
    applyObjectChanges(queryClient, [], [15])
    expect(invalidated(key)).toBe(true)
  })

  it('reloads a child list an object joined, filtered by class', () => {
    const all = objectKeys.children(10, undefined)
    const interfaces = objectKeys.children(10, ['Interface'])
    queryClient.setQueryData(all, [{ id: 15, status: 0 }])
    queryClient.setQueryData(interfaces, [])
    applyObjectChanges(queryClient, [summary(16, [10])])
    expect(invalidated(all)).toBe(true)
    expect(invalidated(interfaces)).toBe(false)
  })

  it('reloads a class list for a new object of the class, never the perspective roots', () => {
    const nodes = objectKeys.list({ class: ['Node'] })
    const roots = objectKeys.list(undefined)
    queryClient.setQueryData(nodes, [{ id: 15, status: 0 }])
    queryClient.setQueryData(roots, [{ id: 2, status: 0 }])
    applyObjectChanges(queryClient, [summary(16, [10])])
    expect(invalidated(nodes)).toBe(true)
    expect(invalidated(roots)).toBe(false)
  })
})

describe('patchAssetLink', () => {
  // Rack 15 holds asset 850 and rack 16 none; 15 also has a cached document.
  function seed() {
    queryClient.setQueryData(TREE_KEY, [
      {
        id: 10,
        assetId: 0,
        children: [
          { id: 15, assetId: 850 },
          { id: 16, assetId: 0 },
        ],
      },
    ])
    queryClient.setQueryData(objectKeys.detail(15), { id: 15, assetId: 850, timestamp: T0 })
  }
  const assetIdOf = (index) => queryClient.getQueryData(TREE_KEY)[0].children[index].assetId

  it('moves the asset to its new object in every copy, without rereading', () => {
    seed()
    queryClient.setQueryData(TREE_KEY, queryClient.getQueryData(TREE_KEY), { updatedAt: 1000 })
    patchAssetLink(queryClient, 850, 16)
    expect([assetIdOf(0), assetIdOf(1)]).toEqual([0, 850])
    expect(queryClient.getQueryData(objectKeys.detail(15)).assetId).toBe(0)
    expect(queryClient.getQueryState(TREE_KEY).dataUpdatedAt).toBe(1000)
    expect(invalidated(TREE_KEY)).toBe(false)
  })

  it('takes the asset off its object on an unlink or a link to a component', () => {
    seed()
    patchAssetLink(queryClient, 850, null)
    expect([assetIdOf(0), assetIdOf(1)]).toEqual([0, 0])
  })

  it('replaces the asset an object had before', () => {
    seed()
    patchAssetLink(queryClient, 851, 15)
    expect(assetIdOf(0)).toBe(851)
  })

  it('leaves copies without the field alone', () => {
    const roots = [{ id: 15, name: 'Rack A' }]
    queryClient.setQueryData(objectKeys.list(undefined), roots)
    patchAssetLink(queryClient, 850, 15)
    expect(queryClient.getQueryData(objectKeys.list(undefined))).toBe(roots)
  })
})
