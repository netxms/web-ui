import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'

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

const { changeZone } = vi.hoisted(() => ({ changeZone: vi.fn() }))

vi.mock('@/queries/useObjectQueries', () => ({
  useObject: () => ({ data: ref({ id: 10, class: 'Node', zoneUIN: 0 }), isLoading: ref(false) }),
  useZoneNames: () =>
    computed(
      () =>
        new Map([
          [0, 'Default'],
          [100, 'DMZ'],
          [200, 'Lab'],
        ]),
    ),
  useChangeObjectZone: () => ({ mutateAsync: changeZone, isPending: ref(false) }),
}))

const { default: ChangeZoneDialog } = await import('../ChangeZoneDialog.vue')

let wrapper

async function open() {
  wrapper = mount(ChangeZoneDialog, {
    props: { visible: true, object: { id: 10, name: 'web-01', class: 'Node' } },
    attachTo: document.body,
    global: { plugins: [PrimeVue, ToastService] },
  })
  await nextTick()
  await flushPromises()
}

const dialog = () => document.querySelector('.p-dialog')
const button = (label) =>
  [...dialog().querySelectorAll('button')].find((b) => b.textContent.includes(label))

afterEach(() => {
  wrapper?.unmount()
  vi.clearAllMocks()
})

describe('ChangeZoneDialog', () => {
  it("names the node's zone and waits for a choice", async () => {
    await open()
    expect(dialog().textContent).toContain('is in Default (0).')
    expect(button('Change zone').disabled).toBe(true)
  })

  it('moves the node to the chosen zone', async () => {
    changeZone.mockResolvedValue({})
    await open()
    wrapper.findComponent({ name: 'Select' }).vm.$emit('update:modelValue', 100)
    await nextTick()
    button('Change zone').click()
    await flushPromises()
    expect(changeZone).toHaveBeenCalledWith({ id: 10, zoneUIN: 100 })
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })

  it('offers every zone but the current one', async () => {
    await open()
    const options = wrapper.findComponent({ name: 'Select' }).props('options')
    expect(options.map((o) => o.value)).toEqual([100, 200])
  })
})
