import { describe, it, expect, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import PortSlot from '@/components/objects/PortSlot.vue'

function port(number, { id = 1000 + number, lane } = {}) {
  return {
    id,
    name: `ge-0/0/${number}`,
    status: 0,
    operState: 1,
    adminState: 1,
    physicalLocation: {
      chassis: 1,
      module: 1,
      pic: 0,
      port: number,
      ...(lane != null && { lane }),
    },
  }
}

/** Two rows, column-major as a switch numbers them: 1 3 5 7 / 2 4 6 8, the last place empty. */
const grid = [
  [[port(1)], [port(3)], [port(5)], [port(7)]],
  [[port(2)], [port(4)], [port(6)], null],
]

/**
 * jsdom has no layout: boxes are 50px wide, 4px apart from x = 8 less `scroll`, in a `viewWidth`
 * scroller at x = 0.
 */
function stubLayout(viewWidth) {
  const layout = { viewWidth, scroll: 0 }
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () {
    return this.classList.contains('port-slot__body') ? layout.viewWidth : 0
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
    const cell = this.parentElement
    const column = this.dataset.portId ? [...cell.parentElement.children].indexOf(cell) : 0
    const left = this.dataset.portId ? 8 + column * 54 - layout.scroll : 0
    return { left, right: left + 50, top: 0, bottom: 50, width: 50, height: 50 }
  })
  return layout
}

function mountSlot(props = {}) {
  return mount(PortSlot, { props: { label: 'Main', grid, ...props } })
}

const body = (wrapper) => wrapper.get('.port-slot__body')

describe('PortSlot', () => {
  afterEach(() => vi.restoreAllMocks())

  it('draws a box per place: number, words, tooltip; an empty place is a disabled blank', async () => {
    const wrapper = mountSlot()
    const boxes = wrapper.findAll('button.port-box')
    expect(boxes).toHaveLength(8)
    expect(boxes[0].attributes('title')).toBe('ge-0/0/1\nUp, Normal')
    expect(boxes[0].text()).toContain('1')
    expect(boxes[0].text()).toContain('Up')
    expect(boxes[7].attributes('disabled')).toBeDefined()
    expect(boxes[7].attributes('data-port-id')).toBeUndefined()

    await boxes[1].trigger('click')
    expect(wrapper.emitted('select')[0][0].id).toBe(1003)
  })

  it('divides the place of a split port into a selectable box per lane, under one number', async () => {
    const lanes = [1, 2, 3, 4].map((lane) => port(49, { id: 2000 + lane, lane }))
    const wrapper = mountSlot({ grid: [[[port(48)], lanes]], selectedId: 2003 })
    const [plain, split] = wrapper.findAll('.port-cell')
    expect(plain.classes()).not.toContain('port-cell--split')
    expect(split.classes()).toContain('port-cell--split')
    expect(split.get('.port-cell__num').text()).toBe('49')
    expect(split.findAll('.port-box__num').map((n) => n.text())).toEqual(['1', '2', '3', '4'])
    expect(split.get('[data-port-id="2003"]').classes()).toContain('port-box--selected')
    expect(wrapper.get('.port-slot__count').text()).toBe('5 ports')

    await split.get('[data-port-id="2002"]').trigger('click')
    expect(wrapper.emitted('select')[0][0].id).toBe(2002)
  })

  it('draws a split port with one known lane as an ordinary box', () => {
    const wrapper = mountSlot({ grid: [[[port(49, { lane: 1 })]]] })
    expect(wrapper.find('.port-cell--split').exists()).toBe(false)
    expect(wrapper.get('.port-box__num').text()).toBe('49')
  })

  it('marks the selected and VLAN-highlighted ports', () => {
    const wrapper = mountSlot({ selectedId: 1004, highlightedIds: new Set([1005]) })
    expect(wrapper.find('[data-port-id="1004"]').classes()).toContain('port-box--selected')
    expect(wrapper.find('[data-port-id="1005"]').classes()).toContain('port-box--vlan-highlight')
  })

  it('counts the ports when every column is in view', () => {
    stubLayout(500)
    const wrapper = mountSlot()
    expect(wrapper.get('.port-slot__count').text()).toBe('7 ports')
    expect(body(wrapper).classes()).not.toContain('port-slot__body--cut-right')
  })

  it('names the ports in view and fades the cut edge, following a scroll', async () => {
    const layout = stubLayout(120)
    const wrapper = mountSlot()
    await nextTick()
    expect(wrapper.get('.port-slot__count').text()).toBe('Ports 1-4 of 7')
    expect(body(wrapper).classes()).toContain('port-slot__body--cut-right')
    expect(body(wrapper).classes()).not.toContain('port-slot__body--cut-left')

    layout.scroll = 108
    await body(wrapper).trigger('scroll')
    expect(wrapper.get('.port-slot__count').text()).toBe('Ports 5-7 of 7')
    expect(body(wrapper).classes()).toContain('port-slot__body--cut-left')
    expect(body(wrapper).classes()).not.toContain('port-slot__body--cut-right')
  })

  it('draws placeholders while loading, without a count', () => {
    const wrapper = mountSlot({
      label: 'Loading…',
      grid: [
        [1, 2, 3],
        [4, 5, 6],
      ],
      loading: true,
    })
    expect(wrapper.findAll('.port-box--skeleton')).toHaveLength(6)
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.find('.port-slot__count').exists()).toBe(false)
  })
})
