import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/queries/config', () => ({
  queryClient: { invalidateQueries: vi.fn() },
}))

vi.mock('@/api/objectsApi', async (importOriginal) => ({
  ...(await importOriginal()),
  recommissionNode: vi.fn(),
}))

vi.mock('@/utils/notify', () => ({ notify: vi.fn() }))

const { recommissionNodeFor } = await import('@/actions/objectStateCommands')
const { queryClient } = await import('@/queries/config')
const { recommissionNode } = await import('@/api/objectsApi')
const { notify } = await import('@/utils/notify')

const NODE = { id: 10, name: 'server-01' }

beforeEach(() => {
  vi.clearAllMocks()
})

describe('recommissionNodeFor', () => {
  it('re-reads the node and says it stays unmanaged', async () => {
    recommissionNode.mockResolvedValue(undefined)
    await recommissionNodeFor(NODE)

    expect(recommissionNode).toHaveBeenCalledWith(10)
    const { predicate } = queryClient.invalidateQueries.mock.calls[0][0]
    expect(predicate({ queryKey: ['objects', 'detail', 10] })).toBe(true)
    expect(predicate({ queryKey: ['objects', 'detail', '10'] })).toBe(true)
    expect(predicate({ queryKey: ['objects', 'detail', 11] })).toBe(false)
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: 'server-01 recommissioned',
        detail: expect.stringContaining('Manage'),
      }),
    )
  })

  it('shows the server reason on a refusal', async () => {
    recommissionNode.mockRejectedValue(
      Object.assign(new Error('Node is not decommissioned'), { status: 409 }),
    )
    await recommissionNodeFor(NODE)

    expect(queryClient.invalidateQueries).not.toHaveBeenCalled()
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', detail: 'Node is not decommissioned' }),
    )
  })

  it('leaves a 403 to the client-wide toast', async () => {
    recommissionNode.mockRejectedValue(Object.assign(new Error('Access denied'), { status: 403 }))
    await recommissionNodeFor(NODE)

    expect(notify).not.toHaveBeenCalled()
  })
})
