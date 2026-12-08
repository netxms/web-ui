import { describe, it, expect } from 'vitest'
import {
  columnAggregation,
  columnsFromSnmpWalk,
  columnsFromTableData,
  hasInstanceColumn,
  newTableColumn,
  snmpTableBaseOid,
  withAggregation,
} from '@/utils/dciTableColumns'

describe('column aggregation', () => {
  it('reads the function from the flags bits, not the misnamed aggregationFunction', () => {
    // AVG (1) in bits 4-6; the server names it "min" from the wrong code table.
    expect(columnAggregation({ flags: 0x0110, aggregationFunction: 'min' })).toBe(1)
    expect(columnAggregation({})).toBe(0)
  })

  it('writes the function into the flags and keeps the other bits', () => {
    const column = withAggregation({ name: 'X', flags: 0x0104 | 0x0010 }, 3)
    expect(column.flags).toBe(0x0104 | 0x0030)
  })
})

describe('instance column', () => {
  it('is found on any column', () => {
    expect(hasInstanceColumn([{ instanceColumn: false }, { instanceColumn: true }])).toBe(true)
    expect(hasInstanceColumn([{ instanceColumn: false }])).toBe(false)
    expect(hasInstanceColumn([])).toBe(false)
  })
})

describe('newTableColumn', () => {
  it('starts as an int32 SUM column with no OID', () => {
    expect(newTableColumn()).toEqual({
      name: '',
      displayName: '',
      dataType: 'int32',
      instanceColumn: false,
      convertSnmpStringToHex: false,
      snmpOid: null,
      flags: 0,
    })
  })
})

describe('columnsFromTableData', () => {
  it('takes names, data types (code or name) and the instance column from a read', () => {
    const table = {
      columns: [
        { name: 'PID', displayName: 'Process ID', dataType: 1, instanceColumn: true },
        { name: 'NAME', displayName: '', dataType: 'string', instanceColumn: false },
      ],
    }
    expect(columnsFromTableData(table)).toEqual([
      {
        ...newTableColumn(),
        name: 'PID',
        displayName: 'Process ID',
        dataType: 'uint32',
        instanceColumn: true,
      },
      { ...newTableColumn(), name: 'NAME', displayName: 'NAME', dataType: 'string' },
    ])
  })

  it('is empty for a table without columns', () => {
    expect(columnsFromTableData(null)).toEqual([])
    expect(columnsFromTableData({})).toEqual([])
  })
})

describe('snmpTableBaseOid', () => {
  it('is the parent of the DCI name, as legacy walks it', () => {
    expect(snmpTableBaseOid('.1.3.6.1.2.1.2.2.1.1')).toBe('1.3.6.1.2.1.2.2.1')
  })

  it('is null for a name that is not an OID', () => {
    expect(snmpTableBaseOid('ifTable')).toBeNull()
    expect(snmpTableBaseOid('1')).toBeNull()
  })
})

describe('columnsFromSnmpWalk', () => {
  const base = '1.3.6.1.2.1.2.2.1'
  const row = (oid, type, name = '', objectOid = null) => ({ oid, type, name, objectOid })

  it('makes one column per column number, in number order, named from the MIB', () => {
    const rows = [
      row(`${base}.2.1`, 'OCTET STRING', 'ifDescr.1', `${base}.2`),
      row(`${base}.10.1`, 'COUNTER32', 'ifInOctets.1', `${base}.10`),
      row(`${base}.2.2`, 'OCTET STRING', 'ifDescr.2', `${base}.2`),
      row(`${base}.1.1`, 'INTEGER', 'ifIndex.1', `${base}.1`),
      row(`${base}.5.1`, 'GAUGE32', 'ifSpeed.1', `${base}.5`),
    ]
    expect(columnsFromSnmpWalk(base, rows)).toEqual([
      {
        ...newTableColumn(),
        name: 'ifIndex',
        displayName: 'ifIndex',
        dataType: 'int32',
        snmpOid: `${base}.1`,
      },
      {
        ...newTableColumn(),
        name: 'ifDescr',
        displayName: 'ifDescr',
        dataType: 'string',
        snmpOid: `${base}.2`,
      },
      {
        ...newTableColumn(),
        name: 'ifSpeed',
        displayName: 'ifSpeed',
        dataType: 'uint32',
        snmpOid: `${base}.5`,
      },
      {
        ...newTableColumn(),
        name: 'ifInOctets',
        displayName: 'ifInOctets',
        dataType: 'counter32',
        snmpOid: `${base}.10`,
      },
    ])
  })

  it('names a column the MIB lacks after its closest known parent, or by its number', () => {
    const rows = [
      row(`${base}.30.1`, 'UINTEGER32', 'ifEntry.30.1', base),
      row('1.3.99.4.1', 'COUNTER64'),
    ]
    expect(columnsFromSnmpWalk(base, rows).map((c) => [c.name, c.dataType])).toEqual([
      ['ifEntry_30', 'uint32'],
    ])
    expect(columnsFromSnmpWalk('1.3.99', rows).map((c) => [c.name, c.dataType])).toEqual([
      ['4', 'counter64'],
    ])
  })
})
