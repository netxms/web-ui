// Selecting alarms and acting on them, on real layout and real focus, with alarms and state
// changes the test controls: nothing here reaches a server, and the account's saved columns stay
// out of the layout.
import { test, expect } from './fixtures.js'

const LONG_MESSAGE = `Package linux-firmware updated ${'from one version to another '.repeat(12)}`

const base = {
  source: 1,
  sourceName: 'web-01',
  zoneUIN: 0,
  repeatCount: 5,
  commentCount: 0,
  helpdeskReference: '',
  creationTime: '2026-11-04T08:00:00Z',
  lastChangeTime: '2026-11-04T08:00:00Z',
  ackByUserName: '',
  resolvedByUserName: '',
  categories: [],
}

const ALARMS = [
  { ...base, id: 1, state: 0, severity: 4, message: LONG_MESSAGE },
  { ...base, id: 2, state: 0, severity: 3, message: 'Node down' },
  { ...base, id: 3, state: 1, severity: 2, message: 'Link flapping' },
  { ...base, id: 4, state: 2, severity: 1, message: 'Disk almost full' },
]

const NODE = { id: 1, class: 'Node', name: 'web-01', category: 0, status: 0 }

/**
 * Fulfils the alarm routes; the returned list collects the state changes sent.
 *
 * @param {{ refuse?: Record<number, number> }} [options] - alarm id to the status its state
 *   changes answer instead of 204
 */
async function serveAlarms(page, alarms = ALARMS, { refuse = {} } = {}) {
  const changes = []
  await page.route(/\/api\/v1\/alarms(\?.*)?$/, (route) => {
    const details = route.request().url().includes('includeObjectDetails=true')
    return route.fulfill({
      json: details ? alarms.map((alarm) => ({ ...alarm, sourceObject: NODE })) : alarms,
    })
  })
  await page.route(/\/api\/v1\/alarms\/\d+$/, (route) =>
    route.fulfill({ json: { ...ALARMS[0], dci: 0, isSticky: false } }),
  )
  await page.route(/\/api\/v1\/alarms\/\d+\/(acknowledge|resolve|terminate)$/, (route) => {
    const [, id, action] = route
      .request()
      .url()
      .match(/alarms\/(\d+)\/(\w+)$/)
    changes.push(`${action} ${id}`)
    const status = refuse[id]
    return status
      ? route.fulfill({ status, json: { reason: 'Refused' } })
      : route.fulfill({ status: 204 })
  })
  return changes
}

const rows = (page) => page.locator('.alarms-table tbody tr:not(.app-table__expansion-row)')
const checkbox = (page, index) => rows(page).nth(index).getByRole('checkbox')
const selection = (page) => page.getByRole('group', { name: 'Selection' })
const menuItem = (page, name) => page.getByRole('menuitem', { name, exact: true })

test.beforeEach(async ({ page, server }) => {
  server.freshAccount()
  await page.setViewportSize({ width: 1600, height: 900 })
})

test('rows are as dense as Data Collection, and messages use the whole column', async ({
  page,
}) => {
  await serveAlarms(page)
  await page.goto('/alarms')
  await expect(rows(page)).toHaveCount(4)

  const heights = await rows(page).evaluateAll((list) =>
    list.map((row) => row.getBoundingClientRect().height),
  )
  for (const height of heights) expect(height).toBeLessThan(36)

  const message = rows(page).first().locator('.alarm-message')
  expect((await message.boundingBox()).width).toBeGreaterThan(400)
})

test('the source column shows the object icon', async ({ page }) => {
  await serveAlarms(page)
  await page.goto('/alarms')

  const icon = rows(page).first().locator('.alarm-source svg')
  await expect(icon).toBeVisible()
  expect((await icon.boundingBox()).width).toBeGreaterThan(10)
})

test('an action on a selection reaches the alarms it fits and reports them', async ({ page }) => {
  const changes = await serveAlarms(page)
  await page.goto('/alarms')

  await checkbox(page, 0).click()
  await checkbox(page, 1).click()
  await checkbox(page, 2).click()
  await expect(selection(page)).toContainText('3 selected')

  await selection(page).getByRole('button', { name: 'Acknowledge (2)' }).click()

  await expect(page.getByText('Acknowledged 2 alarms')).toBeVisible()
  expect(changes.toSorted()).toEqual(['acknowledge 1', 'acknowledge 2'])
  // The third did not fit, so it stays selected.
  await expect(selection(page)).toContainText('1 selected')
})

