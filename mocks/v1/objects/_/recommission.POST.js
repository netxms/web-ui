import { getObject } from '../../_lib/objectStore.js'
import { nodeIdOf } from '../../_lib/nodeInventory.js'

// Stateless: H_ObjectRecommission's checks, answered from the fixture's `state`.
export default function (req, res) {
  const object = getObject(nodeIdOf(req))
  if (object && object.class !== 'Node') {
    res.statusCode = 400
    return { reason: 'Only nodes can be recommissioned' }
  }
  if (!object?.state?.decommissioned) {
    res.statusCode = 409
    return { reason: 'Node is not decommissioned' }
  }
  res.statusCode = 204
  res.end()
}
