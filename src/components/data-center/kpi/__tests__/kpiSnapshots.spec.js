import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref, toValue } from 'vue'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter } from 'vue-router'
import KpiResults from '../KpiResults.vue'
import KpiSnapshotDetail from '../KpiSnapshotDetail.vue'
import KpiSnapshotFreezeDialog from '../KpiSnapshotFreezeDialog.vue'
import KpiSnapshots from '../KpiSnapshots.vue'
import { kpiWindow } from '../../../../../mocks/v1/_lib/kpi.js'

const downloadBlob = vi.hoisted(() => vi.fn())
vi.mock('@/utils/fileDownload', () => ({ downloadBlob }))

const freeze = vi.fn()
const download = vi.fn()
const failure = ref(null)
const snapshots = ref(null)
const contents = ref({})
const current = ref(null)
const currentError = ref(null)
let askedWindow
const query = (data, error = ref(null)) => ({
  data,
  error,
  isLoading: ref(false),
  isFetching: ref(false),
  refetch: vi.fn(),
})

vi.mock('@/queries/useKpiQueries', async () => {
  const { computed } = await import('vue')
  return {
    useKpiCatalog: () => ({ data: ref(null) }),
    useKpiSnapshots: () => query(snapshots),
    useKpiSnapshot: (facilityId, id) => query(computed(() => contents.value[toValue(id)])),
    useKpiWindow: (id, range) => {
      askedWindow = () => ({ id: toValue(id), range: toValue(range) })
      return query(current, currentError)
    },
    useFreezeKpiSnapshot: () => ({
      mutate: freeze,
      reset: vi.fn(),
      isPending: ref(false),
      error: failure,
    }),
    useKpiSnapshotFile: () => ({ mutate: download, isPending: ref(false), error: ref(null) }),
  }
})
vi.mock('@/queries/useUserQueries', () => ({
  useUserDirectory: () => ({ users: ref([{ id: 1, name: 'admin' }]) }),
}))

const Dialog = {
  props: ['visible', 'header'],
  template: '<div v-if="visible" class="dialog"><slot /><slot name="footer" /></div>',
}

const info = (id, reportingYear, version, extra = {}) => ({
  id,
  reportingYear,
  version,
  setId: 'EED-2026',
  setVersion: '2',
  frozenAt: '2026-01-06T00:45:03Z',
  frozenBy: 0,
  reason: '',
  ...extra,
})

const frozen = (days) => kpiWindow({ id: 7, name: 'DC-1' }, { url: `/kpi?${days}` })

let router
let wrapper

const snapshotTarget = (id, compare) => ({
  name: 'infrastructure',
  query: { snapshot: id, compare },
})
const recordsTarget = (from) => ({ name: 'infrastructure', query: { from } })

async function render(component, props) {
  wrapper = mount(component, {
    props: { facilityId: 7, snapshotTarget, ...props },
    global: { plugins: [router, PrimeVue], stubs: { Dialog }, directives: { tooltip: {} } },
  })
  await flushPromises()
}

const button = (label) => wrapper.findAll('button').find((b) => b.text() === label)
const labelled = (label) => wrapper.find(`button[aria-label="${label}"]`)
const link = (label) => wrapper.findAll('a').find((a) => a.text() === label)
const bodyRows = () => wrapper.findAll('tbody tr').map((row) => row.text())

beforeEach(async () => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }))
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/infrastructure', name: 'infrastructure', component: { template: '<div />' } },
    ],
  })
  await router.push('/infrastructure')
  failure.value = null
  currentError.value = null
  snapshots.value = {
    snapshots: [
      info(1, 2025, 1),
      info(2, 2025, 2, { frozenBy: 1, reason: 'Late certificates' }),
      info(3, 2024, 1),
    ],
    years: [
      { year: 2023, status: 'NONE' },
      { year: 2024, status: 'FROZEN', stale: false },
      { year: 2025, status: 'FROZEN', stale: true },
      { year: 2026, status: 'BLOCKED', firstUnsettledDay: '2026-12-25' },
    ],
  }
  contents.value = {
    1: { window: frozen('from=2025-01-01&to=2025-11-30') },
    2: { window: frozen('from=2025-01-01&to=2025-12-31') },
  }
  current.value = frozen('from=2025-01-01&to=2025-12-31')
})

afterEach(() => wrapper.unmount())

