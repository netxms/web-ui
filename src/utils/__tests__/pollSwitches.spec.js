// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { pollSwitchesPatch } from '@/utils/pollSwitches'

const SENSOR = {
  class: 'Sensor',
  polling: { flags: { disableStatusPoll: false, disableConfigurationPoll: false } },
}

const clone = (value) => JSON.parse(JSON.stringify(value))

describe('pollSwitchesPatch', () => {
  it('sends nothing when nothing changed', () => {
    expect(pollSwitchesPatch(clone(SENSOR), SENSOR)).toEqual({})
  })

  it('sends only the switch that changed, as the object PATCH takes it', () => {
    const draft = clone(SENSOR)
    draft.polling.flags.disableConfigurationPoll = true
    expect(pollSwitchesPatch(draft, SENSOR)).toEqual({
      polling: { flags: { disableConfigurationPoll: true } },
    })
  })

  it('never sends a switch the object does not have', () => {
    const ap = { class: 'AccessPoint', polling: { flags: { disableConfigurationPoll: false } } }
    const draft = clone(ap)
    draft.polling.flags.disableStatusPoll = true
    expect(pollSwitchesPatch(draft, ap)).toEqual({})
  })
})
