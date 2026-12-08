// A wireless domain's zone: Properties > Zone and the Overview rows. On the fixtures zoning is on,
// 532 (Campus WLAN) is in zone 100 (DMZ, object 520), and zone 0 is "Default" (object 4); a
// wireless domain's PATCH reads back. On a server, the test creates its own domain.
import { test, expect } from './fixtures.js'
import { useMocks } from './support.js'

const DOMAIN = 532
const INFRASTRUCTURE_ROOT = 2
const INHERIT = 'Inherit from wireless controller'

const card = (page, title) =>
  page
    .locator('.info-card')
    .filter({ has: page.locator('.p-panel-title', { hasText: new RegExp(`^${title}$`) }) })

/** The value of the row with this label; textContent, as the labels are uppercased by CSS. */
const rowValue = (locator, label) =>
  locator
    .locator('.info-row')
    .filter({ has: locator.page().locator('dt', { hasText: new RegExp(`^${label}$`) }) })
    .locator('dd')

const zoneSelect = (page) => page.getByRole('combobox', { name: 'Zone of access points' })

async function pickZone(page, name) {
  await zoneSelect(page).click()
  await page.getByRole('option', { name }).click()
}

/** Bodies of the PATCHes to this object, in order. */
function patchesTo(page, id) {
  const bodies = []
  page.on('request', (request) => {
    if (
      request.method() === 'PATCH' &&
      new URL(request.url()).pathname.endsWith(`/objects/${id}`)
    ) {
      bodies.push(request.postDataJSON())
    }
  })
  return bodies
}

test.describe('on the fixtures', () => {
  test.skip(!useMocks, 'the fixtures hold the zones')

  test('the zone is chosen in Properties and shown in Identity', async ({ page }) => {
    const patches = patchesTo(page, DOMAIN)
    await page.goto(`/infrastructure/${DOMAIN}/status`)
    await expect(rowValue(card(page, 'Identity'), 'Zone')).toHaveText('DMZ (100)')

    await page.goto(`/infrastructure/${DOMAIN}/properties?section=wireless-domain-zone`)
    await expect(page.locator('legend', { hasText: 'Access Points' })).toBeVisible()
    await expect(zoneSelect(page)).toHaveText('DMZ (100)')
    await expect(page.getByText(/count as its duplicates and are deleted/)).toBeVisible()

    await zoneSelect(page).click()
    await expect(page.getByRole('option')).toHaveText([INHERIT, 'Default (0)', 'DMZ (100)'])
    await page.getByRole('option', { name: INHERIT }).click()
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.getByText('Unsaved changes')).toBeHidden()
    expect(patches.at(-1)).toMatchObject({ zoneUIN: -1 })

    await page.goto(`/infrastructure/${DOMAIN}/status`)
    await expect(rowValue(card(page, 'Identity'), 'Zone')).toHaveText(
      'Default (0), inherited from wireless controller',
    )

    // Back to the fixture's zone for the next run against the same dev server.
    await page.goto(`/infrastructure/${DOMAIN}/properties?section=wireless-domain-zone`)
    await pickZone(page, 'DMZ (100)')
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.getByText('Unsaved changes')).toBeHidden()
    expect(patches.at(-1)).toMatchObject({ zoneUIN: 100 })
  })

  test('nodes, subnets and zones name their zone', async ({ page }) => {
    await page.goto('/infrastructure/522/status')
    const zone = rowValue(card(page, 'Communications'), 'Zone')
    await expect(zone).toHaveText('DMZ (100)')
    await expect(zone.getByRole('link', { name: 'DMZ' })).toHaveAttribute(
      'href',
      '/infrastructure/520',
    )

    await page.goto('/infrastructure/505/status')
    await expect(rowValue(card(page, 'Communications'), 'Zone')).toHaveText('Default (0)')

    await page.goto('/infrastructure/521/status')
    await expect(rowValue(card(page, 'Identity'), 'Zone')).toHaveText('DMZ (100)')

    await page.goto('/infrastructure/520/status')
    await expect(rowValue(card(page, 'Identity'), 'Zone UIN')).toHaveText('100')
  })
})

test.describe('on a server', () => {
  test.skip(useMocks, 'the fixtures are covered above')

  test("a wireless domain's zone saves and reads back", async ({ page, server }) => {
    const { id } = await server.createObject('WirelessDomain', INFRASTRUCTURE_ROOT, 'wlan-zone')
    const created = await server.read(`/v1/objects/${id}`)
    test.skip(!('zoneUIN' in created), 'the server predates zones on wireless domains (354cdf9ab1)')
    const { options } = await server.read('/v1/server-info')
    test.skip(!options?.zoningEnabled, 'zoning is off on this server')
    expect(created.zoneUIN).toBe(-1)

    await page.goto(`/infrastructure/${id}/status`)
    // A domain without controllers has no effective zone; servers before 8ed882363f do not say.
    await expect(rowValue(card(page, 'Identity'), 'Zone')).toHaveText(
      'effectiveZoneUIN' in created
        ? 'None: no wireless controller, or controllers in different zones'
        : 'Inherited from wireless controller',
    )

    await page.goto(`/infrastructure/${id}/properties?section=wireless-domain-zone`)
    await expect(zoneSelect(page)).toHaveText(INHERIT)
    await zoneSelect(page).click()
    const zone = page.getByRole('option').nth(1)
    const label = await zone.textContent()
    const uin = Number(/\((-?\d+)\)$/.exec(label)[1])
    await zone.click()
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.getByText('Unsaved changes')).toBeHidden()
    await expect(page.locator('.save-error')).toHaveCount(0)
    expect((await server.read(`/v1/objects/${id}`)).zoneUIN).toBe(uin)

    await page.goto(`/infrastructure/${id}/status`)
    await expect(rowValue(card(page, 'Identity'), 'Zone')).toHaveText(label.trim())

    await page.goto(`/infrastructure/${id}/properties?section=wireless-domain-zone`)
    await pickZone(page, INHERIT)
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.getByText('Unsaved changes')).toBeHidden()
    expect((await server.read(`/v1/objects/${id}`)).zoneUIN).toBe(-1)
  })
})
