import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'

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

const { takeScreenshot } = vi.hoisted(() => ({ takeScreenshot: vi.fn() }))

vi.mock('@/api/objectsApi', () => ({ takeScreenshot }))

const sessions = { data: ref(undefined), isError: ref(false), enabled: null }
vi.mock('@/queries/useNodeInventoryQueries', () => ({
  useUserSessions: (_objectId, { enabled }) => {
    sessions.enabled = enabled
    return { data: sessions.data, isError: sessions.isError }
  },
}))

const { default: ScreenshotDialog } = await import('../ScreenshotDialog.vue')

const NODE = { id: 100, name: 'linux-01', class: 'Node' }

/** What `GET /v1/objects/{id}/user-sessions` returns. */
function sessionList(...entries) {
  return { entries }
}
const consoleSession = { id: 1, loginName: 'root', terminal: 'tty1', sessionName: 'Console' }
const desktopSession = {
  id: 2,
  loginName: 'alice',
  terminal: ':0',
  sessionName: 'alice-desktop',
  sessionAgent: { type: 'session', pid: 4242 },
}

let wrapper

async function open(props = {}) {
  wrapper = mount(ScreenshotDialog, {
    props: { visible: false, object: NODE, ...props },
    attachTo: document.body,
    global: { plugins: [PrimeVue] },
  })
  await wrapper.setProps({ visible: true })
  // PrimeVue's Dialog mounts its teleported content a tick after it opens.
  await nextTick()
  await flushPromises()
}

const dialogText = () => document.querySelector('.p-dialog')?.textContent ?? ''
const captureButton = () =>
  [...document.querySelectorAll('.p-dialog button')].find((b) => b.textContent.includes('Capture'))

beforeEach(() => {
  sessions.data.value = undefined
  sessions.isError.value = false
  takeScreenshot.mockResolvedValue(new Blob(['png'], { type: 'image/png' }))
  globalThis.URL.createObjectURL ??= () => 'blob:screenshot'
  globalThis.URL.revokeObjectURL ??= () => {}
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.clearAllMocks()
})

describe('ScreenshotDialog', () => {
  it("shows the agent's own reason, not the server's generic one", async () => {
    sessions.isError.value = true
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
    await open()

    expect(takeScreenshot).toHaveBeenCalledWith(100, { sessionName: '' })
    expect(dialogText()).toContain('Session agent not available')
  })

  it("falls back to the server's reason when the agent gave none", async () => {
    sessions.isError.value = true
    takeScreenshot.mockRejectedValue(
      Object.assign(new Error('Node is unreachable'), { status: 500 }),
    )
    await open()

    expect(dialogText()).toContain('Node is unreachable')
  })

  it('captures the first session that runs the session agent', async () => {
    sessions.data.value = sessionList(consoleSession, desktopSession)
    await open()

    expect(takeScreenshot).toHaveBeenCalledWith(100, { sessionName: 'alice-desktop' })
    expect(dialogText()).toContain('alice')
  })

  it('waits for the session list before it captures', async () => {
    await open()
    expect(takeScreenshot).not.toHaveBeenCalled()

    sessions.data.value = sessionList(desktopSession)
    await flushPromises()
    expect(takeScreenshot).toHaveBeenCalledWith(100, { sessionName: 'alice-desktop' })
  })

  it('says so, and does not ask, when no session runs the session agent', async () => {
    sessions.data.value = sessionList(consoleSession)
    await open()

    expect(takeScreenshot).not.toHaveBeenCalled()
    expect(dialogText()).toContain('No desktop session on this node runs the session agent.')
    expect(captureButton().disabled).toBe(true)
  })

  it('takes a typed session name when the session list cannot be read', async () => {
    sessions.isError.value = true
    await open()

    expect(takeScreenshot).toHaveBeenCalledWith(100, { sessionName: '' })
    expect(document.querySelector('.p-dialog input[aria-label="Session name"]')).not.toBeNull()
  })

  it('captures the session it was given, without reading the list', async () => {
    await open({ sessionName: 'alice-desktop' })

    expect(takeScreenshot).toHaveBeenCalledWith(100, { sessionName: 'alice-desktop' })
    expect(sessions.enabled.value).toBe(false)
  })
})
