import { getObject } from '../../_lib/objectStore.js'
import { nodeIdOf } from '../../_lib/nodeInventory.js'

// Stateless: H_ObjectDecommission's checks and answer, without changing the fixture.
const DEFAULT_DAYS = 30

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
  return reason ? { reason } : {}
}

export default async function (req, res) {
  const object = getObject(nodeIdOf(req))
  if (object && object.class !== 'Node') return fail(res, 400, 'Only nodes can be decommissioned')

  const body = await readBody(req)
  if (!body) return fail(res, 400)

  const now = Date.now()
  let expiration = now + DEFAULT_DAYS * 86400_000
  if (body.expirationTime !== undefined) {
    expiration = new Date(body.expirationTime).getTime()
    if (Number.isNaN(expiration)) return fail(res, 400, 'Invalid expirationTime format')
    if (expiration <= now) return fail(res, 400, 'Expiration time must be in the future')
  }
  if (body.clearIpAddresses !== undefined && typeof body.clearIpAddresses !== 'boolean') {
    return fail(res, 400, 'Invalid clearIpAddresses value')
  }

  return {
    expirationTime: new Date(Math.floor(expiration / 1000) * 1000)
      .toISOString()
      .replace('.000Z', 'Z'),
    clearIpAddresses: body.clearIpAddresses === true,
  }
}
