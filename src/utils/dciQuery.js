/**
 * Reading a metric's current value from its source (`.../data-collection/query-metric`), as the
 * DCI editor's Query... does. The rules mirror the server's `getMetricForClient`.
 */
import { OBJECT_ACCESS_RIGHTS, hasObjectRight } from '@/auth/objectAccessRights'

const ANY_TARGET_ORIGINS = new Set(['internal', 'script', 'websvc', 'trafficobserver'])

const NODE_ORIGIN_LABELS = {
  agent: 'Agent',
  snmp: 'SNMP',
  driver: 'Device driver',
  smclp: 'SM-CLP',
  netconf: 'NETCONF',
}

const RIGHT_BY_ORIGIN = {
  agent: 'READ_AGENT',
  smclp: 'READ_AGENT',
  snmp: 'READ_SNMP',
  driver: 'READ_SNMP',
  netconf: 'READ_DEVICE_CONFIG',
  script: 'MODIFY',
}

/** Owners whose own data cannot answer an agent read: the value comes from a chosen node. */
const NODE_CHOICE_CLASSES = new Set(['Template', 'Cluster'])

const NOT_FOR_OBJECT_REASONS = new Set([
  'Origin is not supported for this object',
  'Object is not data collection target',
])

/** @param {string} origin */
export function isQueryableOrigin(origin) {
  return ANY_TARGET_ORIGINS.has(origin) || origin in NODE_ORIGIN_LABELS
}

/** @param {{ class?: string }|null|undefined} object - the DCI owner or its source node */
export function needsNodeChoice(object) {
  return NODE_CHOICE_CLASSES.has(object?.class)
}

/** @param {string} origin */
export function queryRightFor(origin) {
  return RIGHT_BY_ORIGIN[origin] ?? 'READ'
}

function rightLabel(key) {
  return OBJECT_ACCESS_RIGHTS.find((right) => right.key === key)?.label ?? key
}

function objectName(object, objectId) {
  return object?.name ?? `[${object?.id ?? objectId}]`
}

/**
 * Where the user types the argument: the `*` of `(*)` (legacy replaces `(*)` with the argument)
 * or an instance discovery `{instance}`.
 *
 * @param {string} name
 * @returns {{ start: number, end: number, kind: 'argument'|'instance' }|null}
 */
export function metricPlaceholder(name) {
  const text = name ?? ''
  const argument = text.indexOf('(*)')
  if (argument !== -1) return { start: argument + 1, end: argument + 2, kind: 'argument' }
  const instance = text.indexOf('{instance}')
  if (instance !== -1) return { start: instance, end: instance + 10, kind: 'instance' }
  return null
}

/** @param {'argument'|'instance'} kind */
export function placeholderHint(kind) {
  return kind === 'instance'
    ? 'Replace {instance} with an instance, e.g. FileSystem.Free(/var).'
    : 'Replace * with the argument, e.g. FileSystem.Free(/var).'
}

function nodeOnlyProblem(origin, object, objectId) {
  const name = objectName(object, objectId)
  return `${NODE_ORIGIN_LABELS[origin]} metrics are read from nodes; ${name} is not a node.`
}

/**
 * Why the read cannot be sent as it stands, or null. Rights come from the object's
 * `effectiveRights`, so an object without them passes and the server decides.
 *
 * @param {{ origin: string, object: object|null, objectId?: number|null }} target
 * @returns {string|null}
 */
export function queryBlocker({ origin, object, objectId = null }) {
  if (!object && !objectId) return 'Choose a node to read from.'
  if (!object) return null
  if (origin in NODE_ORIGIN_LABELS && object.class && object.class !== 'Node') {
    return nodeOnlyProblem(origin, object, objectId)
  }
  const right = queryRightFor(origin)
  if (!hasObjectRight(object, right)) {
    return `You need the ${rightLabel(right)} right on ${objectName(object, objectId)}.`
  }
  return null
}

/**
 * One sentence for a failed read, by the server's status and reason. `query-table` answers with
 * the same statuses and reasons as `query-metric`.
 *
 * @param {{ status?: number, message?: string, data?: { reason?: string } }} error
 * @param {{ origin: string, object: object|null, objectId?: number|null }} target
 * @param {{ table?: boolean }} [options] - a table was read, not a metric
 * @returns {string}
 */
export function queryErrorText(error, { origin, object, objectId = null }, { table = false } = {}) {
  const reason = error?.data?.reason
  const name = objectName(object, objectId)
  switch (error?.status) {
    case 400:
      if (NOT_FOR_OBJECT_REASONS.has(reason)) {
        return origin in NODE_ORIGIN_LABELS && object?.class
          ? nodeOnlyProblem(origin, object, objectId)
          : `${name} cannot be read for this origin.`
      }
      break
    case 403:
      return `You need the ${rightLabel(queryRightFor(origin))} right on ${name}.`
    case 404:
      if (reason === 'Metric is not supported') {
        return `The source does not support this ${table ? 'table' : 'metric'}.`
      }
      if (reason === 'No such instance') return 'No such instance.'
      if (!reason) return `${name} no longer exists.`
      break
    case 502:
      return 'The data source returned an error.'
    case 503:
      return 'Cannot communicate with the data source.'
  }
  return (
    reason ??
    error?.message ??
    (table ? 'The table could not be read.' : 'The value could not be read.')
  )
}
