// Overview Inventory card: one line per firmware entry. On the fixtures 522 (fw-dmz-01) lists a
// main firmware and a nameless boot loader; 502 (web-01) has no `firmware`, as older servers.
import { test, expect } from './fixtures.js'
import { useMocks } from './support.js'

const FIREWALL_NODE = 522
const LINUX_NODE = 502

const inventoryRows = (page) =>
  page
    .locator('.info-card')
    .filter({ has: page.locator('.p-panel-title', { hasText: /^Inventory$/ }) })
    .locator('.info-row')

async function readRows(page) {
  await expect(inventoryRows(page).first()).toBeVisible()
  // textContent: the labels are uppercased by CSS.
  return inventoryRows(page).evaluateAll((rows) =>
    rows.map((row) => [
      row.querySelector('dt').textContent.trim(),
      row.querySelector('dd').textContent.trim(),
    ]),
  )
}

test.describe('on the fixtures', () => {
  test.skip(!useMocks, 'live firmware appears only after a configuration poll')

  test('firmware lines follow Driver, labelled by role', async ({ page }) => {
    await page.goto(`/infrastructure/${FIREWALL_NODE}/status`)
    const rows = await readRows(page)
    const labels = rows.map(([label]) => label)
    const driverAt = labels.indexOf('Driver')

    expect(rows.slice(driverAt + 1, driverAt + 3)).toEqual([
      ['Firmware', 'FortiOS 7.4.3'],
      ['Boot Loader', '05000012'],
    ])
  })

  test('a node without firmware shows no firmware line', async ({ page }) => {
    await page.goto(`/infrastructure/${LINUX_NODE}/status`)
    const labels = (await readRows(page)).map(([label]) => label)
    expect(labels).toContain('Driver')
    expect(labels.filter((label) => /Firmware|Boot Loader/.test(label))).toEqual([])
  })
})
