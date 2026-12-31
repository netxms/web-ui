import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'
import KpiComputation from '../KpiComputation.vue'

const status = ref(null)
const failure = ref(null)
const task = ref(null)
const taskError = ref(null)
const mutate = vi.fn()
const computeMissing = vi.fn()
const rebuildMetrics = vi.fn()
const confirm = vi.fn()
const invalidate = vi.fn()

vi.mock('@/queries/useKpiQueries', () => ({
  useKpiCatalog: () => ({
    data: ref({
      slots: [
        { tag: 'eed.eit', component: 'EIT' },
        { tag: 'power.feed', component: null },
      ],
    }),
  }),
  useKpiStatus: () => ({ data: status }),
  useInvalidateKpi: () => invalidate,
  useRecomputeKpiDays: () => ({ mutate, reset: vi.fn(), isPending: ref(false), error: failure }),
  useComputeMissingKpiDays: () => ({
    mutate: computeMissing,
    reset: vi.fn(),
    isPending: ref(false),
    error: ref(null),
  }),
  useRebuildKpiMetrics: () => ({ mutate: rebuildMetrics }),
}))
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: confirm }) }))
vi.mock('@/queries/useDeviceConfigBackupQueries', () => ({
  useBackgroundTask: () => ({ data: task, error: taskError }),
}))

const Dialog = {
  props: ['visible'],
  template: '<div v-if="visible" class="dialog"><slot /><slot name="footer" /></div>',
}

let wrapper

async function render(range = { from: '2026-03-01', to: '2026-03-31' }) {
  wrapper = mount(KpiComputation, {
    props: { facilityId: 7, range },
    global: { plugins: [PrimeVue], stubs: { Dialog } },
  })
  await flushPromises()
}

const startButton = () => wrapper.findAll('.dialog button').find((b) => b.text() === 'Recompute')

const startMissing = () =>
  wrapper
    .findAll('.dialog button')
    .find((b) => b.text() === 'Compute')
    .trigger('click')

/** Starts a run the server answers with `taskId`. */
async function start(taskId) {
  wrapper.vm.open()
  await flushPromises()
  await wrapper.find('.dialog input[maxlength="255"]').setValue(' New meter ')
  await startButton().trigger('click')
  mutate.mock.calls.at(-1)[1].onSuccess({ taskId })
  await flushPromises()
}

const notice = () => wrapper.find('.kc-strip--warning')

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }))
  status.value = { lastSettledDay: '2026-12-20' }
  failure.value = null
  task.value = null
  taskError.value = null
})

afterEach(() => wrapper.unmount())

