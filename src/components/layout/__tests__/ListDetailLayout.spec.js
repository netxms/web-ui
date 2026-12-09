import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ListDetailLayout from '@/components/layout/ListDetailLayout.vue'

// Which pane shows at a width is CSS (a container query), checked by e2e/listDetailLayout.spec.js.
function mountLayout(props = {}) {
  return mount(ListDetailLayout, {
    props,
    slots: { list: '<p id="list">list</p>', detail: '<p id="detail">detail</p>' },
  })
}

describe('ListDetailLayout', () => {
  it('keeps both panes mounted, so the list keeps its filter and scroll', () => {
    const wrapper = mountLayout({ detailOpen: true })

    expect(wrapper.find('.list-detail__list #list').exists()).toBe(true)
    expect(wrapper.find('.list-detail__detail #detail').exists()).toBe(true)
  })

  it('marks an open detail for the narrow layout', async () => {
    const wrapper = mountLayout()
    const panes = wrapper.find('.list-detail__panes')
    expect(panes.classes()).not.toContain('list-detail__panes--open')

    await wrapper.setProps({ detailOpen: true })

    expect(panes.classes()).toContain('list-detail__panes--open')
  })

  it('adds a Back bar only with a label and an open item', async () => {
    const wrapper = mountLayout({ backLabel: 'All scripts' })
    expect(wrapper.find('.list-detail__back').exists()).toBe(false)

    await wrapper.setProps({ detailOpen: true })
    const back = wrapper.find('.list-detail__back button')
    expect(back.text()).toBe('All scripts')

    await back.trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  it('has no Back bar without a label', () => {
    const wrapper = mountLayout({ detailOpen: true })

    expect(wrapper.find('.list-detail__back').exists()).toBe(false)
  })

  it('gives the list the width it is asked for', () => {
    const wrapper = mountLayout({ listWidth: '440px' })

    expect(wrapper.find('.list-detail__list').attributes('style')).toContain('width: 440px')
  })
})
