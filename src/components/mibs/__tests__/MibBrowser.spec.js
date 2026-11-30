import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref, toValue } from 'vue'
import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'

const root = {
  data: ref(undefined),
  isLoading: ref(false),
  isError: ref(false),
  error: ref(null),
  isFetching: ref(false),
  refetch: vi.fn(),
}

vi.mock('@/queries/useMibQueries', () => ({
  useMibChildren: (oid) => (toValue(oid) === '' ? root : { data: ref([]), isFetching: ref(false) }),
}))

const { default: MibBrowser } = await import('../MibBrowser.vue')

let wrapper

function mountBrowser() {
  wrapper = mount(MibBrowser, { global: { plugins: [PrimeVue] } })
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  root.data.value = undefined
  root.isError.value = false
  root.error.value = null
  root.refetch.mockReset()
})

describe('MibBrowser', () => {
  it('says why the tree is missing when its root cannot be read, and reads it again', async () => {
    root.isError.value = true
    root.error.value = Object.assign(new Error('Request failed: 502'), { status: 502 })
    mountBrowser()

    expect(wrapper.text()).toContain('Request failed: 502')
    const retry = wrapper.findAll('button').find((b) => b.text() === 'Retry')
    await retry.trigger('click')
    expect(root.refetch).toHaveBeenCalledTimes(1)
  })

  it('lists the root objects once read', () => {
    root.data.value = [{ oid: '1', name: 'iso', hasChildren: true }]
    mountBrowser()

    expect(wrapper.find('[data-oid="1"]').text()).toContain('iso')
    expect(wrapper.text()).not.toContain('Retry')
  })
})
