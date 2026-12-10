import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import IdentifierText from '../IdentifierText.vue'

const segments = (value) =>
  mount(IdentifierText, { props: { value } })
    .findAll('.identifier-text__segment')
    .map((s) => s.text())

describe('IdentifierText', () => {
  it('breaks a host name only after its dots', () => {
    expect(segments('web-01.dc-alpha.example.com')).toEqual([
      'web-01.',
      'dc-alpha.',
      'example.',
      'com',
    ])
  })

  it('breaks after an @ as well', () => {
    expect(segments('admin@mail.example.com')).toEqual(['admin@', 'mail.', 'example.', 'com'])
  })

  it('keeps a value without dots whole', () => {
    expect(segments('core-sw-1')).toEqual(['core-sw-1'])
  })

  it('reads as the whole value', () => {
    expect(mount(IdentifierText, { props: { value: '.1.3.6.1.4' } }).text()).toBe('.1.3.6.1.4')
  })
})
