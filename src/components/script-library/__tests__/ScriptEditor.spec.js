import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import Tooltip from 'primevue/tooltip'

const scriptQuery = {
  data: ref(undefined),
  isLoading: ref(false),
  isError: ref(true),
  error: ref(new Error('Server unavailable')),
  refetch: vi.fn(),
}

vi.mock('@/queries/useScriptQueries', () => ({
  useScript: () => scriptQuery,
  useUpdateScript: () => ({ mutate: vi.fn(), isPending: ref(false) }),
}))
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))

const { default: ScriptEditor } = await import('../ScriptEditor.vue')

function mountEditor() {
  return mount(ScriptEditor, {
    props: { scriptId: 5 },
    global: {
      plugins: [PrimeVue],
      directives: { tooltip: Tooltip },
    },
  })
}

describe('ScriptEditor when the script cannot be read', () => {
  beforeEach(() => scriptQuery.refetch.mockReset())

  it('says so and offers a retry', async () => {
    const wrapper = mountEditor()
    await flushPromises()

    expect(wrapper.text()).toContain('Server unavailable')
    await wrapper.findAll('button').find((b) => b.text() === 'Retry').trigger('click')
    expect(scriptQuery.refetch).toHaveBeenCalledTimes(1)
  })

  // Saving from an editor that never held the real script would overwrite it on the server.
  it('leaves nothing to type into', async () => {
    const wrapper = mountEditor()
    await flushPromises()

    expect(wrapper.find('input').exists()).toBe(false)
    expect(wrapper.find('.codemirror-wrapper').exists()).toBe(false)
  })
})
