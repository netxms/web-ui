// Changes made outside the page (straight through the WebAPI, as another console would) reach the
// Infrastructure tree and the header over the object change stream, without a reload.
import { test, expect } from './fixtures.js'
import { useMocks } from './support.js'

test.skip(useMocks, 'the mock server has no change stream')

const INFRASTRUCTURE_ROOT = 2
/** The server flushes changes about once a second; the margin is for a busy test server. */
const ARRIVAL = { timeout: 15_000 }

const row = (page, ...ids) => page.locator(`.tree-node-row[data-path="${ids.join('-')}"]`)

/** Resolves once the page's change stream has said `connected`: later changes reach it. */
function streamConnected(page) {
  return new Promise((resolve) => {
    page.on('websocket', (socket) => {
      if (!socket.url().includes('/objects/changes/stream/')) return
      socket.on('framereceived', (frame) => {
        if (String(frame.payload).includes('"connected"')) resolve(socket)
      })
    })
  })
}

test('a rename, unmanage and move made elsewhere show without a reload', async ({
  page,
  server,
}) => {
  const from = await server.createObject('Container', INFRASTRUCTURE_ROOT, 'from')
  const to = await server.createObject('Container', INFRASTRUCTURE_ROOT, 'to')
  const moved = await server.createObject('Container', from.id, 'moved')

  const connected = streamConnected(page)
  await page.goto(`/infrastructure/${moved.id}`)
  await connected
  const movedRow = row(page, from.id, moved.id)
  await expect(movedRow).toBeVisible()
  await page.evaluate(() => {
    window.__e2eNotReloaded = true
  })
  const treeReads = []
  page.on('request', (request) => {
    if (request.url().includes('/sub-tree')) treeReads.push(request.url())
  })

  const renamed = `${moved.name}-renamed`
  await server.write('PATCH', `/v1/objects/${moved.id}`, { name: renamed })
  await expect(movedRow.locator('.tree-node-name')).toHaveText(renamed, ARRIVAL)
  await expect(page.locator('.object-header-name')).toHaveText(renamed)
  expect(treeReads, 'a rename is patched into the tree, not reread').toEqual([])

  await server.write('POST', `/v1/objects/${moved.id}/set-managed`, { managed: false })
  await expect(movedRow.locator('.tree-node-unmanaged-badge')).toBeVisible(ARRIVAL)
  await expect(page.locator('.object-header-status')).toHaveText('Unmanaged')

  await server.write('POST', `/v1/objects/${moved.id}/move`, {
    oldParentId: from.id,
    newParentId: to.id,
  })
  await expect(movedRow).toHaveCount(0, ARRIVAL)
  const toRow = row(page, to.id)
  await expect(toRow).toHaveAttribute('aria-expanded', /true|false/)
  if ((await toRow.getAttribute('aria-expanded')) === 'false') {
    await toRow.locator('.tree-toggle').click()
  }
  await expect(row(page, to.id, moved.id)).toBeVisible()

  expect(await page.evaluate(() => window.__e2eNotReloaded)).toBe(true)
})
