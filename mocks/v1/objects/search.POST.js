// Class searches for zones only (the zone lists and names). Every other search keeps answering
// 404, as the screens built on these fixtures expect.
import { objectsOfClass } from '../_lib/objectStore.js'

const SEARCHABLE_CLASSES = new Set(['Zone'])

function readBody(req) {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(body))
      } catch {
        resolve({})
      }
    })
  })
}

function summary(object) {
  return {
    id: object.id,
    guid: object.guid,
    class: object.class,
    name: object.name,
    alias: object.alias ?? '',
    category: object.categoryId ?? 0,
    timestamp: object.timestamp,
    status: object.status ?? 0,
    ipAddress: object.ipAddress ?? null,
  }
}

export default async function (req, res) {
  const body = await readBody(req)
  const classes = [body.class ?? []].flat()
  if (!classes.length || !classes.every((name) => SEARCHABLE_CLASSES.has(name))) {
    res.statusCode = 404
    return { error: 'No mock data for this endpoint' }
  }
  return objectsOfClass(classes).map(summary)
}
