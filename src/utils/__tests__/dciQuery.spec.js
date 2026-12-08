// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  isQueryableOrigin,
  metricPlaceholder,
  needsNodeChoice,
  placeholderHint,
  queryBlocker,
  queryErrorText,
  queryRightFor,
} from '../dciQuery'

const node = { id: 502, class: 'Node', name: 'web-01' }
const sensor = { id: 700, class: 'Sensor', name: 'rack-temp-4' }

function apiError(status, reason) {
  return {
    status,
    message: reason ?? `Request failed: ${status}`,
    data: reason ? { reason } : null,
  }
}

describe('origins', () => {
  it('reads what the server reads: four for any target, five for nodes', () => {
    for (const origin of ['internal', 'script', 'websvc', 'trafficobserver']) {
      expect(isQueryableOrigin(origin)).toBe(true)
    }
    for (const origin of ['agent', 'snmp', 'driver', 'smclp', 'netconf']) {
      expect(isQueryableOrigin(origin)).toBe(true)
    }
    for (const origin of ['push', 'winperf', 'ssh', 'mqtt', 'modbus', 'otlp', 'computed']) {
      expect(isQueryableOrigin(origin)).toBe(false)
    }
  })

  it('wants the right the server checks per origin', () => {
    expect(queryRightFor('agent')).toBe('READ_AGENT')
    expect(queryRightFor('smclp')).toBe('READ_AGENT')
    expect(queryRightFor('snmp')).toBe('READ_SNMP')
    expect(queryRightFor('driver')).toBe('READ_SNMP')
    expect(queryRightFor('netconf')).toBe('READ_DEVICE_CONFIG')
    expect(queryRightFor('script')).toBe('MODIFY')
    expect(queryRightFor('internal')).toBe('READ')
  })

  it('reads a template or cluster through a chosen node', () => {
    expect(needsNodeChoice({ class: 'Template' })).toBe(true)
    expect(needsNodeChoice({ class: 'Cluster' })).toBe(true)
    expect(needsNodeChoice(node)).toBe(false)
    expect(needsNodeChoice(null)).toBe(false)
  })
})

describe('metricPlaceholder', () => {
  it('selects the * of (*), as legacy replaces it with the argument', () => {
    const name = 'FileSystem.Free(*)'
    const spot = metricPlaceholder(name)
    expect(spot.kind).toBe('argument')
    expect(name.slice(spot.start, spot.end)).toBe('*')
  })

  it('selects an instance discovery {instance}', () => {
    const name = 'Net.Interface.BytesIn({instance})'
    const spot = metricPlaceholder(name)
    expect(spot.kind).toBe('instance')
    expect(name.slice(spot.start, spot.end)).toBe('{instance}')
  })

  it('finds nothing in a complete name', () => {
    expect(metricPlaceholder('FileSystem.Free(/var)')).toBeNull()
    expect(metricPlaceholder('')).toBeNull()
    expect(metricPlaceholder(undefined)).toBeNull()
  })

  it('has a hint for each kind', () => {
    expect(placeholderHint('argument')).toMatch(/^Replace \* with the argument/)
    expect(placeholderHint('instance')).toMatch(/^Replace \{instance\}/)
  })
})

describe('queryBlocker', () => {
  it('wants a node first', () => {
    expect(queryBlocker({ origin: 'agent', object: null, objectId: null })).toBe(
      'Choose a node to read from.',
    )
  })

  it('leaves an object it cannot see to the server', () => {
    expect(queryBlocker({ origin: 'agent', object: null, objectId: 77 })).toBeNull()
  })

  it('reads node origins from nodes only', () => {
    expect(queryBlocker({ origin: 'snmp', object: sensor })).toBe(
      'SNMP metrics are read from nodes; rack-temp-4 is not a node.',
    )
    expect(queryBlocker({ origin: 'internal', object: sensor })).toBeNull()
  })

  it('names the missing right from effectiveRights', () => {
    const limited = { ...node, effectiveRights: { read: true, readAgentData: false } }
    expect(queryBlocker({ origin: 'agent', object: limited })).toBe(
      'You need the Read agent data right on web-01.',
    )
    expect(queryBlocker({ origin: 'internal', object: limited })).toBeNull()
  })

  it('passes an object without effectiveRights', () => {
    expect(queryBlocker({ origin: 'script', object: node })).toBeNull()
  })
})

describe('queryErrorText', () => {
  const target = { origin: 'agent', object: node }

  it('names the right on 403', () => {
    expect(queryErrorText(apiError(403), { origin: 'script', object: node })).toBe(
      'You need the Modify right on web-01.',
    )
  })

  it('tells an unsupported metric from a missing instance and a vanished object', () => {
    expect(queryErrorText(apiError(404, 'Metric is not supported'), target)).toBe(
      'The source does not support this metric.',
    )
    expect(queryErrorText(apiError(404, 'No such instance'), target)).toBe('No such instance.')
    expect(queryErrorText(apiError(404), target)).toBe('web-01 no longer exists.')
  })

  it('says table where a table was read', () => {
    expect(
      queryErrorText(apiError(404, 'Metric is not supported'), target, { table: true }),
    ).toBe('The source does not support this table.')
    expect(queryErrorText({}, target, { table: true })).toBe('The table could not be read.')
  })

  it('explains an origin the object cannot answer', () => {
    expect(
      queryErrorText(apiError(400, 'Origin is not supported for this object'), {
        origin: 'driver',
        object: sensor,
      }),
    ).toBe('Device driver metrics are read from nodes; rack-temp-4 is not a node.')
    expect(
      queryErrorText(apiError(400, 'Object is not data collection target'), {
        origin: 'internal',
        object: sensor,
      }),
    ).toBe('rack-temp-4 cannot be read for this origin.')
  })

  it('says which side failed for 502 and 503', () => {
    expect(queryErrorText(apiError(502, 'Cannot read metric value from data source'), target)).toBe(
      'The data source returned an error.',
    )
    expect(queryErrorText(apiError(503, 'Cannot communicate with data source'), target)).toBe(
      'Cannot communicate with the data source.',
    )
  })

  it('falls back to the server reason, then the message', () => {
    expect(queryErrorText(apiError(400, 'Invalid origin'), target)).toBe('Invalid origin')
    expect(queryErrorText({ status: 0, message: 'Network error' }, target)).toBe('Network error')
  })

  it('names an object it only knows by id', () => {
    expect(queryErrorText(apiError(404), { origin: 'agent', object: null, objectId: 77 })).toBe(
      '[77] no longer exists.',
    )
  })
})
