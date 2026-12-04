import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ConfirmMessage from '../ConfirmMessage.vue'

describe('ConfirmMessage', () => {
  it('shows a plain message with its icon in a badge', () => {
    const wrapper = mount(ConfirmMessage, {
      props: { options: { message: 'Delete "x"?', icon: 'pi pi-exclamation-triangle' } },
    })
    expect(wrapper.find('.confirm-message__lead').text()).toBe('Delete "x"?')
    expect(wrapper.find('.confirm-message__badge span').classes()).toContain(
      'pi-exclamation-triangle',
    )
    expect(wrapper.find('.confirm-message__quote').exists()).toBe(false)
    expect(wrapper.find('ul').exists()).toBe(false)
  })

  it.each([
    [{ acceptProps: { severity: 'danger' } }, 'danger'],
    [{ acceptClass: 'p-button-danger' }, 'danger'],
    [{}, 'warn'],
    [{ icon: 'pi pi-question-circle' }, 'info'],
  ])('colors the badge for %o as %s', (extra, tone) => {
    const wrapper = mount(ConfirmMessage, {
      props: { options: { message: 'Go?', icon: 'pi pi-exclamation-triangle', ...extra } },
    })
    expect(wrapper.find('.confirm-message__badge').classes()).toContain(
      `confirm-message__badge--${tone}`,
    )
  })

  it('shows the subject on its own line and the details as a list', () => {
    const wrapper = mount(ConfirmMessage, {
      props: {
        options: { message: 'Start a new baseline for', subject: 'CPU', details: ['One', 'Two'] },
      },
    })
    expect(wrapper.find('.confirm-message__quote').text()).toBe('CPU')
    expect(wrapper.findAll('li').map((li) => li.text())).toEqual(['One', 'Two'])
    expect(wrapper.find('.confirm-message__badge').exists()).toBe(false)
  })

  it('drops the warning icon for a subject and shows the subject object icon', () => {
    const wrapper = mount(ConfirmMessage, {
      props: {
        options: {
          message: 'Delete object',
          icon: 'pi pi-exclamation-triangle',
          subject: 'test-2',
          subjectObject: { class: 'Node', category: 0 },
        },
      },
    })
    expect(wrapper.find('.confirm-message__badge').exists()).toBe(false)
    expect(wrapper.find('.confirm-message__quote-icon').exists()).toBe(true)
    expect(wrapper.find('.confirm-message__quote').text()).toBe('test-2')
  })

  it('shows the other end of a two-object action in its own quote after the relation', () => {
    const wrapper = mount(ConfirmMessage, {
      props: {
        options: {
          message: 'Unlink asset',
          icon: 'pi pi-exclamation-triangle',
          subject: 'spare-ssd',
          relation: 'from',
          related: 'web-01',
          relatedObject: { class: 'Node', category: 0 },
        },
      },
    })
    expect(wrapper.findAll('.confirm-message__quote').map((q) => q.text())).toEqual([
      'spare-ssd',
      'web-01',
    ])
    expect(wrapper.find('.confirm-message__relation').text()).toBe('from')
    expect(wrapper.findAll('.confirm-message__quote-icon')).toHaveLength(1)
    expect(wrapper.find('.confirm-message__badge').exists()).toBe(false)
  })
})
