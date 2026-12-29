// Node Overview (the Status tab): its cards and the health strip's Details. On the fixtures 505
// (web-02) has manual coordinates, a postal address, a category and its own time zone; 522
// (fw-dmz-01) loses 4% of its pings and has an SNMP community; 395 (dhcp-01) has no ping
// statistics; 502 (web-01) inherits its time zone from 501, is in maintenance started by jsmith
// and has poll states. Ping answers: mocks/v1/objects/_/data-collection/query-metric.GET.js.
import { test, expect } from './fixtures.js'
import { readTargets, useMocks } from './support.js'

const card = (page, title) =>
  page
    .locator('.info-card')
    .filter({ has: page.locator('.p-panel-title', { hasText: new RegExp(`^${title}$`) }) })

/** [label, value] per row; textContent, as the labels are uppercased by CSS. */
async function rows(locator) {
  await expect(locator.locator('.info-row').first()).toBeVisible()
  return locator.locator('.info-row').evaluateAll((list) =>
    list.map((row) => [
      row.querySelector('dt').textContent.trim(),
      row.querySelector('dd').textContent.replace(/\s+/g, ' ').trim(),
    ]),
  )
}

const labels = async (locator) => (await rows(locator)).map(([label]) => label)

test.describe('on the fixtures', () => {
  test.skip(!useMocks, 'the fixtures hold the location, ping and poll data')

  test('Identity ends with the location: coordinates, address and sysLocation', async ({
    page,
  }) => {
    await page.goto('/infrastructure/505/status')

    const location = card(page, 'Identity').locator('.identity-location')
    await expect(location.getByRole('heading', { name: 'Location' })).toBeVisible()
    expect(await rows(location)).toEqual([
      ['Coordinates', '50.121300, 8.736900'],
      ['Postal Address', 'Industriestrasse 12, Frankfurt am Main, 60314, Germany'],
      ['SNMP Location', 'DataCenter-Alpha / web-cluster'],
    ])
    await expect(card(page, 'Location')).toHaveCount(0)
    expect(await labels(card(page, 'Inventory'))).not.toContain('Location')
  })

  test('Identity names the category and the time zone, own or inherited', async ({ page }) => {
    await page.goto('/infrastructure/505/status')
    const own = Object.fromEntries(await rows(card(page, 'Identity')))
    expect(own.Category).toBe('Web Servers')
    expect(own['Time Zone']).toBe('Europe/Berlin')

    await page.goto('/infrastructure/502/status')
    await expect(card(page, 'Identity')).toContainText('Europe/Riga')
    const inherited = Object.fromEntries(await rows(card(page, 'Identity')))
    expect(inherited['Time Zone']).toBe('Europe/Riga')
    expect(inherited).not.toHaveProperty('Category')
  })

  test('the time zone is set in Properties > General, which names where it is inherited from', async ({
    page,
  }) => {
    const patches = []
    page.on('request', (request) => {
      if (
        request.method() === 'PATCH' &&
        new URL(request.url()).pathname.endsWith('/objects/502')
      ) {
        patches.push(request.postDataJSON())
      }
    })
    await page.goto('/infrastructure/502/properties?section=general')
    const field = page.getByRole('combobox', { name: 'Time zone' })
    await expect(field).toHaveValue('')
    await expect(page.getByText('Inherited from web-cluster: Europe/Riga')).toBeVisible()

    await field.pressSequentially('kiev')
    await page.getByRole('option', { name: 'Europe/Kyiv' }).click()
    await expect(field).toHaveValue('Europe/Kyiv')
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect.poll(() => patches.map((patch) => patch.timeZone)).toEqual(['Europe/Kyiv'])
  })

  test('Capabilities are grouped and sorted, the inactive ones join their group', async ({
    page,
  }) => {
    await page.goto('/infrastructure/522/status')
    const capabilities = card(page, 'Capabilities')
    const groups = () =>
      capabilities.locator('.capability-group').evaluateAll((list) =>
        list.map((group) => [
          group.querySelector('dt').textContent.trim(),
          [...group.querySelectorAll('.capability-chip')].map((chip) => chip.textContent.trim()),
        ]),
      )

    await expect(capabilities.locator('.capability-group').first()).toBeVisible()
    expect(await groups()).toEqual([
      ['Access', ['SNMP']],
      ['Device Data', ['Config Backup', 'Entity MIB']],
    ])

    await capabilities.getByRole('button', { name: /Show inactive/ }).click()
    const access = (await groups()).find(([label]) => label === 'Access')[1]
    expect(access[0]).toBe('SNMP')
    const inactive = access.slice(1)
    expect(inactive).toEqual([...inactive].sort((a, b) => a.localeCompare(b)))
  })

  test('Communications shows ping statistics and never the SNMP community', async ({ page }) => {
    await page.goto('/infrastructure/522/status')
    const communications = card(page, 'Communications')

    await expect(communications.locator('.port-chip', { hasText: 'Avg' })).toHaveText(/14 ms/)
    await expect(communications.locator('.port-chip', { hasText: 'Loss' })).toHaveText(/4%/)
    expect(await labels(communications)).toContain('SNMP Version')
    await expect(page.getByText('dmz-ro')).toHaveCount(0)
  })

  test("Inventory, ping jitter and Device Backup from the node's document", async ({ page }) => {
    await page.goto('/infrastructure/522/status')
    const inventory = await rows(card(page, 'Inventory'))
    expect(inventory).toEqual(
      expect.arrayContaining([
        ['Vendor', 'Fortinet'],
        ['Product Name', 'FortiGate-100F'],
        ['Serial Number', 'FG100FTK21004567'],
        ['OSPF Router ID', '10.20.0.1'],
      ]),
    )
    const communications = card(page, 'Communications')
    await expect(communications.locator('.port-chip', { hasText: 'Jitter' })).toHaveText(/3 ms/)

    const backup = await rows(card(page, 'Device Backup'))
    expect(backup).toEqual(
      expect.arrayContaining([
        ['Registered', 'Yes'],
        ['Last Job Status', 'Failed'],
        ['Failure Reason', 'SSH login refused by the device'],
      ]),
    )
  })

  test('no Ping row when the server does not collect it', async ({ page }) => {
    await page.goto('/infrastructure/395/status')
    await expect(card(page, 'Communications')).toBeVisible()
    await expect(card(page, 'Communications').locator('.p-skeleton')).toHaveCount(0)
    expect(await labels(card(page, 'Communications'))).not.toContain('Ping')
  })

  test('the strip Details hold state and polls, and stay open', async ({ page }) => {
    await page.goto('/infrastructure/502/status')
    const toggle = page.locator('.health-strip').getByRole('button', { name: 'Details' })
    const details = page.locator('.strip-details')

    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(details).toHaveCount(0)
    await expect(card(page, 'Polls')).toHaveCount(0)

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(details.locator('.strip-state-row', { hasText: 'Maintenance By' })).toContainText(
      'jsmith',
    )
    await expect(details.locator('.strip-state-row', { hasText: 'Boot Time' })).toBeVisible()
    const stateBox = await details.locator('.strip-state').boundingBox()
    const pollsBox = await details.locator('.strip-polls').boundingBox()
    expect(stateBox.x + stateBox.width).toBeLessThanOrEqual(pollsBox.x)
    const polls = details.locator('.strip-poll')
    await expect(polls).toHaveCount(4)
    await expect(polls.filter({ hasText: 'Instance Discovery' })).toContainText('running')
    await expect(polls.filter({ hasText: 'Topology' })).toContainText('never')

    await page.reload()
    await expect(page.locator('.strip-details')).toBeVisible()
  })
})