test('refusals are counted by reason, and the refused alarms stay selected', async ({ page }) => {
  await serveAlarms(page, ALARMS, { refuse: { 1: 409, 3: 404 } })
  await page.goto('/alarms')

  await checkbox(page, 0).click()
  await checkbox(page, 1).click()
  await checkbox(page, 2).click()
  await selection(page).getByRole('button', { name: 'Resolve (3)' }).click()

  await expect(page.getByText('Resolved 1 of 3 alarms')).toBeVisible()
  await expect(page.getByText('1: helpdesk ticket still open; 1: no longer exists')).toBeVisible()
  await expect(selection(page)).toContainText('2 selected')
})

test('terminating several asks first', async ({ page }) => {
  const changes = await serveAlarms(page)
  await page.goto('/alarms')

  await checkbox(page, 0).click()
  await checkbox(page, 1).click()
  await selection(page).getByRole('button', { name: 'Terminate (2)' }).click()

  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText('Terminate 2 alarms')
  expect(changes).toEqual([])

  await dialog.getByRole('button', { name: 'Terminate' }).click()
  await expect.poll(() => changes.length).toBe(2)
})

test('terminating one alarm asks first when its subordinates go with it', async ({ page }) => {
  const alarms = ALARMS.map((alarm) => (alarm.id === 3 ? { ...alarm, parentId: 2 } : alarm))
  const changes = await serveAlarms(page, alarms)
  await page.goto('/alarms')

  await rows(page).filter({ hasText: 'Node down' }).click({ button: 'right' })
  await menuItem(page, 'Terminate').click()

  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText('Terminate alarm')
  await expect(dialog).toContainText('Node down')
  await expect(dialog).toContainText('1 subordinate alarm will be terminated as well.')
  expect(changes).toEqual([])

  await dialog.getByRole('button', { name: 'Terminate' }).click()
  await expect.poll(() => changes).toEqual(['terminate 2'])
})

test('the keyboard selects, extends and clears', async ({ page }) => {
  await serveAlarms(page)
  await page.goto('/alarms')
  await expect(rows(page)).toHaveCount(4)

  await rows(page).first().focus()
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(selection(page)).toContainText('3 selected')
  await expect(rows(page).nth(2)).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(selection(page)).toHaveCount(0)

  await page.keyboard.press('Control+a')
  await expect(selection(page)).toContainText('4 selected')
})

test('the menu follows the selection', async ({ page }) => {
  await serveAlarms(page)
  await page.goto('/alarms')

  await rows(page).nth(3).click({ button: 'right' })
  await expect(menuItem(page, 'Details')).toBeVisible()
  await expect(menuItem(page, 'Object')).toBeVisible()
  await page.keyboard.press('Escape')

  await checkbox(page, 0).click()
  await checkbox(page, 1).click()
  await rows(page).nth(1).click({ button: 'right' })
  await expect(menuItem(page, 'Resolve (2)')).toBeVisible()
  await expect(menuItem(page, 'Details')).toHaveCount(0)
  await expect(menuItem(page, 'Object')).toHaveCount(0)
})

test('select all stays in the header while the rows scroll under it', async ({ page }) => {
  const many = Array.from({ length: 40 }, (_, i) => ({
    ...base,
    id: i + 1,
    state: 0,
    severity: 2,
    message: `Alarm ${i + 1}`,
  }))
  await serveAlarms(page, many)
  await page.setViewportSize({ width: 1600, height: 500 })
  await page.goto('/alarms')
  await expect(rows(page)).toHaveCount(40)

  await page.locator('.alarms-table .app-table-wrap').evaluate((el) => (el.scrollTop = 300))
  const selectAllCell = await page
    .locator('.alarms-table thead th.app-table__checkbox-th')
    .boundingBox()
  const lastHeaderCell = await page.locator('.alarms-table thead th').last().boundingBox()
  expect(Math.abs(selectAllCell.y - lastHeaderCell.y)).toBeLessThan(1)

  await page.getByRole('checkbox', { name: 'Select all rows on this page' }).click()
  await expect(selection(page)).toContainText('40 selected')
})