describe('KpiComputation', () => {
  it('asks for a recomputation only after a change that settled days depend on', async () => {
    await render()
    wrapper.vm.profileChanged('power.feed')
    wrapper.vm.declarationChanged({ key: 'certification', previous: 'NONE', value: 'SELF:X' })
    await flushPromises()
    expect(notice().exists()).toBe(false)
    wrapper.vm.profileChanged('eed.eit')
    await flushPromises()
    expect(notice().text()).toContain('previous metering profile')
    status.value = { lastSettledDay: null }
    await flushPromises()
    expect(notice().exists()).toBe(false)
  })

  it('offers to compute the days that an earlier entry into operation adds', async () => {
    await render()
    wrapper.vm.declarationChanged({
      key: 'entryIntoOperation',
      previous: '2026-04',
      value: '2026-01',
    })
    await flushPromises()
    expect(notice().text()).toContain('2026-01-01 – 2026-03-31 may have no records yet')
    await notice()
      .findAll('button')
      .find((b) => b.text() === 'Compute missing days…')
      .trigger('click')
    expect(wrapper.find('.dialog input[maxlength="255"]').exists()).toBe(false)
    await startMissing()
    expect(computeMissing.mock.calls[0][0]).toEqual({
      facilityId: 7,
      request: { from: '2026-01-01', to: '2026-03-31' },
    })
    computeMissing.mock.calls[0][1].onSuccess({ taskId: 12 })
    await flushPromises()
    expect(notice().exists()).toBe(false)
  })

  it('asks to recompute the settled days whose proxies changed', async () => {
    status.value = { firstDay: '2026-02-01', lastSettledDay: '2026-12-20' }
    await render()
    wrapper.vm.proxyChanged({ from: '2026-12-21', to: null })
    await flushPromises()
    expect(notice().exists()).toBe(false)

    wrapper.vm.proxyChanged({ from: '2026-05-01', to: '2026-05-31' })
    wrapper.vm.proxyChanged({ from: '2020-01-01', to: '2026-03-31' })
    await flushPromises()
    expect(notice().text()).toContain('2026-02-01 – 2026-05-31')

    await start(null)
    expect(notice().exists()).toBe(true)
    await notice().find('button').trigger('click')
    await flushPromises()
    await wrapper.find('.dialog input[maxlength="255"]').setValue('New proxy')
    await startButton().trigger('click')
    const [{ request }, { onSuccess }] = mutate.mock.calls.at(-1)
    expect(request).toMatchObject({ from: '2026-02-01', to: '2026-05-31' })
    onSuccess({ taskId: 12 })
    await flushPromises()
    expect(notice().exists()).toBe(false)
    task.value = { state: 'failed' }
    await flushPromises()
    expect(notice().text()).toContain('previous proxies')
  })

  it('asks to recompute the settled days whose model parameters changed', async () => {
    status.value = { firstDay: '2026-02-01', lastSettledDay: '2026-12-20' }
    await render()
    wrapper.vm.parametersChanged({ from: '2026-01-01', to: null })
    await flushPromises()
    expect(notice().text()).toContain(
      '2026-02-01 – 2026-12-20 still use the previous model parameters',
    )
    await notice().find('button').trigger('click')
    await flushPromises()
    await wrapper.find('.dialog input[maxlength="255"]').setValue('New fit')
    await startButton().trigger('click')
    mutate.mock.calls.at(-1)[1].onSuccess({ taskId: 12 })
    await flushPromises()
    expect(notice().exists()).toBe(false)
    task.value = { state: 'failed' }
    await flushPromises()
    expect(notice().text()).toContain('previous model parameters')
  })

  it('keeps the notice about new days when other days were computed', async () => {
    await render()
    wrapper.vm.declarationChanged({
      key: 'entryIntoOperation',
      previous: '2025-04',
      value: '2025-01',
    })
    await start(null)
    expect(notice().text()).toContain('2025-01-01 – 2025-03-31')
  })

  it.each([
    [{ computedDays: 1 }, 'Computed 1 missing day of 2026-03-01 – 2026-03-31.'],
    [{ computedDays: 0 }, 'Nothing to compute in 2026-03-01 – 2026-03-31'],
    [{}, 'Computed the missing days of 2026-03-01 – 2026-03-31.'],
  ])('tells how many missing days were computed: %o', async (answer, text) => {
    await render()
    wrapper.vm.open('missing')
    await flushPromises()
    await startMissing()
    computeMissing.mock.calls[0][1].onSuccess({ taskId: null, ...answer })
    await flushPromises()
    expect(wrapper.text()).toContain(text)
  })

  it('rebuilds mirrored metrics only after a confirmation', async () => {
    await render()
    wrapper.vm.rebuild()
    expect(rebuildMetrics).not.toHaveBeenCalled()
    confirm.mock.calls[0][0].accept()
    await flushPromises()
    expect(wrapper.vm.running).toBe(true)
    expect(rebuildMetrics.mock.calls[0][0]).toBe(7)
    rebuildMetrics.mock.calls[0][1].onError({ message: 'Computation is running' })
    await flushPromises()
    expect(wrapper.vm.running).toBe(false)
    expect(wrapper.text()).toContain('could not be rebuilt: Computation is running')
  })

  it('sends the days shown with a reason, and needs one', async () => {
    await render()
    wrapper.vm.open()
    await flushPromises()
    expect(startButton().attributes('disabled')).toBeDefined()
    await start(null)
    expect(mutate.mock.calls[0][0]).toEqual({
      facilityId: 7,
      request: { from: '2026-03-01', to: '2026-03-31', reason: 'New meter' },
    })
    expect(wrapper.find('.dialog').exists()).toBe(false)
    expect(wrapper.text()).toContain('Recomputed 2026-03-01 – 2026-03-31.')
  })

  it("keeps the dialog open with the server's refusal", async () => {
    await render()
    wrapper.vm.open()
    failure.value = { status: 409, message: 'Computation is running for the facility' }
    await flushPromises()
    expect(wrapper.find('.dialog').text()).toContain('Computation is running for the facility')
  })

  it('follows a background run and reads the results again at its end', async () => {
    await render({ from: '2026-01-01', to: '2026-12-20' })
    wrapper.vm.profileChanged('eed.eit')
    await start(12)
    expect(wrapper.vm.running).toBe(true)
    expect(notice().exists()).toBe(false)
    task.value = { state: 'completed', progress: 100 }
    await flushPromises()
    expect(wrapper.vm.running).toBe(false)
    expect(invalidate).toHaveBeenCalledTimes(1)
    expect(notice().exists()).toBe(false)
  })

  it.each([
    ['failed', () => (task.value = { state: 'failed', failureReason: 'RCC 32' }), 'failed: RCC 32'],
    ['lost', () => (taskError.value = { status: 404 }), 'no longer reports its state'],
  ])('brings the notice back after a %s run', async (_, finish, text) => {
    await render({ from: '2026-01-01', to: '2026-12-20' })
    wrapper.vm.profileChanged('eed.eit')
    await start(12)
    finish()
    await flushPromises()
    expect(wrapper.text()).toContain(text)
    expect(notice().text()).toContain('previous metering profile')
    expect(invalidate).toHaveBeenCalledTimes(1)
  })
})
