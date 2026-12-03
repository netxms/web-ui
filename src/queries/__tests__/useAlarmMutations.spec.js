import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'

// A partial mock is enough: other exports are only dereferenced inside queryFns not run here.
vi.mock('@/api/alarmsApi', () => ({
  acknowledgeAlarm: vi.fn(),
  resolveAlarm: vi.fn(),
  terminateAlarm: vi.fn(),
}))

const alarmsApi = await import('@/api/alarmsApi')
const { useAlarmBulkAction, alarmKeys } = await import('../useAlarmQueries')

let queryClient

function withMutation(useMutationHook) {
  let api
  mount(
    defineComponent({
      setup() {
        api = useMutationHook()
        return () => h('div')
      },
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient }]] } },
  )
  return api
}

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.clearAllMocks()
})

afterEach(() => {
  queryClient.clear()
})

describe('useAlarmBulkAction', () => {
  it('sends one request per alarm and reports them as gone through', async () => {
    alarmsApi.resolveAlarm.mockResolvedValue(undefined)
    const mutation = withMutation(useAlarmBulkAction)

    const result = await mutation.mutateAsync({ action: 'resolve', ids: [1, 2, 3] })

    expect(alarmsApi.resolveAlarm).toHaveBeenCalledTimes(3)
    expect(result).toEqual({ succeeded: [1, 2, 3], failed: [] })
  })

  it('carries on past a failure and names it', async () => {
    const denied = Object.assign(new Error('Access denied'), { status: 403 })
    alarmsApi.terminateAlarm.mockImplementation((id) =>
      id === 2 ? Promise.reject(denied) : Promise.resolve(),
    )
    const mutation = withMutation(useAlarmBulkAction)

    const result = await mutation.mutateAsync({ action: 'terminate', ids: [1, 2, 3] })

    expect(result).toEqual({ succeeded: [1, 3], failed: [{ id: 2, error: denied }] })
  })

  // The client toasts every 403 on a write; a selection would stack one toast per alarm.
  it('reports refusals itself instead of through the global toast', async () => {
    alarmsApi.acknowledgeAlarm.mockResolvedValue(undefined)
    const mutation = withMutation(useAlarmBulkAction)

    await mutation.mutateAsync({ action: 'acknowledge', ids: [7] })

    expect(alarmsApi.acknowledgeAlarm).toHaveBeenCalledWith(7, { suppressForbidden: true })
  })

  it('never has more than three requests open', async () => {
    let open = 0
    let peak = 0
    alarmsApi.resolveAlarm.mockImplementation(async () => {
      peak = Math.max(peak, ++open)
      await Promise.resolve()
      open--
    })
    const mutation = withMutation(useAlarmBulkAction)

    await mutation.mutateAsync({ action: 'resolve', ids: [1, 2, 3, 4, 5, 6, 7, 8] })

    expect(peak).toBe(3)
  })

  it('refetches the list once, not once per alarm', async () => {
    alarmsApi.resolveAlarm.mockResolvedValue(undefined)
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const mutation = withMutation(useAlarmBulkAction)

    await mutation.mutateAsync({ action: 'resolve', ids: [1, 2, 3, 4] })

    expect(invalidate).toHaveBeenCalledTimes(1)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: alarmKeys.all() })
  })

  it('marks a terminated alarm terminated in its details, which the server no longer returns', async () => {
    alarmsApi.terminateAlarm.mockImplementation(async (id) => {
      if (id === 2) throw Object.assign(new Error('Alarm is open in helpdesk system'), { status: 409 })
    })
    queryClient.setQueryData(alarmKeys.detail(1), { id: 1, state: 0, message: 'Disk full' })
    queryClient.setQueryData(alarmKeys.detail(2), { id: 2, state: 0, message: 'Link down' })
    vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined)
    const mutation = withMutation(useAlarmBulkAction)

    await mutation.mutateAsync({ action: 'terminate', ids: [1, 2] })

    expect(queryClient.getQueryData(alarmKeys.detail(1))).toEqual({
      id: 1,
      state: 3,
      message: 'Disk full',
    })
    expect(queryClient.getQueryData(alarmKeys.detail(2)).state).toBe(0)
  })

  it('refetches even when every alarm failed, since others may have changed them', async () => {
    alarmsApi.resolveAlarm.mockRejectedValue(new Error('nope'))
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const mutation = withMutation(useAlarmBulkAction)

    await mutation.mutateAsync({ action: 'resolve', ids: [1] })

    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('reports progress as alarms finish', async () => {
    alarmsApi.resolveAlarm.mockResolvedValue(undefined)
    const onProgress = vi.fn()
    const mutation = withMutation(useAlarmBulkAction)

    await mutation.mutateAsync({ action: 'resolve', ids: [1, 2], onProgress })

    expect(onProgress.mock.calls.map(([done]) => done)).toEqual([1, 2])
  })
})
