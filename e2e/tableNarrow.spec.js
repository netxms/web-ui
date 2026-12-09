// A table that fills its pane stops shrinking its columns at a floor (6rem, or a narrower
// column's own width) and scrolls sideways past it, its leading columns pinned at the left. Needs
// real layout for the widths and the sticky cells.
import { test, expect } from './fixtures.js'
import { readTargets } from './support.js'

const liveTable = (page) => page.locator('.app-table').first()
const wrap = (page) => page.locator('.app-table-wrap').first()
const header = (page, label) =>
  liveTable(page)
    .locator('thead th')
    .filter({ hasText: new RegExp(`^${label}`) })

test.describe('at 760 px', () => {
  test.use({ viewport: { width: 760, height: 900 } })

  test('Live Data keeps its columns readable, scrolls, and keeps ID and Description in view', async ({
    page,
  }) => {
    await page.goto(`/infrastructure/${readTargets().dciNode}/dcis`)
    await expect(liveTable(page).locator('tbody tr').first()).toBeVisible()

    // ID keeps its own 70 px, the other named columns 6rem; the checkbox, expander and actions
    // columns (no label) keep theirs.
    const widths = await liveTable(page)
      .locator('thead th')
      .evaluateAll((ths) =>
        ths
          .filter((th) => th.textContent.trim() && th.textContent.trim() !== 'Expand')
          .map((th) => [th.textContent.trim(), th.getBoundingClientRect().width]),
      )
    for (const [label, width] of widths) {
      expect(width, label).toBeGreaterThanOrEqual(label.startsWith('ID') ? 69 : 95)
    }
    const overflow = await wrap(page).evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow).toBeGreaterThan(0)

    const description = await header(page, 'Description').boundingBox()
    const value = await header(page, 'Value').boundingBox()
    await wrap(page).evaluate((el) => (el.scrollLeft = el.scrollWidth))
    await expect(wrap(page)).toHaveClass(/app-table-wrap--scrolled-sideways/)

    expect((await header(page, 'Description').boundingBox()).x).toBe(description.x)
    expect((await header(page, 'Value').boundingBox()).x).toBeLessThan(value.x)
    // The account may group the rows, so the first row can be a group's.
    const firstRow = liveTable(page)
      .locator('tbody tr:not(.app-table__group-row, .app-table__expansion-row)')
      .first()
    const firstDescription = firstRow.locator('td').nth(3)
    expect((await firstDescription.boundingBox()).x).toBe(description.x)
  })

  test('a group label stays in view while the table scrolls sideways', async ({ page }) => {
    await page.goto(`/infrastructure/${readTargets().dciNode}/dcis`)
    await expect(liveTable(page).locator('tbody tr').first()).toBeVisible()
    await page.getByRole('combobox', { name: 'Group by' }).click()
    await page.getByRole('option', { name: 'Status' }).click()

    const label = liveTable(page).locator('.app-table__group-label').first()
    await expect(label).toBeVisible()
    const before = await label.boundingBox()
    await wrap(page).evaluate((el) => (el.scrollLeft = el.scrollWidth))
    await expect(wrap(page)).toHaveClass(/app-table-wrap--scrolled-sideways/)

    expect((await label.boundingBox()).x).toBe(before.x)
  })
})

test('at 1440 px Live Data fills the pane without scrolling sideways', async ({ page }) => {
  await page.goto(`/infrastructure/${readTargets().dciNode}/dcis`)
  await expect(liveTable(page).locator('tbody tr').first()).toBeVisible()

  const { scrollWidth, clientWidth } = await wrap(page).evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }))
  expect(scrollWidth).toBe(clientWidth)
})
