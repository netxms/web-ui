// Below 1024 px the sidebar is a drawer over the view. Needs real layout: whether the drawer
// covers the view, and how much width the view keeps.
import { test, expect } from './fixtures.js'
import { useMocks } from './support.js'

const sidebar = (page) => page.locator('aside.app-sidebar')
const strip = (page) => page.getByRole('button', { name: 'Show sidebar' })
const section = (page, name) => sidebar(page).locator('.menu-item', { hasText: name })
const viewBox = (page) => page.locator('main').boundingBox()

test.describe('at 760 px', () => {
  test.use({ viewport: { width: 760, height: 900 } })

  test('the view keeps the width; the sidebar opens over it and closes on a pick', async ({
    page,
  }) => {
    await page.goto('/configuration/object-tools')
    await expect(strip(page)).toBeVisible()
    await expect(sidebar(page)).toBeHidden()
    const view = await viewBox(page)
    // 760 less the 90 px rail and the 36 px strip.
    expect(view.width).toBeGreaterThanOrEqual(630)

    await strip(page).click()
    await expect(sidebar(page)).toBeVisible()
    const drawer = await sidebar(page).boundingBox()
    expect(drawer.x + drawer.width).toBeGreaterThan(view.x + 200)
    expect((await viewBox(page)).x).toBe(view.x)

    await section(page, 'Mapping Tables').click()
    await expect(page).toHaveURL(/\/configuration\/mapping-tables$/)
    await expect(sidebar(page)).toBeHidden()
  })

  test('a ctrl-click opens a tab and leaves the drawer open; Escape closes it', async ({
    page,
    context,
  }) => {
    await page.goto('/configuration/object-tools')
    await strip(page).click()

    const opened = context.waitForEvent('page')
    await section(page, 'Mapping Tables').click({ modifiers: ['ControlOrMeta'] })
    await (await opened).close()
    await expect(page).toHaveURL(/\/configuration\/object-tools$/)
    await expect(sidebar(page)).toBeVisible()

    await section(page, 'Mapping Tables').focus()
    await page.keyboard.press('Escape')
    await expect(sidebar(page)).toBeHidden()
    await expect(strip(page)).toBeFocused()
  })

  test('a click beside the drawer closes it', async ({ page }) => {
    await page.goto('/configuration/object-tools')
    await strip(page).click()

    await page.mouse.click(700, 450)

    await expect(sidebar(page)).toBeHidden()
    await expect(page).toHaveURL(/\/configuration\/object-tools$/)
  })

  test('expanding a tree node keeps the drawer; opening an object closes it', async ({ page }) => {
    test.skip(!useMocks, 'serves its own tree')
    await page.goto('/infrastructure/502/overview')
    await strip(page).click()

    const parent = sidebar(page).locator('.tree-node-row[data-path="500-501"]')
    await parent.locator('.tree-toggle').click()
    await expect(sidebar(page)).toBeVisible()

    await parent.locator('.tree-toggle').click()
    await sidebar(page).locator('.tree-node-row[data-path="500-501-505"]').click()
    await expect(page).toHaveURL(/\/infrastructure\/505/)
    await expect(sidebar(page)).toBeHidden()
  })
})

test('at 1440 px the sidebar stays docked beside the view', async ({ page }) => {
  await page.goto('/configuration/object-tools')

  await expect(sidebar(page)).toBeVisible()
  await expect(strip(page)).toHaveCount(0)
  const drawer = await sidebar(page).boundingBox()
  expect((await viewBox(page)).x).toBeGreaterThanOrEqual(drawer.x + drawer.width)
})
