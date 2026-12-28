import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { getKpiMeteringProfile } from '@/api/kpiApi'
import { useInvalidateKpi, useKpiMeteringProfile } from '../useKpiQueries'

vi.mock('@/api/kpiApi', () => ({ getKpiMeteringProfile: vi.fn(async () => []) }))

let wrapper
afterEach(() => wrapper.unmount())

describe('useKpiMeteringProfile', () => {
  it('reads the same facility again when a dialog that shares the query closes', async () => {
    const id = ref(7)
    let invalidate
    wrapper = mount(
      {
        setup() {
          useKpiMeteringProfile(7)
          useKpiMeteringProfile(id)
          invalidate = useInvalidateKpi()
          return () => null
        },
      },
      { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] } },
    )
    await flushPromises()
    id.value = null
    invalidate()
    await flushPromises()
    expect(getKpiMeteringProfile.mock.calls.map(([facilityId]) => facilityId)).toEqual([7, 7])
  })
})
