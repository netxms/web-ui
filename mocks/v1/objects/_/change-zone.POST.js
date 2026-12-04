import { getObject, objectsOfClass } from '../../_lib/objectStore.js'
import { nodeIdOf } from '../../_lib/nodeInventory.js'

// Stateless, as the decommission mocks: H_ObjectChangeZone's checks and answer, without
// changing the fixture.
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
        resolve(null)
      }
    })
  })
}

function fail(res, status, reason) {
  res.statusCode = status
  return { reason }
}

export default async function (req, res) {
  const id = nodeIdOf(req)
  const object = getObject(id)
  if (!object) return fail(res, 404, 'Object with given ID does not exist')
  if (object.class !== 'Node' && object.class !== 'Cluster') {
    return fail(res, 400, 'Object is neither a node nor a cluster')
  }
  const body = await readBody(req)
  const uin = body?.zoneUIN
  if (!Number.isInteger(uin) || !objectsOfClass(['Zone']).some((zone) => zone.uin === uin)) {
    return fail(res, 400, 'Zone with given UIN does not exist')
  }
  return { ...object, zoneUIN: uin }
}
