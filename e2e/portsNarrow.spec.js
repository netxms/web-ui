// Port boxes scale from 5rem down to 3.25rem to fit the switch's columns; past that the slot
// scrolls, fades at the cut edge and names the ports in view. Below 48rem of the view the detail
// panel goes under the ports. Needs real layout for all of it.
import fs from 'node:fs'
import { test, expect } from './fixtures.js'
import { readTargets, useMocks } from './support.js'

const REM = 16
const FLOOR = 3.25 * REM
const CEILING = 5 * REM
const LABELS_FROM = 4 * REM

/** 28 front-panel ports on the fixture's first interface, two of them down. */
function fixturePorts() {
  const [base] = JSON.parse(fs.readFileSync('mocks/v1/objects/502/children.json', 'utf-8'))
  return Array.from({ length: 28 }, (_, i) => ({
    ...base,
    id: 9001 + i,
    name: `ge-0/0/${i + 1}`,
    flags: { physicalPort: true },
    physicalLocation: { chassis: 1, module: 0, pic: 0, port: i + 1 },
    adminState: 1,
    operState: [6, 17].includes(i) ? 2 : 1,
  }))
}

/** The fixtures have no switch: node 502 becomes a 28-port one, two rows, numbered 1 3 5 / 2 4 6. */
async function fakeSwitch(page, id, ports = fixturePorts()) {
  const asSwitch = (doc) =>
    doc?.id === id
      ? { ...doc, capabilities: { ...doc.capabilities, isBridge: true }, portRowCount: 2, portNumberingScheme: 4 }
      : doc
  await page.route('**/api/v1/objects/details', async (route) => {
    const response = await route.fetch()
    // The fixtures have no batch endpoint; the console then reads objects one by one.
    if (!response.ok()) return route.fulfill({ response })
    const body = await response.json()
    await route.fulfill({ response, json: { ...body, objects: (body.objects ?? []).map(asSwitch) } })
  })
  await page.route(`**/api/v1/objects/${id}`, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: asSwitch(await response.json()) })
  })
  await page.route(
    (url) => url.pathname.endsWith(`/v1/objects/${id}/children`) && url.searchParams.get('class') === 'Interface',
    (route) => route.fulfill({ json: ports }),
  )
}

const slot = (page) => page.locator('.port-slot').first()
const body = (page) => slot(page).locator('.port-slot__body')
const count = (page) => slot(page).locator('.port-slot__count')
const boxes = (page) => slot(page).locator('.port-box[data-port-id]')

async function openPorts(page, ports) {
  const { bridge } = readTargets()
  test.skip(!bridge, 'the server has no switch')
  if (useMocks) await fakeSwitch(page, bridge, ports)
  await page.goto(`/infrastructure/${bridge}/ports`)
  const first = boxes(page).first()
  const empty = page.getByText('No physical port data available for this switch.')
  await expect(first.or(empty)).toBeVisible({ timeout: 30_000 })
  test.skip(await empty.isVisible(), 'the switch reports no physical ports')
}

/** Box width, whether the slot scrolls, and whether the words show (a sr-only label is 1px). */
async function measure(page) {
  return slot(page).evaluate((el) => {
    const scroller = el.querySelector('.port-slot__body')
    const box = el.querySelector('.port-box[data-port-id]')
    return {
      width: box.getBoundingClientRect().width,
      scrolls: scroller.scrollWidth > scroller.clientWidth + 1,
      words: box.querySelector('.port-box__status-label').getBoundingClientRect().width > 1,
    }
  })
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})

