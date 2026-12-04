// Decommission and date change of a node; recommissioning is left to the server console. On the fixtures 512 (db-replica) is
// decommissioned and 505 (web-02) is not; the route mocks answer like the server without changing
// either fixture.
import { test, expect } from './fixtures.js'
import { useMocks } from './support.js'

const ACTIVE_NODE = 505
const DECOMMISSIONED_NODE = 512
const INFRASTRUCTURE_ROOT = 2

const header = (page) => page.locator('.object-header')
const menuItem = (page, name) => page.getByRole('menuitem', { name, exact: true })
const dialog = (page) => page.getByRole('dialog', { name: 'Decommission Node' })

async function openHeaderMenu(page) {
  await header(page).getByRole('button', { name: 'Actions' }).click()
}

/** Bodies of the POSTs to a node route, in order. */
function postsTo(page, route) {
  const bodies = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith(`/${route}`)) {
      bodies.push(request.postDataJSON())
    }
  })
  return bodies
}

test.describe('on the fixtures', () => {
  test.skip(!useMocks, 'the fixtures hold a decommissioned node')

  test('Decommission... sends the server default and reports the date', async ({ page }) => {
    const bodies = postsTo(page, 'decommission')
    await page.goto(`/infrastructure/${ACTIVE_NODE}/overview`)
    await openHeaderMenu(page)
    await menuItem(page, 'Decommission...').click()

    await expect(dialog(page)).toContainText('web-02.dc-alpha.example.com becomes unmanaged now')
    await expect(dialog(page).getByRole('button', { name: 'Recommission' })).toHaveCount(0)
    await dialog(page).getByRole('button', { name: 'Decommission', exact: true }).click()

    await expect(page.getByText('web-02.dc-alpha.example.com decommissioned')).toBeVisible()
    await expect(page.getByText(/The server deletes it on/)).toBeVisible()
    await expect(dialog(page)).toBeHidden()
    expect(bodies).toEqual([{ clearIpAddresses: false }])
  })

  test('a specific date is required, and Clear IP addresses goes along', async ({ page }) => {
    const bodies = postsTo(page, 'decommission')
    await page.goto(`/infrastructure/${ACTIVE_NODE}/overview`)
    await openHeaderMenu(page)
    await menuItem(page, 'Decommission...').click()

    const submit = dialog(page).getByRole('button', { name: 'Decommission', exact: true })
    await dialog(page).getByRole('button', { name: 'Specific date' }).click()
    await expect(dialog(page).getByRole('combobox', { name: 'Date' })).toBeVisible()
    await expect(submit).toBeDisabled()

    await dialog(page).getByRole('button', { name: 'Server default' }).click()
    await expect(submit).toBeEnabled()
    await dialog(page).getByLabel('Clear IP addresses from node and interfaces').check()
    await submit.click()

    await expect(dialog(page)).toBeHidden()
    expect(bodies).toEqual([{ clearIpAddresses: true }])
  })

  test('a decommissioned node says so, and its dialog only moves the date', async ({ page }) => {
    await page.goto(`/infrastructure/${DECOMMISSIONED_NODE}/overview`)
    await expect(header(page).getByText('Decommissioned')).toBeVisible()
    await expect(page.locator('.health-strip').getByText('Decommissioned')).toBeVisible()

    await openHeaderMenu(page)
    await expect(menuItem(page, 'Manage')).toHaveCount(0)
    await menuItem(page, 'Decommission...').click()

    await expect(dialog(page)).toContainText('already decommissioned')
    await expect(
      dialog(page).getByRole('button', { name: 'Decommission', exact: true }),
    ).toHaveCount(0)
    await expect(dialog(page)).toContainText('server console')
    await expect(dialog(page).getByRole('button', { name: 'Recommission' })).toHaveCount(0)
    await expect(dialog(page).getByRole('button', { name: 'Change date' })).toBeVisible()
  })

  test('Change date on a decommissioned node decommissions it again', async ({ page }) => {
    const bodies = postsTo(page, 'decommission')
    await page.goto(`/infrastructure/${DECOMMISSIONED_NODE}/overview`)
    await openHeaderMenu(page)
    await menuItem(page, 'Decommission...').click()
    await dialog(page).getByRole('button', { name: 'Change date' }).click()

    await expect(
      page.getByText('db-replica.dc-alpha.example.com: deletion date changed'),
    ).toBeVisible()
    expect(bodies).toEqual([{ clearIpAddresses: false }])
  })

  test('the dialog names the deletion date the server holds', async ({ page }) => {
    await page.goto(`/infrastructure/${DECOMMISSIONED_NODE}/overview`)
    await openHeaderMenu(page)
    await menuItem(page, 'Decommission...').click()
    await expect(dialog(page)).toContainText(/scheduled for deletion on \S/)
  })

  test('another decommissioned row is marked and offers no Manage', async ({ page }) => {
    // db-primary, beside db-replica in db-cluster, so the tree opens on both.
    await page.goto('/infrastructure/509/overview')
    const row = page.locator('.tree-node-row').filter({ hasText: 'db-replica' })
    await expect(row).toContainText('[Decommissioned]')
    await row.click({ button: 'right' })
    await expect(menuItem(page, 'Decommission...')).toBeVisible()
    await expect(menuItem(page, 'Manage')).toHaveCount(0)
  })

  test("the open decommissioned node's tree row hides Manage", async ({ page }) => {
    await page.goto(`/infrastructure/${DECOMMISSIONED_NODE}/overview`)
    await expect(header(page).getByText('Decommissioned')).toBeVisible()

    await page.locator('.tree-node-row.selected').click({ button: 'right' })
    await expect(menuItem(page, 'Decommission...')).toBeVisible()
    await expect(menuItem(page, 'Manage')).toHaveCount(0)
  })
})

test.describe('on a server', () => {
  test.skip(useMocks, 'the fixtures keep no state')

  test('a node is decommissioned, and its dialog then moves the date', async ({ page, server }) => {
    const { id, name } = await server.createObject('Node', INFRASTRUCTURE_ROOT, 'decommission')
    await page.goto(`/infrastructure/${id}/overview`)
    await expect(header(page)).toContainText(name)

    await openHeaderMenu(page)
    await menuItem(page, 'Decommission...').click()
    await dialog(page).getByRole('button', { name: 'Decommission', exact: true }).click()
    await expect(page.getByText(`${name} decommissioned`)).toBeVisible()
    await expect(header(page).getByText('Decommissioned')).toBeVisible()
    expect((await server.read(`/v1/objects/${id}`)).state.decommissioned).toBe(true)

    await openHeaderMenu(page)
    await expect(menuItem(page, 'Manage')).toHaveCount(0)
    await menuItem(page, 'Decommission...').click()
    await expect(dialog(page)).toContainText('already decommissioned')
    await expect(dialog(page).getByRole('button', { name: 'Recommission' })).toHaveCount(0)
    await dialog(page).getByRole('button', { name: 'Change date' }).click()
    await expect(page.getByText(`${name}: deletion date changed`)).toBeVisible()
    expect((await server.read(`/v1/objects/${id}`)).state.decommissioned).toBe(true)
  })
})
