import { getObject, objectsOfClass, patchObject } from '../_lib/objectStore.js'

function readBody(req) {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', (chunk) => { body += chunk })
    req.on('end', () => {
      try { resolve(JSON.parse(body)) } catch { resolve({}) }
    })
  })
}

export default async function (req, res) {
  const id = Number(req.url.split('?')[0].split('/').filter(Boolean).pop())
  const body = await readBody(req)
  // A wireless domain's zone: -1 (inherit) or an existing zone, as the server checks it.
  if ('zoneUIN' in body && getObject(id)?.class === 'WirelessDomain') {
    const uin = body.zoneUIN
    const known = objectsOfClass(['Zone']).some((zone) => zone.uin === uin)
    if (!Number.isInteger(uin) || (uin !== -1 && !known)) {
      res.statusCode = 400
      return { reason: 'Invalid property values in request' }
    }
    // The fixture's controllers are in the Default zone.
    body.effectiveZoneUIN = uin === -1 ? 0 : uin
  }
  const updated = patchObject(id, body)

  if (!updated) {
    res.statusCode = 404
    return { message: `Object ${id} not found` }
  }
  return updated
}
