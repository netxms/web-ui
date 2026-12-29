import { describe, it, expect, vi } from 'vitest'
import { computed, reactive, toValue } from 'vue'
import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import AutoComplete from 'primevue/autocomplete'
import { adaptObject } from '@/api/objectAdapters'

window.matchMedia =
  window.matchMedia ??
  (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))

const PARENTS = { 7: { id: 7, name: 'Office' } }

vi.mock('@/queries/useObjectQueries', () => ({
  useObject: (id) => ({ data: computed(() => PARENTS[toValue(id)]) }),
}))

const GeneralSection = (await import('../GeneralSection.vue')).default

function mountSection(raw) {
  const object = adaptObject({ id: 1, class: 'Container', name: 'c', ...raw })
  const draft = reactive(JSON.parse(JSON.stringify(object)))
  const wrapper = mount(GeneralSection, {
    props: { draft, object, sectionId: 'general', sectionLabel: 'General' },
    global: {
      plugins: [PrimeVue],
      stubs: { CategoryPickerButton: true, MarkdownCommentEditor: true },
    },
  })
  return { wrapper, draft, field: wrapper.findComponent(AutoComplete) }
}

describe('GeneralSection time zone', () => {
  it("edits the object's own zone", async () => {
    const { wrapper, draft, field } = mountSection({ timeZone: 'Europe/Riga', timeZoneSource: 0 })
    const input = field.find('input')
    expect(input.element.value).toBe('Europe/Riga')
    expect(wrapper.text()).toContain('Empty value inherits the time zone from parent objects')

    await input.setValue('Asia/Tokyo')
    expect(draft.ownTimeZone).toBe('Asia/Tokyo')
  })

  it('leaves the field empty for an inherited zone and names its source', () => {
    const { wrapper, field } = mountSection({ timeZone: 'Europe/Riga', timeZoneSource: 7 })
    const input = field.find('input')
    expect(input.element.value).toBe('')
    const hint = wrapper.find(`#${CSS.escape(input.attributes('aria-describedby'))}`)
    expect(hint.text()).toBe('Inherited from Office: Europe/Riga')
  })

  it('names only the zone when its source cannot be read', () => {
    const { wrapper } = mountSection({ timeZone: 'Europe/Riga', timeZoneSource: 8 })
    expect(wrapper.text()).toContain('Inherited: Europe/Riga')
  })

  it('suggests matching zones', async () => {
    const { field } = mountSection({ timeZone: null, timeZoneSource: 0 })
    await field.vm.$emit('complete', { query: 'riga' })
    expect(field.props('suggestions')).toEqual(['Europe/Riga'])
  })

  it('has no field when the server does not report time zones', () => {
    expect(mountSection({}).field.exists()).toBe(false)
  })
})
