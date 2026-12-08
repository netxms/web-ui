/**
 * Columns of a table DCI (`DciTableColumn` in the configuration document): building them from a
 * live read and the parts kept in the column's `flags` (TCF_* in nxcldefs.h).
 */
import { dciDataTypeName } from '@/utils/dciCodes'
import { normalizeOid, oidError } from '@/utils/snmpOid'

const TCF_AGGREGATE_FUNCTION_MASK = 0x0070
const TCF_AGGREGATE_FUNCTION_SHIFT = 4

/** Legacy EditColumnDialog's choice and order. */
export const TABLE_COLUMN_DATA_TYPES = Object.freeze([
  { value: 'int32', label: 'Integer (32-bit)' },
  { value: 'uint32', label: 'Unsigned Integer (32-bit)' },
  { value: 'counter32', label: 'Counter (32-bit)' },
  { value: 'int64', label: 'Integer (64-bit)' },
  { value: 'uint64', label: 'Unsigned Integer (64-bit)' },
  { value: 'counter64', label: 'Counter (64-bit)' },
  { value: 'float', label: 'Floating Point' },
  { value: 'string', label: 'String' },
])

/** DCF_FUNCTION_* codes, which the column flags hold. */
export const TABLE_COLUMN_AGGREGATIONS = Object.freeze([
  { value: 0, label: 'Sum' },
  { value: 1, label: 'Average' },
  { value: 2, label: 'Min' },
  { value: 3, label: 'Max' },
])

/** As legacy CreateSnmpDci.dciTypeFromAsnType, by the type names the walk sends. */
const ASN_TYPE_DATA_TYPES = {
  INTEGER: 'int32',
  COUNTER32: 'counter32',
  COUNTER64: 'counter64',
  GAUGE32: 'uint32',
  TIMETICKS: 'uint32',
  UINTEGER32: 'uint32',
}

/** @returns {object} a column as the configuration endpoint writes it */
export function newTableColumn() {
  return {
    name: '',
    displayName: '',
    dataType: 'int32',
    instanceColumn: false,
    convertSnmpStringToHex: false,
    snmpOid: null,
    flags: 0,
  }
}

/**
 * The server names `aggregationFunction` from the DCI aggregation table, which numbers the
 * functions differently; the flags bits are right.
 *
 * @param {{ flags?: number }} column
 * @returns {number} a TABLE_COLUMN_AGGREGATIONS value
 */
export function columnAggregation(column) {
  return ((column?.flags ?? 0) & TCF_AGGREGATE_FUNCTION_MASK) >> TCF_AGGREGATE_FUNCTION_SHIFT
}

/**
 * @param {object} column
 * @param {number} aggregation - a TABLE_COLUMN_AGGREGATIONS value
 */
export function withAggregation(column, aggregation) {
  const flags = (column.flags ?? 0) & ~TCF_AGGREGATE_FUNCTION_MASK
  return {
    ...column,
    flags: flags | ((aggregation << TCF_AGGREGATE_FUNCTION_SHIFT) & TCF_AGGREGATE_FUNCTION_MASK),
  }
}

/** @param {Array<{ instanceColumn?: boolean }>} columns */
export function hasInstanceColumn(columns) {
  return (columns ?? []).some((column) => column.instanceColumn)
}

/**
 * Columns of a `query-table` read, whose `dataType` is a DCI_DT_* code.
 *
 * @param {{ columns?: object[] }|null} table
 */
export function columnsFromTableData(table) {
  return (table?.columns ?? []).map((column) => ({
    ...newTableColumn(),
    name: column.name,
    displayName: column.displayName || column.name,
    dataType: dciDataTypeName(column.dataType) ?? 'string',
    instanceColumn: !!column.instanceColumn,
  }))
}

/**
 * What an SNMP table DCI's Query... walks: the parent of its name, the table entry when the name
 * is the OID of its first column.
 *
 * @param {string} name
 * @returns {string|null} null when the name is not an OID with a parent
 */
export function snmpTableBaseOid(name) {
  if (oidError(name ?? '')) return null
  const elements = normalizeOid(name).split('.')
  return elements.length > 1 ? elements.slice(0, -1).join('.') : null
}

function snmpColumnName(row, columnOid, columnNumber) {
  const objectName = row.name ? row.name.split('.')[0] : ''
  if (!row.objectOid || !objectName) return columnNumber
  if (row.objectOid === columnOid || row.objectOid.startsWith(`${columnOid}.`)) return objectName
  return `${objectName}_${columnNumber}`
}

/**
 * One column per column number under `baseOid`, as legacy TableColumns.updateColumnsFromSnmp:
 * named after its MIB object, else its closest known parent plus the number, else the number;
 * the data type from the last value walked.
 *
 * @param {string} baseOid
 * @param {Array<{ oid: string, type: string, name: string, objectOid: string|null }>} rows -
 *   `useSnmpWalk` rows
 */
export function columnsFromSnmpWalk(baseOid, rows) {
  const prefix = `${baseOid}.`
  const byNumber = new Map()
  for (const row of rows) {
    if (!row.oid.startsWith(prefix)) continue
    const columnNumber = row.oid.slice(prefix.length).split('.')[0]
    byNumber.set(columnNumber, row)
  }
  return [...byNumber.entries()]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([columnNumber, row]) => {
      const columnOid = `${baseOid}.${columnNumber}`
      const name = snmpColumnName(row, columnOid, columnNumber)
      return {
        ...newTableColumn(),
        name,
        displayName: name,
        dataType: ASN_TYPE_DATA_TYPES[row.type] ?? 'string',
        snmpOid: columnOid,
      }
    })
}
