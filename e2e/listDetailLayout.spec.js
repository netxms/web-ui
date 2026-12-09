// A section's list and its detail sit side by side when there is room, and stack below 48rem of
// the section's width. The panes switch by a container query, which only a real layout runs.
// Every check only opens and goes back: nothing is written.
import { test, expect } from './fixtures.js'

// Log Parsers keeps one editor per parser type mounted; only the visible tab panel counts.
const scope = (page) =>
  page.locator('.layout-main .list-detail').filter({ visible: true }).first()
const list = (page) => scope(page).locator('.list-detail__list')
const detail = (page) => scope(page).locator('.list-detail__detail')

/**
 * Sections whose detail has no Back of its own get the layout's bar. `item` is the first list
 * entry; null when the server has none.
 */
const SECTIONS = [
  { path: 'script-library', item: '.script-item', back: 'All scripts' },
  { path: 'image-library', item: '.img-row[tabindex="0"]', back: 'All images' },
  { path: 'geographical-areas', item: 'button.area-row', back: 'All areas' },
  { path: 'log-parsers', item: '.settings-row', back: 'Settings and rules' },
]

test.describe('at 760 px', () => {
  test.use({ viewport: { width: 760, height: 900 } })

  test('Web Service Definitions: the list, the open item alone, its own Back', async ({
    page,
  }) => {
    await page.goto('/configuration/web-service-definitions')
    await expect(page.getByRole('button', { name: 'New definition' })).toBeVisible()
    await expect(detail(page)).toBeHidden()
    const listWidth = (await list(page).boundingBox()).width

    await page.getByRole('button', { name: 'New definition' }).click()
    await expect(list(page)).toBeHidden()
    await expect(detail(page)).toBeVisible()
    expect((await detail(page).boundingBox()).width).toBe(listWidth)

    await detail(page).getByRole('button', { name: 'Back' }).click()
    await expect(detail(page)).toBeHidden()
    await expect(list(page)).toBeVisible()
  })

  for (const { path, item, back } of SECTIONS) {
    test(`${path}: the list, the open item alone, then "${back}"`, async ({ page }) => {
      await page.goto(`/configuration/${path}`)
      // The fixtures deny Geographical Areas and serve no log parsers.
      const opened = await list(page)
        .waitFor({ timeout: 10_000 })
        .then(
          () => true,
          () => false,
        )
      test.skip(!opened, 'the section does not open here (rights or no data)')
      await expect(detail(page)).toBeHidden()
      const first = list(page).locator(item).first()
      await first.waitFor({ timeout: 10_000 }).catch(() => {})
      test.skip((await first.count()) === 0, 'nothing in this list on the server')

      await first.click()
      await expect(list(page)).toBeHidden()
      await expect(detail(page)).toBeVisible()

      await page.getByRole('button', { name: back }).click()
      await expect(detail(page)).toBeHidden()
      await expect(list(page)).toBeVisible()
    })
  }

  test('Server Configuration: the namespace column becomes a dropdown', async ({ page }) => {
    await page.goto('/configuration/server-config')
    await expect(page.getByRole('combobox', { name: 'Namespace' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Configuration namespaces' })).toBeHidden()
  })
})

test.describe('at 1440 px', () => {
  test('the list stays beside the detail', async ({ page }) => {
    await page.goto('/configuration/web-service-definitions')
    await expect(detail(page)).toBeVisible()

    await page.getByRole('button', { name: 'New definition' }).click()

    await expect(list(page)).toBeVisible()
    expect((await list(page).boundingBox()).width).toBe(300)
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeVisible()
  })

  test('Server Configuration keeps the namespace column', async ({ page }) => {
    await page.goto('/configuration/server-config')
    await expect(page.getByRole('navigation', { name: 'Configuration namespaces' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Namespace' })).toBeHidden()
  })
})
