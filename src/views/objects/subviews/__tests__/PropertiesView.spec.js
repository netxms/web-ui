import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import PrimeVue from 'primevue/config'

const OBJECT = { id: 292, name: 'SNMP Nodes', class: 'Container', inheritAccessRights: true }
let current = OBJECT
const documentRef = ref(null)
const errorRef = ref(null)

const updateProperties = vi.fn()
const updateGroup = vi.fn()
const updatePolling = vi.fn()
const confirmRequire = vi.fn()

let sectionMounts = 0
const SectionStub = {
  name: 'SectionStub',
  props: ['draft'],
  mounted: () => sectionMounts++,
  render: () => null,
}
// One import function per section, as in the registry.
const loadSection = () => Promise.resolve(SectionStub)

vi.mock('@/queries/useObjectQueries', () => {
  const mutation = () => ({ mutateAsync: vi.fn() })
  return {
    useObject: () => ({
      data: documentRef,
      isError: computed(() => errorRef.value != null),
      error: errorRef,
      refetch: vi.fn(),
    }),
    useObjectAgentConfig: () => ({ data: ref(null) }),
    useObjectSnmpConfig: () => ({ data: ref(null) }),
    useUpdateObjectProperties: () => ({ mutateAsync: updateProperties }),
    useUpdateObjectLocation: mutation,
    useUpdateObjectStatusCalculation: mutation,
    useUpdateObjectCustomAttribute: mutation,
    useDeleteObjectCustomAttribute: mutation,
    useUpdateObjectResponsibleUser: mutation,
    useDeleteObjectResponsibleUser: mutation,
    useUpdateObjectDashboards: mutation,
    useUpdateObjectTrustedObjects: mutation,
    useUpdateObjectAccessRights: mutation,
    useUpdateObjectPolling: () => ({ mutateAsync: updatePolling }),
    useUpdateObjectAutoBind: mutation,
    useUpdateObjectAgentConfig: mutation,
    useUpdateObjectSnmpConfig: mutation,
    useUpdateObjectPhysicalPlacement: mutation,
    useCreateObjectUrl: mutation,
    useUpdateObjectUrl: mutation,
    useDeleteObjectUrl: mutation,
  }
})
vi.mock('@/queries/useDataCenterQueries', () => ({
  useUpdateDataCenterGroup: () => ({ mutateAsync: updateGroup }),
}))
vi.mock('@/queries/useDashboardQueries', () => ({
  useDashboard: () => ({ data: ref(null) }),
  useSaveDashboard: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('@/api/demoDashboardStorage', () => ({ isDemoDashboardId: () => false }))
vi.mock('@/queries/useServerQueries', () => ({ useZoningEnabled: () => ref(true) }))
vi.mock('@/config/propertySections', () => ({
  getSectionsForClass: () => [
    { id: 'general', label: 'General', component: loadSection },
  ],
}))
vi.mock('@/composables/useUnsavedChangesGuard', () => ({ useUnsavedChangesGuard: () => {} }))
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: confirmRequire }) }))

const PropertiesView = (await import('../PropertiesView.vue')).default

/** `document` is what the object query holds; null while it loads. */
async function mountView(props = {}, { document = current } = {}) {
  documentRef.value = document
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
  })
  router.push('/infrastructure/292/properties')
  await router.isReady()
  const wrapper = mount(PropertiesView, {
    props: { object: current, ...props },
    global: {
      plugins: [PrimeVue, router],
      stubs: { PropertiesSectionNav: true, QueryErrorState: true },
    },
  })
  await flushPromises()
  return wrapper
}

const footerLabels = (wrapper) =>
  wrapper.findAll('.footer-actions button').map((button) => button.text())

const button = (wrapper, label) =>
  wrapper.findAll('.footer-actions button').find((b) => b.text() === label)

async function edit(wrapper, changes) {
  Object.assign(wrapper.findComponent(SectionStub).props('draft'), changes)
  await flushPromises()
}

beforeEach(() => {
  current = OBJECT
  sectionMounts = 0
  errorRef.value = null
  updateProperties.mockReset()
  updateGroup.mockReset()
  updatePolling.mockReset()
  confirmRequire.mockReset()
})

