import { CPU_COUNTS, nodeIdOf } from '../../../_lib/nodeInventory.js'
import { getObject } from '../../../_lib/objectStore.js'

// Primary-address ICMP statistics (internal metrics); other nodes answer 404, as a server
// that does not collect them for the node.
const ICMP = {
  502: { 'ICMP.ResponseTime.Average': 1, 'ICMP.PacketLoss': 0 },
  505: { 'ICMP.ResponseTime.Average': 2, 'ICMP.PacketLoss': 0 },
  509: { 'ICMP.ResponseTime.Average': 1, 'ICMP.PacketLoss': 0 },
  512: { 'ICMP.ResponseTime.Average': 3, 'ICMP.PacketLoss': 0 },
  522: { 'ICMP.ResponseTime.Average': 14, 'ICMP.PacketLoss': 4 },
}

// blade-02 (critical): its agent, SNMP and driver reads time out.
const UNREACHABLE = new Set([518])
// db-primary: scripts need Modify, which its ACL does not give this user.
const NO_MODIFY = new Set([509])
const NODE_ORIGINS = new Set(['agent', 'snmp', 'driver', 'smclp', 'netconf'])

const FILE_SYSTEMS = {
  '/': [41_234_567_168, 21_474_836_480],
  '/var': [8_589_934_592, 2_147_483_648],
  'C:': [102_005_473_280, 152_471_339_008],
}
const WINDOWS_NODE = 516
const INTERFACES = { eth0: 918_273_645, eth1: 12_345_678, lo: 4096 }

function agentValue(name, nodeId) {
  const match = /^([\w.]+)\((.*)\)$/.exec(name)
  if (match) {
    const [, metric, argument] = match
    const fs = FILE_SYSTEMS[argument]
    if (metric.startsWith('FileSystem.') && !fs) return { instance: false }
    if (metric === 'FileSystem.Free') return String(fs[0])
    if (metric === 'FileSystem.Used') return String(fs[1])
    if (metric === 'FileSystem.UsedPerc') return ((fs[1] / (fs[0] + fs[1])) * 100).toFixed(2)
    if (metric === 'Net.Interface.BytesIn') {
      return argument in INTERFACES ? String(INTERFACES[argument]) : { instance: false }
    }
    return undefined
  }
  const host = getObject(nodeId)?.name ?? `node-${nodeId}`
  return {
    'Agent.Uptime': '1209600',
    'Agent.Version': '6.0.2',
    'System.CPU.Count': CPU_COUNTS[nodeId] ? String(CPU_COUNTS[nodeId]) : undefined,
    'System.CPU.Usage': '12.75',
    'System.Hostname': host.split('.')[0],
    'System.Memory.Physical.FreePerc': '38.40',
    'System.ProcessCount': '214',
    'System.Uptime': '3456789',
    'System.Uname':
      nodeId === WINDOWS_NODE
        ? `Windows ${host} 10.0.20348 Windows Server 2022 Datacenter x64`
        : `Linux ${host} 6.8.0-49-generic #49-Ubuntu SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`,
  }[name]
}

const DRIVER = {
  'HostMib.Memory.Swap.Free': '2040109056',
  'HostMib.Memory.Swap.FreePerc': '95.00',
  'HostMib.Memory.Swap.Total': '2147483648',
  'HostMib.Memory.Virtual.Free': '6979321856',
  'HostMib.Memory.Virtual.Total': '18253611008',
}

function snmpValue(oid, nodeId) {
  const host = getObject(nodeId)?.name ?? `node-${nodeId}`
  return {
    '1.3.6.1.2.1.1.1.0': 'Linux 6.8.0-49-generic x86_64',
    '1.3.6.1.2.1.1.3.0': '345678900',
    '1.3.6.1.2.1.1.4.0': '',
    '1.3.6.1.2.1.1.5.0': host,
  }[oid.replace(/^\./, '')]
}

function internalValue(name, nodeId) {
  const icmp = ICMP[nodeId]?.[name]
  if (icmp !== undefined) return String(icmp)
  if (name === 'Status') return String(getObject(nodeId)?.status ?? 0)
  if (name === 'Dummy') return '0'
  return undefined
}

function fail(res, status, reason) {
  res.statusCode = status
  return reason ? { reason } : {}
}

export default function (req, res) {
  const params = new URL(req.url, 'http://mock').searchParams
  const nodeId = nodeIdOf(req)
  const origin = params.get('origin')
  const name = params.get('name') ?? ''
  const object = getObject(nodeId)
  if (!object) return fail(res, 404)
  if (['Template', 'TemplateGroup'].includes(object.class)) {
    return fail(res, 400, 'Object is not data collection target')
  }
  if (NODE_ORIGINS.has(origin) && object.class !== 'Node') {
    return fail(res, 400, 'Origin is not supported for this object')
  }
  if (origin === 'script' && NO_MODIFY.has(nodeId)) return fail(res, 403)
  if (NODE_ORIGINS.has(origin) && UNREACHABLE.has(nodeId)) {
    return fail(res, 503, 'Cannot communicate with data source')
  }

  let value
  if (origin === 'internal') value = internalValue(name, nodeId)
  else if (origin === 'agent') value = agentValue(name, nodeId)
  else if (origin === 'driver') value = DRIVER[name]
  else if (origin === 'snmp') value = snmpValue(name, nodeId)
  else if (origin === 'script' || origin === 'websvc') value = '42'
  else if (!['trafficobserver', ...NODE_ORIGINS].includes(origin)) {
    return fail(res, 400, 'Origin is not supported for this object')
  }

  if (value?.instance === false) return fail(res, 404, 'No such instance')
  if (value === undefined) return fail(res, 404, 'Metric is not supported')
  return { value }
}
