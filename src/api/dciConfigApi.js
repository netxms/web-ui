import { get, post, patch, del } from './client'
import { dciOriginForWrite, dciOriginName } from '@/utils/dciCodes'
import { serializeAnomalyDetection } from '@/utils/dciAnomaly'

const base = (objectId) => `/v1/objects/${objectId}/data-collection/configuration`

/**
 * A DCI configuration as read: `origin` by its current name, whatever the server calls it, and
 * `type`, which the server leaves out of the document; only a table's has `columns`.
 */
function adaptDciConfig(config) {
  if (config == null || typeof config !== 'object') return config
  const adapted = {
    ...config,
    type: config.type ?? (Array.isArray(config.columns) ? 'table' : 'item'),
  }
  if (config.origin != null) adapted.origin = dciOriginName(config.origin)
  return adapted
}

/**
 * The server names a column's `aggregationFunction` from the wrong code table and applies the
 * name over `flags`, whose bits are right; without the name the flags decide.
 */
function serializeTableColumns(columns) {
  return columns.map((column) => {
    const written = { ...column }
    delete written.aggregationFunction
    return written
  })
}

/**
 * A DCI configuration (or merge-patch) as written; see `dciOriginForWrite`,
 * `serializeAnomalyDetection` and `serializeTableColumns`.
 */
function serializeDciConfig(data) {
  let written = serializeAnomalyDetection(data)
  if (Array.isArray(written?.columns)) {
    written = { ...written, columns: serializeTableColumns(written.columns) }
  }
  return written?.origin == null
    ? written
    : { ...written, origin: dciOriginForWrite(written.origin) }
}

export async function listDciConfig(objectId) {
  const list = await get(base(objectId))
  return Array.isArray(list) ? list.map(adaptDciConfig) : list
}

export async function getDciConfig(objectId, dciId) {
  return adaptDciConfig(await get(`${base(objectId)}/${dciId}`))
}

export async function createDci(objectId, data) {
  return adaptDciConfig(await post(base(objectId), serializeDciConfig(data)))
}

export async function updateDci(objectId, dciId, data) {
  return adaptDciConfig(await patch(`${base(objectId)}/${dciId}`, serializeDciConfig(data)))
}

export function deleteDci(objectId, dciId) {
  return del(`${base(objectId)}/${dciId}`)
}

/** Answers 202 and trains in the background; 400 when detection is off or on a template. */
export function regenerateAnomalyProfile(objectId, dciId) {
  return post(`${base(objectId)}/${dciId}/regenerate-anomaly-profile`)
}

/**
 * OTLP metrics the server has seen pushed for a node: `[{ name, type, attributeKeys }]`, `type`
 * being `gauge`, `sum` or `histogram`. The OTLP server module registers this route itself, so
 * it is missing from openapi.yaml and a server without the module answers 404.
 */
export function getOtlpMetrics(objectId) {
  return get(`/v1/objects/${objectId}/otlp-metrics`)
}

/**
 * What a node reported at its last configuration poll, empty before one. `source` is `agent` for
 * `{ metrics, tables, lists }` or `device-driver` for `{ metrics }`. Templates and clusters get
 * the merged lists of all nodes; an object class without lists answers 400.
 */
export function getAvailableMetrics(objectId, source) {
  return get(`/v1/objects/${objectId}/data-collection/available-metrics/${source}`)
}
