import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'

const { takeScreenshot } = vi.hoisted(() => ({ takeScreenshot: vi.fn() }))

vi.mock('@/api/objectsApi', () => ({ takeScreenshot }))

const { default: ScreenshotDialog } = await import('../ScreenshotDialog.vue')

const NODE = { id: 100, name: 'linux-01', class: 'Node' }

let wrapper

async function openAndCapture() {
  wrapper = mount(ScreenshotDialog, {
    props: { visible: false, object: NODE },
    attachTo: document.body,
    global: { plugins: [PrimeVue] },
  })
  await wrapper.setProps({ visible: true })
  // PrimeVue's Dialog mounts its teleported content a tick after it opens.
  await nextTick()
  await flushPromises()
}

const dialogText = () => document.querySelector('.p-dialog')?.textContent ?? ''

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.clearAllMocks()
})

describe('ScreenshotDialog', () => {
  it("shows the agent's own reason, not the server's generic one", async () => {
    takeScreenshot.mockRejectedValue(
      Object.assign(new Error('Agent error'), {
        status: 500,
        data: {
          reason: 'Agent error',
          agentErrorCode: 919,
          agentErrorText: 'Session agent not available',
        },
      }),
    )
    await openAndCapture()

    expect(takeScreenshot).toHaveBeenCalledWith(100, { sessionName: '' })
    expect(dialogText()).toContain('Session agent not available')
  })

  it("falls back to the server's reason when the agent gave none", async () => {
    takeScreenshot.mockRejectedValue(
      Object.assign(new Error('Node is unreachable'), { status: 500 }),
    )
    await openAndCapture()

    expect(dialogText()).toContain('Node is unreachable')
  })
})