describe('PropertiesView footer', () => {
  it('offers Discard and Save where the host cannot close it', async () => {
    const wrapper = await mountView()
    expect(footerLabels(wrapper)).toEqual(['Discard', 'Save'])
  })

  it('offers Discard, Apply and Save & Close where the host can close it', async () => {
    const wrapper = await mountView({ closable: true })
    expect(footerLabels(wrapper)).toEqual(['Discard', 'Apply', 'Save & Close'])
  })

  it('Apply saves and stays open', async () => {
    const wrapper = await mountView({ closable: true })
    await edit(wrapper, { alias: 'test' })

    await button(wrapper, 'Apply').trigger('click')
    await flushPromises()

    expect(updateProperties).toHaveBeenCalledOnce()
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('Save & Close closes once the save succeeds', async () => {
    const wrapper = await mountView({ closable: true })
    await edit(wrapper, { alias: 'test' })

    await button(wrapper, 'Save & Close').trigger('click')
    await flushPromises()

    expect(updateProperties).toHaveBeenCalledWith({
      id: 292,
      payload: expect.objectContaining({ alias: 'test' }),
    })
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('Save & Close stays open with the error when the save fails', async () => {
    updateProperties.mockRejectedValue(new Error('Access denied'))
    const wrapper = await mountView({ closable: true })
    await edit(wrapper, { alias: 'test' })

    await button(wrapper, 'Save & Close').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.find('.save-error').text()).toBe('Access denied')
  })

  it('Save & Close stays open when the empty access list warning is declined', async () => {
    confirmRequire.mockImplementation((options) => options.reject())
    const wrapper = await mountView({ closable: true })
    await edit(wrapper, { inheritAccessRights: false, accessList: [] })

    await button(wrapper, 'Save & Close').trigger('click')
    await flushPromises()

    expect(confirmRequire).toHaveBeenCalledOnce()
    expect(updateProperties).not.toHaveBeenCalled()
    expect(wrapper.emitted('close')).toBeUndefined()
  })
})

describe('PropertiesView data center groups', () => {
  it('sends a changed property group through its own PATCH, changed fields only', async () => {
    current = {
      id: 2090000001,
      name: 'DC-Alpha Site',
      class: 'Facility',
      inheritAccessRights: true,
      facility: { settlementLag: 5, providerId: 'eed' },
    }
    const wrapper = await mountView()
    const draft = wrapper.findComponent(SectionStub).props('draft')
    draft.facility.providerId = '  '
    await flushPromises()

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()

    expect(updateGroup).toHaveBeenCalledWith({
      id: 2090000001,
      group: 'facility',
      payload: { providerId: null },
    })
  })

  it('puts a rack cabinet change on the object PATCH', async () => {
    current = { id: 2090000101, name: 'A01', class: 'Rack', width: 600, depth: 1200 }
    const wrapper = await mountView()
    await edit(wrapper, { depth: 1070 })

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()

    const { payload } = updateProperties.mock.calls[0][0]
    expect(payload.depth).toBe(1070)
    expect(payload).not.toHaveProperty('width')
    expect(updateGroup).not.toHaveBeenCalled()
  })
})

describe('PropertiesView wireless domain zone', () => {
  beforeEach(() => {
    current = { id: 532, name: 'Campus WLAN', class: 'WirelessDomain', zoneUIN: -1 }
  })

  it('puts a changed zone on the object PATCH', async () => {
    const wrapper = await mountView()
    await edit(wrapper, { zoneUIN: 100 })

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()
    expect(updateProperties.mock.calls[0][0].payload.zoneUIN).toBe(100)
  })

  it('leaves an unchanged zone out', async () => {
    const wrapper = await mountView()
    await edit(wrapper, { alias: 'wlan' })

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()
    expect(updateProperties.mock.calls[0][0].payload).not.toHaveProperty('zoneUIN')
  })
})

describe('PropertiesView time zone', () => {
  const save = async (changes) => {
    current = { ...OBJECT, ownTimeZone: 'Europe/Riga' }
    const wrapper = await mountView()
    await edit(wrapper, changes)
    await button(wrapper, 'Save').trigger('click')
    await flushPromises()
    return updateProperties.mock.calls[0][0].payload
  }

  it('puts a changed zone on the object PATCH, null when cleared', async () => {
    expect((await save({ ownTimeZone: 'Asia/Tokyo' })).timeZone).toBe('Asia/Tokyo')
    updateProperties.mockReset()
    expect((await save({ ownTimeZone: '' })).timeZone).toBeNull()
  })

  it('leaves an unchanged zone out', async () => {
    expect(await save({ alias: 'nodes' })).not.toHaveProperty('timeZone')
  })
})

describe('PropertiesView node communication', () => {
  const NODE = {
    id: 501,
    name: 'gw-01',
    class: 'Node',
    inheritAccessRights: true,
    primaryName: '10.0.0.1',
    externalGateway: false,
    ssh: { port: 22, proxy: 0, keyId: 0, login: 'netxms', password: '' },
  }

  it('puts changed protocol settings on the object PATCH', async () => {
    current = NODE
    const wrapper = await mountView()
    wrapper.findComponent(SectionStub).props('draft').ssh.port = 2222
    await flushPromises()

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()

    expect(updateProperties).toHaveBeenCalledOnce()
    expect(updateProperties.mock.calls[0][0].payload.ssh).toEqual({ port: 2222 })
  })

  it('sends a new primary host name after the external gateway flag', async () => {
    current = NODE
    const wrapper = await mountView()
    await edit(wrapper, { externalGateway: true, primaryName: ' 10.0.0.9 ' })

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()

    expect(updateProperties).toHaveBeenCalledTimes(2)
    const [first, second] = updateProperties.mock.calls.map(([call]) => call.payload)
    expect(first.externalGateway).toBe(true)
    expect(first).not.toHaveProperty('primaryName')
    expect(second).toEqual({ primaryName: '10.0.0.9' })
  })

  it('refuses an invalid host name before anything is sent', async () => {
    current = NODE
    const wrapper = await mountView()
    await edit(wrapper, { primaryName: 'not a host', alias: 'x' })

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()

    expect(updateProperties).not.toHaveBeenCalled()
    expect(wrapper.find('.save-error').text()).toContain('not a valid host name')
  })
})

describe('PropertiesView before the document loads', () => {
  const SUMMARY = { id: 902, name: 'Disks', class: 'BusinessServiceProto' }
  const DOCUMENT = {
    ...SUMMARY,
    objectStatusThreshold: 0,
    dciStatusThreshold: 0,
    instanceDiscovery: { method: 1, source: 0, data: '', filter: '' },
  }

  it('shows no section on the tree row, then edits a copy of the document', async () => {
    const wrapper = await mountView({ object: SUMMARY }, { document: null })
    expect(wrapper.findComponent(SectionStub).exists()).toBe(false)
    expect(wrapper.find('.section-loading').exists()).toBe(true)

    documentRef.value = DOCUMENT
    await flushPromises()
    expect(wrapper.findComponent(SectionStub).props('draft').instanceDiscovery).toEqual(
      DOCUMENT.instanceDiscovery,
    )
  })
})

describe('PropertiesView when the object is re-read', () => {
  it('keeps the section mounted and the edit in progress', async () => {
    const wrapper = await mountView()
    await edit(wrapper, { alias: 'draft' })
    expect(sectionMounts).toBe(1)

    documentRef.value = { ...OBJECT, status: 2 }
    await flushPromises()

    expect(sectionMounts).toBe(1)
    expect(wrapper.findComponent(SectionStub).props('draft').alias).toBe('draft')
  })
})

describe('PropertiesView when the object is deleted while open', () => {
  it('keeps the section, says why, and saves nothing', async () => {
    const wrapper = await mountView()
    await edit(wrapper, { alias: 'draft' })

    errorRef.value = { status: 404, message: 'Object not found' }
    await flushPromises()

    expect(wrapper.findComponent(SectionStub).props('draft').alias).toBe('draft')
    expect(wrapper.find('.footer-status').text()).toContain(
      'This object was deleted. Changes cannot be saved.',
    )
    expect(wrapper.findComponent({ name: 'QueryErrorState' }).exists()).toBe(false)
    expect(button(wrapper, 'Save').attributes('disabled')).toBeDefined()
  })

  it('still reports any other failure to refresh', async () => {
    const wrapper = await mountView()
    errorRef.value = { status: 500, message: 'Internal error' }
    await flushPromises()

    expect(wrapper.findComponent({ name: 'QueryErrorState' }).exists()).toBe(true)
    expect(wrapper.find('.footer-status').text()).not.toContain('Changes cannot be saved')
  })
})

describe('PropertiesView polling', () => {
  it("puts a business service's poll switches on the object PATCH only", async () => {
    current = {
      id: 7001,
      name: 'Web shop',
      class: 'BusinessService',
      objectStatusThreshold: 0,
      dciStatusThreshold: 0,
      polling: { flags: { disableStatusPoll: false, disableConfigurationPoll: false } },
    }
    const wrapper = await mountView()
    wrapper.findComponent(SectionStub).props('draft').polling.flags.disableConfigurationPoll = true
    await flushPromises()

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()

    expect(updateProperties.mock.calls[0][0].payload.polling).toEqual({
      flags: { disableConfigurationPoll: true },
    })
    expect(updatePolling).not.toHaveBeenCalled()
    expect(wrapper.find('.save-error').exists()).toBe(false)
  })

  it("puts a sensor's poll switches on the object PATCH, not the node polling group", async () => {
    current = {
      id: 530,
      name: 'Temp probe',
      class: 'Sensor',
      polling: { flags: { disableStatusPoll: false, disableConfigurationPoll: false } },
    }
    const wrapper = await mountView()
    wrapper.findComponent(SectionStub).props('draft').polling.flags.disableStatusPoll = true
    await flushPromises()

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()

    expect(updateProperties.mock.calls[0][0].payload.polling).toEqual({
      flags: { disableStatusPoll: true },
    })
    expect(updatePolling).not.toHaveBeenCalled()
  })

  it("sends a node's polling group through its own PATCH", async () => {
    current = {
      id: 501,
      name: 'gw-01',
      class: 'Node',
      inheritAccessRights: true,
      polling: { pollerNode: 0, requiredPollCount: 0, flags: { disableSNMP: false } },
    }
    const wrapper = await mountView()
    wrapper.findComponent(SectionStub).props('draft').polling.flags.disableSNMP = true
    await flushPromises()

    await button(wrapper, 'Save').trigger('click')
    await flushPromises()

    expect(updatePolling).toHaveBeenCalledWith({
      id: 501,
      payload: { pollerNode: 0, requiredPollCount: 0, flags: { disableSNMP: true } },
    })
  })
})
