import { describe, expect, it } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import DatePicker from 'primevue/datepicker'
import Select from 'primevue/select'
import KpiPeriodSelect from '../KpiPeriodSelect.vue'

const last = (wrapper) => wrapper.emitted('update:modelValue')?.at(-1)[0]

describe('KpiPeriodSelect', () => {
  it('emits a preset, and starts a custom period with usable days', async () => {
    const wrapper = shallowMount(KpiPeriodSelect, {
      props: { modelValue: { preset: 'currentYear' } },
    })
    const select = wrapper.findComponent(Select)
    await select.vm.$emit('update:modelValue', 'previousYear')
    expect(last(wrapper)).toEqual({ preset: 'previousYear' })
    await select.vm.$emit('update:modelValue', 'custom')
    expect(last(wrapper).from).toMatch(/^\d{4}-01-01$/)
    expect(wrapper.findAllComponents(DatePicker)).toHaveLength(2)
  })

  it('holds back a reversed period', async () => {
    const wrapper = shallowMount(KpiPeriodSelect, {
      props: { modelValue: { preset: 'custom', from: '2026-03-01', to: '2026-03-31' } },
    })
    const [from] = wrapper.findAllComponents(DatePicker)
    await from.vm.$emit('update:modelValue', new Date(2026, 3, 1))
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    await from.vm.$emit('update:modelValue', new Date(2026, 2, 5))
    expect(last(wrapper)).toEqual({ preset: 'custom', from: '2026-03-05', to: '2026-03-31' })
  })
})
