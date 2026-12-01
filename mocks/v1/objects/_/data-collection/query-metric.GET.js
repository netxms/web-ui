import { CPU_COUNTS, nodeIdOf } from '../../../_lib/nodeInventory.js'

// Primary-address ICMP statistics (internal metrics); other nodes answer 404, as a server
// that does not collect them for the node.
const ICMP = {
  502: { 'ICMP.ResponseTime.Average': 1, 'ICMP.PacketLoss': 0 },
  505: { 'ICMP.ResponseTime.Average': 2, 'ICMP.PacketLoss': 0 },
  509: { 'ICMP.ResponseTime.Average': 1, 'ICMP.PacketLoss': 0 },
  512: { 'ICMP.ResponseTime.Average': 3, 'ICMP.PacketLoss': 0 },
  522: { 'ICMP.ResponseTime.Average': 14, 'ICMP.PacketLoss': 4 },
}

function notSupported(res) {
  res.statusCode = 404
  return { reason: 'Metric is not supported' }
}

export default function (req, res) {
  const params = new URL(req.url, 'http://mock').searchParams
  const nodeId = nodeIdOf(req)
  const name = params.get('name')
  if (params.get('origin') === 'internal') {
    const value = ICMP[nodeId]?.[name]
    return value === undefined ? notSupported(res) : { value: String(value) }
  }
  const count = CPU_COUNTS[nodeId]
  if (name !== 'System.CPU.Count' || !count) return notSupported(res)
  return { value: String(count) }
}
