// Object status follows alarms without a reload: once an alarm is resolved, its source and the
// source's ancestors are read again and the tree and header take the status the server
// recalculated. The test answers the resolve and serves those statuses itself, so the mock
// server's alarms stay as they were for the other specs.
import { test, expect } from './fixtures.js'
import { useMocks } from './support.js'

test.skip(!useMocks, 'resolving an alarm on a server would change it')

/** Hall A, Major because of its rack. */
const ROOM = 2090000030
const ROOM_PATH = '2090000001-2090000030'
/** A05, Major from the outstanding alarm below. */
const RACK = 2090000105
const ALARM = 2090000901

const treeRow = (page, path) => page.locator(`.tree-node-row[data-path="${path}"]`)

test('resolving an alarm clears its source in the tree and the header', async ({ page }) => {
  let resolved = false
  const reread = new Set()
  await page.route(/\/api\/v1\/alarms(\?.*)?$/, async (route) => {
    const response = await route.fetch()
    const alarms = await response.json()
    const json = alarms.map((alarm) =>
      resolved && alarm.id === ALARM ? { ...alarm, state: 2 } : alarm,
    )
    await route.fulfill({ response, json })
  })
  await page.route(`**/api/v1/alarms/${ALARM}/resolve`, (route) => {
    resolved = true
    return route.fulfill({ status: 204 })
  })
  await page.route(new RegExp(`/api/v1/objects/(${RACK}|${ROOM})(\\?.*)?$`), async (route) => {
    const response = await route.fetch()
    const object = await response.json()
    if (resolved) reread.add(object.id)
    await route.fulfill({ response, json: resolved ? { ...object, status: 0 } : object })
  })

  await page.goto(`/infrastructure/${ROOM}/alarms`)
  const roomRow = treeRow(page, ROOM_PATH)
  await expect(roomRow).toHaveAttribute('aria-expanded', 'false')
  await roomRow.locator('.tree-toggle').click()
  const rackDot = treeRow(page, `${ROOM_PATH}-${RACK}`).locator('.tree-node-status')
  await expect(rackDot).toBeVisible()
  await expect(page.locator('.object-header-status')).toHaveText('Major')

  const alarmRow = page
    .locator('.alarms-table tbody tr:not(.app-table__expansion-row)')
    .filter({ hasText: 'Inlet temperature 30.8' })
  await alarmRow.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Resolve', exact: true }).click()

  await expect(rackDot).toHaveCount(0)
  await expect(page.locator('.object-header-status')).toHaveText('Normal')
  expect([...reread].toSorted()).toEqual([ROOM, RACK])
})
