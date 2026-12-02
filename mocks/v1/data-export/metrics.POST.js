import { readBody } from '../_lib/eppChains.js'
import { selectMetrics } from '../_lib/dataExport.js'

export default async (req) => selectMetrics(await readBody(req))
