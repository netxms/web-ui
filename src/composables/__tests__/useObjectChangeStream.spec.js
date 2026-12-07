import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, reactive } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import * as objectChangesApi from '@/api/objectChangesApi'
import { objectKeys } from '@/queries/useObjectQueries'
import { useObjectChangeStream, RESYNC_WINDOW_MS, SILENCE_LIMIT_MS } from '../useObjectChangeStream'

vi.mock('@/api/objectChangesApi')
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => auth }))

const auth = reactive({ sessionGuid: 'session-a' })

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
let sockets
let wrapper

beforeEach(() => {
  vi.useFakeTimers()
  // Some tests wait out minutes, longer than the default gcTime of unobserved entries.
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
  auth.sessionGuid = 'session-a'
  sockets = []
  vi.mocked(objectChangesApi.createObjectChangeStream).mockReset()
  vi.mocked(objectChangesApi.getObjectChanges).mockReset()
  vi.mocked(objectChangesApi.openObjectChangeSocket).mockReset()
  vi.mocked(objectChangesApi.createObjectChangeStream).mockResolvedValue({
    token: 't',
    wsUrl: '/v1/objects/changes/stream/t',
  })
  vi.mocked(objectChangesApi.openObjectChangeSocket).mockImplementation((wsUrl, handlers) => {
    const ws = { wsUrl, ...handlers, close: vi.fn() }
    sockets.push(ws)
    return ws
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  queryClient.clear()
  vi.useRealTimers()
})

describe('useObjectChangeStream', () => {
  let stream

  async function start() {
    const Host = defineComponent({
      setup() {
        stream = useObjectChangeStream()
        return () => h('div')
      },
    })
    wrapper = mount(Host, { global: { plugins: [[VueQueryPlugin, { queryClient }]] } })
    await vi.advanceTimersByTimeAsync(0)
  }

  const current = () => sockets.at(-1)

  async function connect(time = T0) {
    current().onFrame({ type: 'connected', time })
    await vi.advanceTimersByTimeAsync(0)
  }

  async function serverCloses() {
    current().onClose()
    await vi.advanceTimersByTimeAsync(1000)
  }

  it('opens one socket and is open once the server says connected', async () => {
    await start()
    expect(sockets).toHaveLength(1)
    expect(current().wsUrl).toBe('/v1/objects/changes/stream/t')
    expect(stream.isOpen.value).toBe(false)
    await connect()
    expect(stream.isOpen.value).toBe(true)
  })

  it('applies a changes frame to the caches', async () => {
    queryClient.setQueryData(TREE_KEY, tree())
    await start()
    await connect()
    current().onFrame({
      type: 'changes',
      time: T1,
      objects: [summary(15, [10], { name: 'core-sw1' })],
      removed: [],
    })
    expect(queryClient.getQueryData(TREE_KEY)[0].children[0].name).toBe('core-sw1')
  })

  it('gives up on a server without the stream until it comes back', async () => {
    vi.mocked(objectChangesApi.createObjectChangeStream).mockRejectedValue({ status: 404 })
    await start()
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(objectChangesApi.createObjectChangeStream).toHaveBeenCalledTimes(1)
    expect(sockets).toHaveLength(0)

    vi.mocked(objectChangesApi.createObjectChangeStream).mockResolvedValue({ wsUrl: '/x' })
    window.dispatchEvent(new CustomEvent('app:reconnected'))
    await vi.advanceTimersByTimeAsync(0)
    expect(sockets).toHaveLength(1)
  })

  it('reconnects after a close and catches up from the last frame time', async () => {
    queryClient.setQueryData(TREE_KEY, tree())
    vi.mocked(objectChangesApi.getObjectChanges).mockResolvedValue({
      time: T1,
      objects: [summary(15, [10], { status: 4 })],
    })
    await start()
    await connect(T0)
    current().onFrame({ type: 'sync', time: T1 })

    await serverCloses()
    expect(stream.isOpen.value).toBe(false)
    expect(sockets).toHaveLength(2)
    await connect('2026-12-07T10:00:40Z')

    expect(objectChangesApi.getObjectChanges).toHaveBeenCalledWith(T1)
    expect(queryClient.getQueryData(TREE_KEY)[0].children[0].status).toBe(4)
    expect(invalidated(TREE_KEY)).toBe(false)
  })

  it('rereads the caches after a gap too long to catch up', async () => {
    queryClient.setQueryData(TREE_KEY, tree())
    await start()
    await connect()
    vi.mocked(objectChangesApi.createObjectChangeStream).mockRejectedValue({ status: 502 })
    await serverCloses()
    await vi.advanceTimersByTimeAsync(RESYNC_WINDOW_MS)
    vi.mocked(objectChangesApi.createObjectChangeStream).mockResolvedValue({ wsUrl: '/x' })
    await vi.advanceTimersByTimeAsync(60_000)
    await connect(T1)

    expect(objectChangesApi.getObjectChanges).not.toHaveBeenCalled()
    expect(invalidated(TREE_KEY)).toBe(true)
  })

  it('rereads the caches when the first connection came late', async () => {
    queryClient.setQueryData(TREE_KEY, tree())
    vi.mocked(objectChangesApi.createObjectChangeStream).mockRejectedValueOnce({ status: 500 })
    await start()
    await vi.advanceTimersByTimeAsync(1000)
    await connect()
    expect(invalidated(TREE_KEY)).toBe(true)
  })

  it('takes the first connection as the baseline', async () => {
    queryClient.setQueryData(TREE_KEY, tree())
    await start()
    await connect()
    expect(objectChangesApi.getObjectChanges).not.toHaveBeenCalled()
    expect(invalidated(TREE_KEY)).toBe(false)
  })

  it('applies frames that arrive during the catch-up after it', async () => {
    queryClient.setQueryData(TREE_KEY, tree())
    let answer
    vi.mocked(objectChangesApi.getObjectChanges).mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    )
    await start()
    await connect(T0)
    await serverCloses()
    await connect(T1)
    current().onFrame({
      type: 'changes',
      time: T1,
      objects: [summary(15, [10], { name: 'newer' })],
      removed: [],
    })
    answer({ time: T1, objects: [summary(15, [10], { name: 'older' })] })
    await vi.advanceTimersByTimeAsync(0)
    expect(queryClient.getQueryData(TREE_KEY)[0].children[0].name).toBe('newer')
  })

  it('rereads the caches when the server lost track', async () => {
    queryClient.setQueryData(TREE_KEY, tree())
    await start()
    await connect()
    current().onFrame({ type: 'outOfSync' })
    expect(invalidated(TREE_KEY)).toBe(true)
  })

  it('drops a socket that went silent and opens another', async () => {
    await start()
    await connect()
    const first = current()
    await vi.advanceTimersByTimeAsync(SILENCE_LIMIT_MS - 1000)
    first.onFrame({ type: 'sync', time: T1 })
    await vi.advanceTimersByTimeAsync(SILENCE_LIMIT_MS - 1000)
    expect(first.close).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(2000)
    expect(first.close).toHaveBeenCalled()
    expect(stream.isOpen.value).toBe(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets).toHaveLength(2)
  })

  it('backs off while the server refuses', async () => {
    vi.mocked(objectChangesApi.createObjectChangeStream).mockRejectedValue({ status: 502 })
    await start()
    await vi.advanceTimersByTimeAsync(1000 + 2000 + 5000)
    expect(objectChangesApi.createObjectChangeStream).toHaveBeenCalledTimes(4)
    await vi.advanceTimersByTimeAsync(9000)
    expect(objectChangesApi.createObjectChangeStream).toHaveBeenCalledTimes(4)
  })

  it('closes on sign-out and stays closed', async () => {
    await start()
    await connect()
    auth.sessionGuid = null
    await vi.advanceTimersByTimeAsync(0)
    expect(current().close).toHaveBeenCalled()
    expect(stream.isOpen.value).toBe(false)
    current().onClose()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(sockets).toHaveLength(1)
  })

  it('closes when the layout goes away', async () => {
    await start()
    await connect()
    const socket = current()
    wrapper.unmount()
    wrapper = null
    expect(socket.close).toHaveBeenCalled()
  })
})
