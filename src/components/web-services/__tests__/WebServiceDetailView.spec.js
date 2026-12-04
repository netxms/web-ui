import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import WebServiceDetailView from '../WebServiceDetailView.vue'

// PrimeVue's Select binds a matchMedia listener on mount; jsdom does not provide one.
window.matchMedia =
  window.matchMedia ??
  (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))

vi.mock('@/queries/useWebServiceQueries', async () => {
  const { ref } = await import('vue')
  const mutation = () => ({ mutate: vi.fn(), isPending: ref(false), error: ref(null) })
  return {
    useCreateWebServiceDefinition: mutation,
    useUpdateWebServiceDefinition: mutation,
  }
})

function definition(overrides = {}) {
  return {
    id: 3,
    name: 'Weather API',
    url: 'https://example.com/weather',
    httpRequestMethod: 0,
    authType: 0,
    cacheRetentionTime: 0,
    requestTimeout: 0,
    flags: 0,
    headers: [],
    ...overrides,
  }
}

function mountView(def) {
  return mount(WebServiceDetailView, {
    props: { definition: def },
    global: { plugins: [PrimeVue, ConfirmationService] },
  })
}

const saveButton = (wrapper) => wrapper.findAll('button').find((b) => b.text() === 'Save')

describe('WebServiceDetailView times', () => {
  it('says what a timeout of 0 means', () => {
    const wrapper = mountView(definition())
    expect(wrapper.find('#ws-timeout-hint').text()).toBe('0 uses the agent default of 10 seconds.')
  })

  it("flags a stored timeout above legacy's 300 seconds, and Save waits for a fix", async () => {
    const wrapper = mountView(definition({ requestTimeout: 30000 }))
    expect(wrapper.find('#ws-timeout-hint').text()).toBe('Must be between 0 and 300 seconds.')
    expect(wrapper.text()).not.toContain('milliseconds')

    await wrapper.find('#ws-description').setValue('changed')
    await nextTick()
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it("flags a cache retention above legacy's 3600 seconds", () => {
    const wrapper = mountView(definition({ cacheRetentionTime: 4000 }))
    expect(wrapper.find('#ws-cache-error').text()).toBe('Must be between 0 and 3600 seconds.')
  })

  it('shows both times without thousands grouping', () => {
    const wrapper = mountView(definition({ requestTimeout: 1000, cacheRetentionTime: 3600 }))
    expect(wrapper.find('#ws-timeout').element.value).toBe('1000')
    expect(wrapper.find('#ws-cache').element.value).toBe('3600')
  })
})
