import { describe, it, expect, vi, beforeEach } from 'vitest'
import { shallowMount, flushPromises } from '@vue/test-utils'
import { computed, ref, toValue } from 'vue'

const NODE_ID = 501
const documentRef = ref(null)
const icmpArgs = []

vi.mock('@/queries/useObjectQueries', () => ({
  useObject: (id) => ({
    data: computed(() => (toValue(id) === NODE_ID ? documentRef.value : null)),
    isLoading: ref(false),
    isFetching: ref(false),
    isError: ref(false),
    error: ref(null),
    refetch: vi.fn(),
  }),
  useIcmpStatistics: (object) => {
    icmpArgs.push(object)
    return { statistics: ref(null), isLoading: ref(false) }
  },
  useZoneNames: () => ref(new Map()),
}))
vi.mock('@/queries/useServerQueries', () => ({ useZoningEnabled: () => ref(false) }))
vi.mock('@/queries/useObjectCategoryQueries', () => ({
  useObjectCategories: () => ({ data: ref([]) }),
}))
vi.mock('@/composables/useServerComponents', () => ({
  useServerComponents: () => ({ has: () => false }),
}))
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))

const StatusView = (await import('../StatusView.vue')).default

// A tree row: the node's class and address, none of the document's fields.
const SUMMARY = { id: NODE_ID, name: 'gw-01', class: 'Node', ipAddress: { address: '10.0.0.1' } }

beforeEach(() => {
  documentRef.value = null
  icmpArgs.length = 0
})

describe('StatusView ICMP statistics', () => {
  it('reads them from the document only, never from the tree row', async () => {
    shallowMount(StatusView, { props: { object: SUMMARY } })
    await flushPromises()

    expect(icmpArgs).toHaveLength(1)
    expect(toValue(icmpArgs[0])).toBeNull()

    const document = { ...SUMMARY, icmpStatistics: null }
    documentRef.value = document
    await flushPromises()
    expect(toValue(icmpArgs[0])).toEqual(document)
  })
})
