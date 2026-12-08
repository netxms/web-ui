// Configuration, Logs and Tools open on an overview; the rail then brings the account back to the
// item it last had open there, after a reload too, until it goes back to the overview.
import { test, expect } from './fixtures.js'
import { openPerspective, useMocks } from './support.js'

/**
 * The remembered item travels with the account's preferences; a reload must not outrun their
 * write. Fixtures serve no user variables, so there the session keeps them in the browser alone.
 */
function preferenceWrite(page) {
  if (useMocks) return Promise.resolve()
  return page.waitForRequest(
    (request) =>
      request.method() !== 'GET' && request.url().includes('webui.perspectives.lastItem'),
  )
}

async function reloadAtHome(page) {
  await openPerspective(page, 'Home')
  await expect(page).toHaveURL(/\/home$/)
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Perspectives' })).toBeVisible()
}

// What the account remembers from its own sessions would decide where the rail goes.
test.beforeEach(({ server }) => server.freshAccount())

test('Configuration opens on the overview, then on the section last open', async ({ page }) => {
  await page.goto('/configuration')
  await expect(page.getByRole('heading', { level: 1, name: 'Configuration' })).toBeVisible()
  await expect(page.locator('#sidebar-content .menu-item')).toHaveCount(0)

  const remembered = preferenceWrite(page)
  await page.locator('.catalog-card', { hasText: 'Object Tools' }).click()
  await expect(page).toHaveURL(/\/configuration\/object-tools$/)
  await remembered

  await reloadAtHome(page)
  await openPerspective(page, 'Configuration')
  await expect(page).toHaveURL(/\/configuration\/object-tools$/)

  const forgotten = preferenceWrite(page)
  await page.getByRole('link', { name: 'All sections' }).click()
  await expect(page).toHaveURL(/\/configuration$/)
  await forgotten

  await reloadAtHome(page)
  await openPerspective(page, 'Configuration')
  await expect(page).toHaveURL(/\/configuration$/)
})

test('Tools come back to the tool last open', async ({ page }) => {
  const remembered = preferenceWrite(page)
  await page.goto('/tools/object-query')
  await expect(page.locator('#sidebar-content .menu-item.active')).toHaveText('Find Object')
  await remembered

  await reloadAtHome(page)
  await openPerspective(page, 'Tools')
  await expect(page).toHaveURL(/\/tools\/object-query$/)
})

test('Logs come back to the log last open', async ({ page }) => {
  test.skip(useMocks, 'fixtures serve no logs')

  const remembered = preferenceWrite(page)
  await page.goto('/logs/EventLog')
  await expect(page.locator('#sidebar-content .menu-item.active')).toHaveText('Events')
  await remembered

  await reloadAtHome(page)
  await openPerspective(page, 'Logs')
  await expect(page).toHaveURL(/\/logs\/EventLog$/)
})
