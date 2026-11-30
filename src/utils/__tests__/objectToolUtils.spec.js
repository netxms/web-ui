// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  buildToolForm,
  buildToolPayload,
  needsDesktopClient,
  TOOL_TYPES,
} from '@/utils/objectToolUtils'

const tunnelTool = {
  id: 11,
  name: 'Web UI via jump host',
  type: 'url',
  data: 'http://${local-address}:${local-port}/',
  flags: {
    askConfirmation: false,
    generatesOutput: false,
    disabled: false,
    showInCommands: false,
    snmpIndexedByValue: false,
    runInContainerContext: false,
    suppressSuccessMessage: false,
    setupTcpTunnel: true,
    tcpTunnelToRemoteHost: true,
  },
  remotePort: 8443,
  remoteHost: '10.20.0.15',
  filter: '',
}

describe('object tool flags', () => {
  it('sends "Connect to remote host" back as it came', () => {
    const payload = buildToolPayload(buildToolForm(tunnelTool))
    expect(payload.flags.setupTcpTunnel).toBe(true)
    expect(payload.flags.tcpTunnelToRemoteHost).toBe(true)
    expect(payload.remoteHost).toBe('10.20.0.15')
    expect(payload.remotePort).toBe(8443)
  })

  it('sends "Connect to remote host" cleared when the form clears it', () => {
    const form = buildToolForm(tunnelTool)
    form.flags.tcpTunnelToRemoteHost = false
    expect(buildToolPayload(form).flags.tcpTunnelToRemoteHost).toBe(false)
  })

  it('keeps flag keys the form has no control for', () => {
    const tool = { ...tunnelTool, flags: { ...tunnelTool.flags, someLaterFlag: true } }
    const payload = buildToolPayload(buildToolForm(tool))
    expect(payload.flags.someLaterFlag).toBe(true)
  })

  it('sends every known flag, false, for a new tool and for a server that omits one', () => {
    const known = [
      'askConfirmation',
      'generatesOutput',
      'disabled',
      'showInCommands',
      'snmpIndexedByValue',
      'runInContainerContext',
      'suppressSuccessMessage',
      'setupTcpTunnel',
      'tcpTunnelToRemoteHost',
    ]
    expect(buildToolPayload(buildToolForm(null)).flags).toEqual(
      Object.fromEntries(known.map((key) => [key, false])),
    )

    const { tcpTunnelToRemoteHost: _omitted, ...olderFlags } = tunnelTool.flags
    const form = buildToolForm({ ...tunnelTool, flags: olderFlags })
    expect(form.flags.tcpTunnelToRemoteHost).toBe(false)
    expect(form.flags.setupTcpTunnel).toBe(true)
  })
})

describe('object tool form', () => {
  it('starts a new tool as an agent command, as legacy does; "internal" is not offered', () => {
    expect(buildToolForm(null).type).toBe('action')
    expect(TOOL_TYPES.map((t) => t.value)).not.toContain('internal')
  })

  it('reads and saves a remote port below 1 as 1, as the legacy spinner does', () => {
    const form = buildToolForm({ ...tunnelTool, remotePort: 0 })
    expect(form.remotePort).toBe(1)
    expect(buildToolPayload(form).remotePort).toBe(1)

    form.remotePort = null
    expect(buildToolPayload(form).remotePort).toBe(1)
  })
})

describe('needsDesktopClient', () => {
  it('is true for URL and local command tools with a TCP tunnel', () => {
    expect(needsDesktopClient(tunnelTool)).toBe(true)
    expect(needsDesktopClient({ ...tunnelTool, type: 'command' })).toBe(true)
  })

  it('is false without the tunnel, and for types that have none', () => {
    const noTunnel = { ...tunnelTool, flags: { ...tunnelTool.flags, setupTcpTunnel: false } }
    expect(needsDesktopClient(noTunnel)).toBe(false)
    expect(needsDesktopClient({ ...tunnelTool, type: 'action' })).toBe(false)
    expect(needsDesktopClient({ id: 1, type: 'url' })).toBe(false)
  })
})
