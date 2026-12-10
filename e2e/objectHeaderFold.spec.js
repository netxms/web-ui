// The object header and the view tab bar fold by their own width: below 48rem the chips keep only
// their icon (status its dot) and "+ N more" becomes + with a badge; below 32rem Poll and Tools
// move to the top of the Actions menu. The widths come from real layout.
import { test, expect } from './fixtures.js'
import { readTargets } from './support.js'

const header = (page) => page.locator('.object-header')
const status = (page) => header(page).locator('.object-header-status')
const name = (page) => header(page).locator('.object-header-name')
const pollButton = (page) => header(page).getByRole('button', { name: 'Poll', exact: true })
const manageViews = (page) => page.getByRole('button', { name: /^Manage views/ })
const overview = () => `/infrastructure/${readTargets().node}/overview`

test('at 1440 px the header and the tab bar are as wide as they come', async ({ page }) => {
  await page.goto(overview())
  await expect(status(page)).toBeVisible()

  expect((await status(page).boundingBox()).width).toBeGreaterThan(30)
  await expect(pollButton(page)).toBeVisible()
  const label = await manageViews(page).getAttribute('aria-label')
  if (label.endsWith('more)')) await expect(manageViews(page)).toContainText('more')
})

test.describe('at 760 px', () => {
  test.use({ viewport: { width: 760, height: 900 } })

  test('the status is a dot named in its tooltip, and the name keeps its room', async ({
    page,
  }) => {
    await page.goto(overview())
    await expect(status(page)).toBeVisible()
    const statusText = (await status(page).textContent()).trim()

    const dot = await status(page).boundingBox()
    expect(dot.width).toBeLessThanOrEqual(14)
    await status(page).hover()
    await expect(page.locator('.p-tooltip')).toHaveText(statusText)

    const { width, full } = await name(page).evaluate((el) => ({
      width: el.getBoundingClientRect().width,
      full: el.scrollWidth,
    }))
    expect(width).toBeGreaterThanOrEqual(Math.min(128, full) - 1)
    await expect(pollButton(page)).toBeVisible()
  })

  test('"+ N more" is a + with the count in a badge', async ({ page }) => {
    await page.goto(overview())
    await expect(status(page)).toBeVisible()
    const moreCount = async () =>
      /\((\d+) more\)$/.exec(await manageViews(page).getAttribute('aria-label'))?.[1]
    test.skip(!(await moreCount()), 'every view already has a tab')

    // The count changes while the object's views load; the badge has to follow the label.
    await expect
      .poll(
        async () =>
          (await manageViews(page).locator('.p-badge').textContent()) === (await moreCount()),
      )
      .toBe(true)
    await expect(manageViews(page)).not.toContainText('more')
  })
})

test.describe('at 640 px', () => {
  // Below the 760 px design target, but the quickest way to a header under 32rem.
  test.use({ viewport: { width: 640, height: 900 } })

  test('Poll leaves the header for the top of Actions', async ({ page }) => {
    await page.goto(overview())
    await expect(status(page)).toBeVisible()
    await expect(pollButton(page)).toHaveCount(0)

    await header(page).getByRole('button', { name: 'Actions' }).click()
    await expect(page.getByRole('menuitem').first()).toContainText('Poll')
  })

  // Below PrimeVue's 960 px breakpoint a submenu opens inside the menu, which then grows.
  test('Actions stops at the bottom of the window and scrolls once Tools opens inside it', async ({
    page,
  }) => {
    await page.goto(overview())
    await expect(status(page)).toBeVisible()
    await header(page).getByRole('button', { name: 'Actions' }).click()
    const tools = page.getByRole('menuitem', { name: 'Tools', exact: true })
    test.skip(!(await tools.count()), 'the node has no object tools')
    await tools.click()

    const menu = page.locator('.p-contextmenu')
    await expect(menu.getByRole('menuitem').nth(2)).toBeVisible()
    const { bottom, overflowY } = await menu.evaluate((el) => ({
      bottom: el.getBoundingClientRect().bottom,
      overflowY: getComputedStyle(el).overflowY,
    }))
    expect(bottom).toBeLessThanOrEqual(page.viewportSize().height)
    expect(overflowY).toBe('auto')
  })
})
