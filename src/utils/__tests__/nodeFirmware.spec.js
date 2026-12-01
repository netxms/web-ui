// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { firmwareInventoryFields } from '../nodeFirmware'

describe('firmwareInventoryFields', () => {
  it('is empty when the server sends no firmware', () => {
    expect(firmwareInventoryFields(undefined)).toEqual([])
    expect(firmwareInventoryFields(null)).toEqual([])
    expect(firmwareInventoryFields([])).toEqual([])
  })

  it('labels each entry by role and keeps the server order', () => {
    const fields = firmwareInventoryFields([
      { role: 'main', componentIndex: -1, name: 'Junos OS', version: '21.4R3-S5' },
      { role: 'patch', componentIndex: -1, name: 'Hotfix', version: '2' },
      { role: 'bootloader', componentIndex: -1, name: 'U-Boot', version: '2020.04' },
      { role: 'management-controller', componentIndex: 3, name: 'iDRAC', version: '7.00.30' },
      { role: 'other', componentIndex: 1, name: 'CPLD', version: '1.4' },
    ])
    expect(fields.map((f) => [f.label, f.value])).toEqual([
      ['Firmware', 'Junos OS 21.4R3-S5'],
      ['Firmware Patch', 'Hotfix 2'],
      ['Boot Loader', 'U-Boot 2020.04'],
      ['Management Controller Firmware', 'iDRAC 7.00.30'],
      ['Other Firmware', 'CPLD 1.4'],
    ])
  })

  it('shows the version alone when the name is empty', () => {
    const [field] = firmwareInventoryFields([{ role: 'bootloader', name: '', version: '05000012' }])
    expect(field.value).toBe('05000012')
  })

  it('reads an unknown role as other firmware', () => {
    const [field] = firmwareInventoryFields([{ role: 'fpga', name: 'FPGA', version: '9' }])
    expect(field.label).toBe('Other Firmware')
  })

  it('skips entries with neither name nor version, and keys stay unique', () => {
    const fields = firmwareInventoryFields([
      { role: 'main', name: '', version: '' },
      { role: 'other', name: 'A', version: '1' },
      { role: 'other', name: 'B', version: '2' },
    ])
    expect(fields.map((f) => f.value)).toEqual(['A 1', 'B 2'])
    expect(new Set(fields.map((f) => f.key)).size).toBe(2)
  })
})
