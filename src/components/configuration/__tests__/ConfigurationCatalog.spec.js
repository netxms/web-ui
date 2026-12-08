import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createWebHistory } from 'vue-router'
import PrimeVue from 'primevue/config'
import Tooltip from 'primevue/tooltip'
import SmartFilterInput from '@/components/common/SmartFilterInput.vue'
import ConfigurationCatalog from '@/components/configuration/ConfigurationCatalog.vue'
import ConfigurationSidebar from '@/components/configuration/ConfigurationSidebar.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/configuration', name: 'configuration-overview', component: { template: '<div />' } },
    {
      path: '/configuration/:sectionId/:entityId?',
      name: 'configuration',
      component: { template: '<div />' },
    },
  ],
})

const groups = [
  {
    label: 'System',
    items: [
      {
        id: 'server-config',
        label: 'Server Configuration',
        description: 'Server configuration variables, grouped by area.',
        icon: 'pi pi-sliders-h',
      },
      {
        id: 'users-groups',
        label: 'Users & Groups',
        description: 'Accounts, groups and their system rights.',
        icon: 'pi pi-users',
      },
    ],
  },
  {
    label: 'Network',
    items: [
      {
        id: 'network-credentials',
        label: 'Network Credentials',
        description: 'SNMP and SSH credentials, agent secrets and ports the server tries, by zone.',
        icon: 'pi pi-id-card',
        planned: true,
      },
    ],
  },
]

const hidden = [{ id: 'ssh-keys', label: 'SSH Keys', requiredRight: 'sshKeyConfiguration' }]

const globalOptions = { plugins: [router, PrimeVue], directives: { tooltip: Tooltip } }

beforeEach(async () => {
  await router.replace('/configuration')
  await router.isReady()
})

describe('ConfigurationCatalog', () => {
  async function mountCatalog(props = {}) {
    const wrapper = mount(ConfigurationCatalog, {
      props: { groups, hidden, ...props },
      global: globalOptions,
    })
    await flushPromises()
    return wrapper
  }

  it('renders one card per section, grouped, with its description', async () => {
    const wrapper = await mountCatalog()
    expect(wrapper.findAll('.catalog-card')).toHaveLength(3)
    expect(wrapper.findAll('.family-title').map((n) => n.text())).toEqual(['System', 'Network'])
    expect(wrapper.text()).toContain('Accounts, groups and their system rights.')
  })

  it('makes every card a real anchor, so ctrl+click opens a new tab', async () => {
    const wrapper = await mountCatalog()
    const hrefs = wrapper.findAll('.catalog-card').map((card) => card.attributes('href'))
    expect(hrefs).toEqual([
      '/configuration/server-config',
      '/configuration/users-groups',
      '/configuration/network-credentials',
    ])
  })

  it('marks sections that are not built yet', async () => {
    const wrapper = await mountCatalog()
    const planned = wrapper.findAll('.catalog-card--planned')
    expect(planned).toHaveLength(1)
    expect(planned[0].text()).toContain('Planned')
  })

  it('searches labels and descriptions', async () => {
    const wrapper = await mountCatalog()
    wrapper.findComponent(SmartFilterInput).vm.$emit('update:modelValue', {
      text: 'variables',
      tokens: [],
    })
    await flushPromises()

    expect(wrapper.findAll('.catalog-card').map((card) => card.text())).toEqual([
      expect.stringContaining('Server Configuration'),
    ])
  })

  it('says why a search finds nothing', async () => {
    const wrapper = await mountCatalog()
    wrapper.findComponent(SmartFilterInput).vm.$emit('update:modelValue', {
      text: 'no such thing',
      tokens: [],
    })
    await flushPromises()

    expect(wrapper.text()).toContain('No sections match your search')
  })

  it('counts the sections hidden by permissions', async () => {
    const wrapper = await mountCatalog()
    expect(wrapper.text()).toContain('1 section hidden by your permissions')
  })
})

describe('ConfigurationSidebar', () => {
  async function mountSidebar(props = {}) {
    const wrapper = mount(ConfigurationSidebar, {
      props: { groups, hidden, activeSection: 'users-groups', ...props },
      global: globalOptions,
    })
    await flushPromises()
    return wrapper
  }

  it('lists every section and marks the open one', async () => {
    const wrapper = await mountSidebar()
    expect(wrapper.findAll('.menu-item')).toHaveLength(3)
    expect(wrapper.find('.menu-item.active').text()).toBe('Users & Groups')
  })

  it('opens a section on a plain click', async () => {
    const wrapper = await mountSidebar()
    await wrapper.findAll('.menu-item')[0].trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params.sectionId).toBe('server-config')
  })

  it('links back to the overview from the header', async () => {
    await router.replace('/configuration/users-groups')
    const wrapper = await mountSidebar()
    const link = wrapper.find('.sidebar-header a')
    expect(link.attributes('href')).toBe('/configuration')

    await link.trigger('click', { button: 0 })
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('configuration-overview')
  })
})
