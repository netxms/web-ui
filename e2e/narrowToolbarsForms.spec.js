// Toolbars and forms fold by the width of their view, from real layout: below 32rem a toolbar
// button keeps only its icon, named by its label (a primary action keeps the label), and a form's
// labels go above their fields. Writes nothing.
import { test, expect } from './fixtures.js'
import { readTargets } from './support.js'

const runner = (page) => page.locator('.runner-toolbar')
const execute = (page) => runner(page).getByRole('button', { name: 'Execute', exact: true })
const clearOutput = (page) => runner(page).getByRole('button', { name: 'Clear Output' })

async function openScriptRunner(page) {
  await page.goto(`/infrastructure/${readTargets().node}/script`)
  await expect(execute(page)).toBeVisible()
}

/** Where the Name label of a new web service definition sits against its field. */
async function nameLabelPlacement(page) {
  await page.goto('/configuration/web-service-definitions')
  await page.getByRole('button', { name: 'New definition' }).click()
  const field = page.locator('#ws-name')
  await expect(field).toBeVisible()
  const label = (await page.locator('label[for="ws-name"]').boundingBox()) ?? {}
  const input = await field.boundingBox()
  return { beside: label.x + label.width <= input.x, above: label.y + label.height <= input.y }
}

test('at 1440 px toolbar buttons show their labels and form labels sit beside their fields', async ({
  page,
}) => {
  await openScriptRunner(page)
  await expect(clearOutput(page)).toHaveText('Clear Output')

  expect(await nameLabelPlacement(page)).toEqual({ beside: true, above: false })
})

test.describe('at 600 px', () => {
  // Below the 760 px design target, but the quickest way to a view under 32rem.
  test.use({ viewport: { width: 600, height: 900 } })

  test('toolbar buttons keep only their icon, the primary action its label', async ({ page }) => {
    await openScriptRunner(page)
    expect((await page.locator('main').boundingBox()).width).toBeLessThan(512)

    await expect(clearOutput(page)).toHaveText('')
    await expect(clearOutput(page).locator('.p-button-icon')).toBeVisible()
    await expect(execute(page)).toHaveText('Execute')
  })

  test('form labels sit above their fields', async ({ page }) => {
    expect(await nameLabelPlacement(page)).toEqual({ beside: false, above: true })
  })
})
