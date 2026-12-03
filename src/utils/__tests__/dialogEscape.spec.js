import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import Dialog from 'primevue/dialog'
import { closeOnlyTopDialogOnEscape } from '../dialogEscape'

closeOnlyTopDialogOnEscape()

/** A dialog with a second one opened from it, as a picker opens a query or an object picker. */
const Nested = defineComponent({
  setup() {
    const outer = ref(true)
    const inner = ref(false)
    return () =>
      h(
        Dialog,
        {
          visible: outer.value,
          modal: true,
          header: 'Outer',
          'onUpdate:visible': (v) => (outer.value = v),
        },
        () => [
          h('button', { class: 'open-inner', onClick: () => (inner.value = true) }, 'Open'),
          h(Dialog, {
            visible: inner.value,
            modal: true,
            header: 'Inner',
            'onUpdate:visible': (v) => (inner.value = v),
          }),
          h('span', { class: 'state' }, `${outer.value}:${inner.value}`),
        ],
      )
  },
})

let wrapper

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

const pressEscape = () =>
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
  )
/** The open state the parent holds, reported by the probe while the outer dialog is mounted. */
const state = () => document.querySelector('.state')?.textContent ?? 'closed'
const settle = async () => {
  for (let i = 0; i < 4; i++) await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 50))
}

describe('closeOnlyTopDialogOnEscape', () => {
  it('closes only the dialog on top', async () => {
    wrapper = mount(Nested, {
      attachTo: document.body,
      global: { plugins: [PrimeVue], stubs: { transition: false } },
    })
    await settle()
    document.querySelector('.open-inner').click()
    await settle()
    expect(state()).toBe('true:true')

    pressEscape()
    await settle()
    expect(state()).toBe('true:false')
  })

  it('still closes a lone dialog', async () => {
    wrapper = mount(Nested, {
      attachTo: document.body,
      global: { plugins: [PrimeVue], stubs: { transition: false } },
    })
    await settle()
    pressEscape()
    await settle()
    expect(state()).not.toBe('true:false')
    expect(state()).not.toBe('true:true')
  })
})