test.describe('on a server', () => {
  test.skip(useMocks, 'reads what the server collects')

  test('the Ping row shows what the server answers for the average', async ({ page, server }) => {
    const node = readTargets().node
    const document = await server.read(`/v1/objects/${node}`)
    if ('icmpStatistics' in document) {
      // Since netxms ecceb94e67 the document carries them and nothing else is asked.
      await page.goto(`/infrastructure/${node}/status`)
      const communications = card(page, 'Communications')
      await expect(communications).toBeVisible()
      if (document.icmpStatistics) {
        await expect(communications.locator('.port-chip', { hasText: 'Avg' })).toHaveText(
          new RegExp(`${document.icmpStatistics.average} ms`),
        )
      } else {
        expect(await labels(communications)).not.toContain('Ping')
      }
      return
    }
    const average = page.waitForResponse(
      (r) => r.url().includes('/query-metric?') && r.url().includes('ICMP.ResponseTime.Average'),
    )
    await page.goto(`/infrastructure/${node}/status`)
    const response = await average
    test.info().annotations.push({ type: 'ICMP average', description: String(response.status()) })
    const communications = card(page, 'Communications')

    if (response.ok()) {
      const { value } = await response.json()
      await expect(communications.locator('.port-chip', { hasText: 'Avg' })).toHaveText(
        new RegExp(`${value} ms`),
      )
    } else {
      await expect(communications.locator('.p-skeleton')).toHaveCount(0)
      expect(await labels(communications)).not.toContain('Ping')
    }
  })
})
