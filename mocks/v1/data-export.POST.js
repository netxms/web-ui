import { readBody } from './_lib/eppChains.js'
import { startTask } from './_lib/dataExport.js'

export default async (req, res) => {
  const request = await readBody(req)
  res.statusCode = 201
  return { taskId: startTask(request) }
}
