// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { businessServicePatch } from '@/utils/businessServiceProperties'

const SERVICE = {
  class: 'BusinessService',
  objectStatusThreshold: 0,
  dciStatusThreshold: 2,
  polling: { flags: { disableStatusPoll: false, disableConfigurationPoll: false } },
}

const PROTOTYPE = {
  class: 'BusinessServiceProto',
  objectStatusThreshold: 0,
  dciStatusThreshold: 0,
  instanceDiscovery: { method: 1, source: 0, data: 'FileSystem.MountPoints', filter: '' },
}

const clone = (value) => JSON.parse(JSON.stringify(value))

describe('businessServicePatch', () => {
  it('sends nothing when nothing changed', () => {
    expect(businessServicePatch(clone(SERVICE), SERVICE)).toEqual({})
    expect(businessServicePatch(clone(PROTOTYPE), PROTOTYPE)).toEqual({})
  })

  it('sends a changed threshold and only the poll switch that changed', () => {
    const draft = clone(SERVICE)
    draft.objectStatusThreshold = 4
    draft.polling.flags.disableConfigurationPoll = true
    expect(businessServicePatch(draft, SERVICE)).toEqual({
      objectStatusThreshold: 4,
      polling: { flags: { disableConfigurationPoll: true } },
    })
  })

  it("sends a prototype's instance discovery fields under the server's names", () => {
    const draft = clone(PROTOTYPE)
    draft.instanceDiscovery = { method: 5, source: 100, data: 'ListDisks', filter: 'return true;' }
    expect(businessServicePatch(draft, PROTOTYPE)).toEqual({
      instanceDiscoveryMethod: 5,
      instanceSource: 100,
      instanceDiscoveryData: 'ListDisks',
      instanceDiscoveryFilter: 'return true;',
    })
  })

  it('clears an emptied filter with null', () => {
    const orig = { ...PROTOTYPE, instanceDiscovery: { ...PROTOTYPE.instanceDiscovery, filter: 'x' } }
    const draft = clone(orig)
    draft.instanceDiscovery.filter = ''
    expect(businessServicePatch(draft, orig)).toEqual({ instanceDiscoveryFilter: null })
  })

  it('sends nothing to an older server, or for another class', () => {
    const older = { ...SERVICE, objectStatusThreshold: null, dciStatusThreshold: null }
    expect(businessServicePatch({ ...older, objectStatusThreshold: 3 }, older)).toEqual({})
    expect(businessServicePatch({ class: 'Node', objectStatusThreshold: 1 }, { class: 'Node' })).toEqual({})
  })
})