test('boxes scale between 3.25rem and 5rem, scroll only at the floor, and drop their words below 4rem', async ({
  page,
}) => {
  await openPorts(page)
  for (const width of [1920, 1440, 1100, 760]) {
    await page.setViewportSize({ width, height: 900 })
    await expect
      .poll(async () => {
        const m = await measure(page)
        return m.width >= FLOOR - 0.5 && m.width <= CEILING + 0.5
      }, { message: `${width} px: box within the floor and ceiling` })
      .toBe(true)
    const m = await measure(page)
    expect(m.words, `${width} px: words on a ${m.width} px box`).toBe(m.width >= LABELS_FROM)
    if (m.scrolls) {
      expect(m.width, `${width} px scrolls`).toBeCloseTo(FLOOR, 0)
      await expect(count(page)).toHaveText(/^Ports? [\d, -]+ of \d+$/)
      await expect(body(page)).toHaveClass(/port-slot__body--cut-right/)
    } else {
      await expect(count(page)).toHaveText(/^\d+ ports?$/)
      await expect(body(page)).not.toHaveClass(/--cut-/)
    }
  }
  // The words stay in the accessible name when they are hidden.
  await expect(boxes(page).first()).toHaveAccessibleName(/^(Up|Down|Unknown|Testing|Dormant|N\/P)/)
})

test.describe('at 760 px', () => {
  test.use({ viewport: { width: 760, height: 900 } })

  test('the slot scrolls with a cue and names the ports in view; the detail sits under the ports', async ({
    page,
  }) => {
    await openPorts(page)
    const panel = page.locator('.ports-panel')
    const placeholder = page.getByText('Select a port to view details')
    const panelBox = await panel.boundingBox()
    expect((await placeholder.boundingBox()).y).toBeGreaterThan(panelBox.y + panelBox.height - 1)

    test.skip(!(await measure(page)).scrolls, 'every port fits at 760 px')
    const before = await count(page).textContent()
    expect(before).toMatch(/^Ports? .* of (\d+)$/)
    const total = Number(before.match(/of (\d+)$/)[1])

    await body(page).evaluate((el) => (el.scrollLeft = el.scrollWidth))
    await expect(body(page)).toHaveClass(/port-slot__body--cut-left/)
    await expect(body(page)).not.toHaveClass(/port-slot__body--cut-right/)
    await expect(count(page)).not.toHaveText(before)
    if (useMocks) await expect(count(page)).toHaveText(new RegExp(`-${total} of ${total}$`))

    const last = boxes(page).last()
    const name = (await last.getAttribute('title')).split('\n')[0]
    await last.click()
    const detail = page.locator('.ports-detail')
    await expect(detail.locator('.ports-detail__name')).toHaveText(name)
    expect((await detail.boundingBox()).y).toBeGreaterThan(panelBox.y + panelBox.height - 1)
  })
})

test('a split port is divided into lanes within its place; ports sharing a location get a box each', async ({
  page,
}) => {
  test.skip(!useMocks, 'needs a switch with a split port')
  const ports = fixturePorts().slice(0, 6)
  const [base] = ports
  const at = (id, name, port, lane) => ({
    ...base,
    id,
    name,
    physicalLocation: { chassis: 1, module: 0, pic: 0, port, ...(lane && { lane }) },
  })
  ports.push(...[1, 2, 3, 4].map((lane) => at(9100 + lane, `Eth1/7/${lane}`, 7, lane)))
  ports.push(at(9201, 'Te0/8', 8), at(9202, 'Gi0/8', 8))
  await openPorts(page, ports)

  for (const width of [1440, 760]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(boxes(page)).toHaveCount(12)
    const split = slot(page).locator('.port-cell--split')
    await expect(split).toHaveCount(1)
    const cell = await split.boundingBox()
    const plain = await slot(page).locator('.port-cell').first().boundingBox()
    expect(cell.width).toBeCloseTo(plain.width, 0)
    expect(cell.height).toBeCloseTo(plain.height, 0)
    for (const lane of await split.locator('.port-box').all()) {
      const box = await lane.boundingBox()
      expect(box.width).toBeGreaterThan(cell.width / 2 - 2)
      expect(box.height).toBeGreaterThan(cell.height / 3)
      expect(box.y + box.height).toBeLessThanOrEqual(cell.y + cell.height + 0.5)
    }
  }

  const name = page.locator('.ports-detail__name')
  for (const [id, text] of [[9103, 'Eth1/7/3'], [9201, 'Te0/8'], [9202, 'Gi0/8']]) {
    await slot(page).locator(`[data-port-id="${id}"]`).click()
    await expect(name).toHaveText(text)
  }
})
