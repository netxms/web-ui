/**
 * Data export tasks (`/v1/data-export`) in memory. Metrics come from the tagged DCIs in the
 * objects' `data-collection/configuration.json` fixtures, whatever the root object: the mock has
 * no subtree index. A task runs for a few seconds; each file can be downloaded once, and the task
 * is forgotten once its files are, as on the server.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Buffer } from 'node:buffer'

const OBJECTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'objects')
const RUN_MS = 3000
const NUMERIC = new Set(['int32', 'uint32', 'int64', 'uint64', 'counter32', 'counter64', 'float'])

function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${escaped.replaceAll('*', '.*').replaceAll('?', '.')}$`)
}

function taggedDcis() {
  const dcis = []
  for (const dir of readdirSync(OBJECTS_DIR)) {
    const file = join(OBJECTS_DIR, dir, 'data-collection', 'configuration.json')
    if (!/^\d+$/.test(dir) || !existsSync(file)) continue
    for (const item of JSON.parse(readFileSync(file, 'utf-8'))) {
      if (item.systemTag) dcis.push({ ownerId: Number(dir), item })
    }
  }
  return dcis
}

/** `POST /v1/data-export/metrics`: the DCIs the patterns select, tables and strings skipped. */
export function selectMetrics({ tagPatterns = [], tier = 'raw' }) {
  const patterns = tagPatterns.map(globToRegExp)
  const matching = taggedDcis().filter(({ item }) => patterns.some((re) => re.test(item.systemTag)))
  const exported = matching.filter(
    ({ item }) => item.type !== 'table' && NUMERIC.has(item.transformedDataType ?? item.dataType),
  )
  return {
    metrics: exported.map(({ ownerId, item }) => ({
      ownerId,
      dciId: item.id,
      tag: item.systemTag,
      name: item.name,
      description: item.description,
      unit: item.unitName ?? '',
      origin: item.origin,
      dataType: item.transformedDataType ?? item.dataType,
      tier,
    })),
    skippedCount: matching.length - exported.length,
  }
}

const tasks = new Map()
let nextTaskId = 1

/** `POST /v1/data-export`. */
export function startTask(request) {
  const metrics = request.dciList?.length ? request.dciList : selectMetrics(request).metrics
  const task = {
    taskId: nextTaskId++,
    startedAt: Date.now(),
    request,
    metricCount: metrics.length,
    sampleCount: metrics.length * 1440,
    eventCount: request.includeEvents ? 37 : 0,
    downloaded: new Set(),
  }
  tasks.set(task.taskId, task)
  return task.taskId
}

function filesOf(task) {
  return task.request.anonymize && task.request.keepMapping ? ['archive', 'mapping'] : ['archive']
}

function taskOfUrl(req, position) {
  const id = Number(req.url.split('?')[0].split('/').at(position))
  const task = tasks.get(id)
  return task && !filesOf(task).every((type) => task.downloaded.has(type)) ? task : null
}

/** `GET /v1/data-export/{id}`. */
export function taskState(req, res) {
  const task = taskOfUrl(req, -1)
  if (!task) {
    res.statusCode = 404
    return { reason: 'Export task not found' }
  }
  const elapsed = Date.now() - task.startedAt
  if (elapsed < RUN_MS) {
    return { taskId: task.taskId, state: 'running', progress: Math.round((elapsed / RUN_MS) * 100) }
  }
  return {
    taskId: task.taskId,
    state: 'completed',
    progress: 100,
    metricCount: task.metricCount,
    skippedCount: 0,
    sampleCount: task.sampleCount,
    eventCount: task.eventCount,
    archiveSize: archiveOf(task).length,
    mappingAvailable: filesOf(task).includes('mapping'),
  }
}

/** `GET /v1/data-export/{id}/file?type=archive|mapping`. */
export function taskFile(req, res) {
  const task = taskOfUrl(req, -2)
  const type = new URL(req.url, 'http://mock').searchParams.get('type') ?? 'archive'
  if (!task || task.downloaded.has(type) || !filesOf(task).includes(type)) {
    res.statusCode = 404
    return { reason: 'File not found' }
  }
  task.downloaded.add(type)
  const body =
    type === 'mapping'
      ? Buffer.from('pseudonym,name\nobject-1,Main data center\n')
      : archiveOf(task)
  res.setHeader('Content-Type', type === 'mapping' ? 'text/csv' : 'application/zip')
  res.end(body)
  return undefined
}

function archiveOf(task) {
  const files = [
    ['manifest.json', JSON.stringify({ taskId: task.taskId, request: task.request }, null, 2)],
    ['metrics.csv', 'metric_id,owner_id,dci_id,tag\n'],
    ['samples.csv', 'metric_id,timestamp,value\n'],
  ]
  if (task.request.includeEvents) {
    files.push(['events.csv', 'event_id,timestamp,source_id,event_code,event_name,severity\n'])
  }
  return zip(files)
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** A ZIP with stored (uncompressed) entries, enough for an archive tool to open. */
function zip(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const [name, text] of files) {
    const nameBytes = Buffer.from(name)
    const data = Buffer.from(text)
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(local, nameBytes, data)
    centrals.push(central, nameBytes)
    offset += local.length + nameBytes.length + data.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...centrals, end])
}
