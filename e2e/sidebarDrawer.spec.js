// The sidebar docks only where a default-width one leaves the view 48rem (1170 px with the 90 px
// rail), and is a drawer over the view below that. Needs real layout: whether the drawer covers
// the view, and how much width the view keeps.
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

test.describe('at 1100 px', () => {
  test.use({ viewport: { width: 1100, height: 900 } })

  test('a docked sidebar would leave the view under 48rem, so it is a drawer', async ({ page }) => {
    await page.goto('/configuration/object-tools')

    await expect(strip(page)).toBeVisible()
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

test('a wide sidebar gives way to the view in a narrower window, and comes back', async ({
  page,
}) => {
  // Wide enough that the cap does not hold the drag back.
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/configuration/object-tools')
  const handle = sidebar(page).getByRole('separator', { name: 'Resize sidebar' })
  const box = await handle.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + 200)
  await page.mouse.down()
  await page.mouse.move(box.x + 300, box.y + 200, { steps: 5 })
  await page.mouse.up()
  const wide = (await sidebar(page).boundingBox()).width
  expect(wide).toBeGreaterThan(500)

  await page.setViewportSize({ width: 1250, height: 900 })
  // 1250 less the 90 px rail, the view's 48rem and the main padding.
  await expect.poll(async () => (await sidebar(page).boundingBox()).width).toBe(360)

  await page.setViewportSize({ width: 1600, height: 900 })
  await expect.poll(async () => (await sidebar(page).boundingBox()).width).toBe(wide)
})