describe('KpiSnapshots', () => {
  it('lists the years with their state and latest version', async () => {
    await render(KpiSnapshots, { recordsTarget })
    const rows = bodyRows()
    expect(rows.map((row) => row.slice(0, 4))).toEqual(['2026', '2025', '2024', '2023'])
    expect(rows[0]).toContain('Not ready')
    expect(link('2026-12-25').attributes('href')).toContain('from=2026-12-25')
    expect(rows[1]).toContain('Frozen, outdated')
    expect(rows[1]).toContain('by admin')
    expect(rows[2]).toContain('automatically')
    expect(rows[3]).toContain('Ready to freeze')
    expect(link('2025').attributes('href')).toContain('snapshot=2')
    expect(link('2023')).toBeUndefined()
    expect(wrapper.text()).not.toContain('Freeze')
  })

  it('offers to freeze only the years that can be frozen', async () => {
    await render(KpiSnapshots, { recordsTarget, canManage: true })
    expect(labelled('Freeze 2023').exists()).toBe(true)
    expect(labelled('Freeze new version of 2024').exists()).toBe(true)
    expect(labelled('Freeze 2026').exists()).toBe(false)
    await labelled('Freeze new version of 2025').trigger('click')
    const dialog = wrapper.findComponent(KpiSnapshotFreezeDialog)
    expect(dialog.props()).toMatchObject({ visible: true, year: 2025, currentVersion: 2 })
  })

  it('lists every version with its reason', async () => {
    await render(KpiSnapshots, { recordsTarget })
    await labelled('Versions of 2025').trigger('click')
    const versions = wrapper.findAll('.dialog li').map((li) => li.text())
    expect(versions[0]).toContain('Version 2')
    expect(versions[0]).toContain('Late certificates')
    expect(versions[1]).toContain('(superseded)')
    await link('Version 1').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.snapshot).toBe('1')
    expect(wrapper.find('.dialog').exists()).toBe(false)
  })
})

describe('KpiSnapshotFreezeDialog', () => {
  async function open(props) {
    await render(KpiSnapshotFreezeDialog, { visible: false, year: 2025, ...props })
    await wrapper.setProps({ visible: true })
  }

  it('freezes the first version without a reason', async () => {
    await open({})
    await button('Freeze').trigger('click')
    expect(freeze.mock.calls[0][0]).toEqual({ facilityId: 7, request: { year: 2025 } })
    freeze.mock.calls[0][1].onSuccess()
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })

  it('needs a reason for a new version, and shows why the server refuses', async () => {
    await open({ currentVersion: 2 })
    expect(wrapper.text()).toContain('Version 3')
    expect(button('Freeze').attributes('disabled')).toBeDefined()
    await wrapper.find('textarea').setValue('  Late certificates ')
    await button('Freeze').trigger('click')
    expect(freeze.mock.calls[0][0].request).toEqual({ year: 2025, reason: 'Late certificates' })
    failure.value = { status: 409, message: 'Computation is running' }
    await flushPromises()
    expect(wrapper.text()).toContain('Computation is running')
  })
})

describe('KpiSnapshotDetail', () => {
  it('shows the frozen results, without links into the data of today', async () => {
    await render(KpiSnapshotDetail, { snapshotId: 2 })
    const results = wrapper.findComponent(KpiResults)
    expect(results.props('result')).toStrictEqual(contents.value[2].window)
    expect(results.find('a').exists()).toBe(false)
    expect(wrapper.text()).toContain('Reason: Late certificates')
    expect(wrapper.text()).toContain('changed after this version was frozen')
  })

  it('leads from a superseded version to the latest one', async () => {
    await render(KpiSnapshotDetail, { snapshotId: 1 })
    expect(link('open version 2').attributes('href')).toContain('snapshot=2')
    expect(wrapper.text()).not.toContain('changed after this version was frozen')
  })

  it('saves the file as the server sends it', async () => {
    await render(KpiSnapshotDetail, { snapshotId: 2 })
    await button('Download JSON').trigger('click')
    expect(download.mock.calls[0][0]).toEqual({ facilityId: 7, id: 2 })
    const blob = new Blob(['{}'])
    download.mock.calls[0][1].onSuccess(blob)
    expect(downloadBlob).toHaveBeenCalledWith('kpi-snapshot-7-2025-v2.json', blob)
  })

  it('compares with the current data under the definition set of the snapshot', async () => {
    await render(KpiSnapshotDetail, { snapshotId: 2, comparedWith: 'current' })
    expect(askedWindow()).toEqual({
      id: 7,
      range: { from: '2025-01-01', to: '2025-12-31', definitionSet: 'EED-2026' },
    })
    expect(wrapper.text()).toContain('No differences.')
    await wrapper.find('input[type="checkbox"]').setValue(true)
    expect(bodyRows().some((row) => row.includes('PUE'))).toBe(true)
  })

  it('compares with another version of the year', async () => {
    await render(KpiSnapshotDetail, { snapshotId: 2, comparedWith: 1 })
    expect(askedWindow().id).toBeNull()
    expect(bodyRows()[0]).toContain('2025-01-01 – 2025-11-30')
    const select = wrapper.findComponent({ name: 'Select' })
    expect(select.props('options').map((option) => option.label)).toEqual([
      'Current data',
      'Version 1',
    ])
    select.vm.$emit('update:modelValue', 'current')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ snapshot: '2', compare: 'current' })
  })

  it('says why the current data has no KPIs', async () => {
    currentError.value = { status: 409, message: 'Facility is in design' }
    await render(KpiSnapshotDetail, { snapshotId: 2, comparedWith: 'current' })
    expect(wrapper.text()).toContain('Facility is in design')
  })
})
