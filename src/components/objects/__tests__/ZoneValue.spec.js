import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { h } from 'vue'
import ZoneValue from '../ZoneValue.vue'

const AppLinkStub = {
  props: ['to'],
  setup:
    (props, { slots }) =>
    () =>
      h('a', { 'data-to': JSON.stringify(props.to) }, slots.default()),
}

const DMZ = { id: 520, class: 'Zone', uin: 100, name: 'DMZ' }

/** In the row's `dd`, as Overview has it: the value is a fragment, its text spans several nodes. */
function mountValue(value) {
  return mount(() => h('dd', [h(ZoneValue, { value })]), {
    global: { stubs: { AppLink: AppLinkStub } },
  })
}

describe('ZoneValue', () => {
  it('links the zone by name, its UIN after it', () => {
    const wrapper = mountValue({ uin: 100, zone: DMZ })
    expect(wrapper.text()).toBe('DMZ (100)')
    const link = wrapper.get('a')
    expect(link.text()).toBe('DMZ')
    expect(JSON.parse(link.attributes('data-to')).params.objectId).toBe(520)
    expect(wrapper.get('.zone-uin').text()).toBe('(100)')
  })

  it('keeps the text that follows the zone', () => {
    const wrapper = mountValue({
      uin: 100,
      zone: DMZ,
      after: ', inherited from wireless controller',
    })
    expect(wrapper.text()).toBe('DMZ (100), inherited from wireless controller')
  })

  it('shows the bare UIN of a zone it cannot name, with no link', () => {
    const wrapper = mountValue({ uin: 7, zone: null })
    expect(wrapper.text()).toBe('7')
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('shows text alone where no zone applies', () => {
    const wrapper = mountValue({ text: 'Inherited from wireless controller' })
    expect(wrapper.text()).toBe('Inherited from wireless controller')
    expect(wrapper.find('a').exists()).toBe(false)
  })
})
