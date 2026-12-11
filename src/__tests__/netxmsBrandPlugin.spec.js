// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import netxmsBrand from '../../vite-plugin-netxms-brand.js'

const VIRTUAL_ID = 'virtual:netxms-brand'
const HTML = ['<head>', '    <title>NetXMS Console</title>', '  </head>'].join('\n')
const posix = (file) => file.split(path.sep).join('/')
let brandsDir

function writeBrand(id, meta, files = {}) {
  const dir = path.join(brandsDir, id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.js'), 'export default {}\n')
  fs.writeFileSync(path.join(dir, 'brand.json'), JSON.stringify(meta))
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content)
  }
}

beforeAll(() => {
  brandsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'netxms-brands-'))
  writeBrand('netxms', { productName: 'NetXMS', htmlTitle: 'NetXMS Console' })
  writeBrand(
    'acme',
    {
      productName: 'Acme <Ops> & Co',
      favicon: { svg: 'favicon.svg', png: 'favicon-32.png', ico: 'favicon.ico' },
    },
    { 'favicon.svg': '<svg/>', 'favicon-32.png': 'PNG', 'favicon.ico': 'ICO' },
  )
  // A folder without a manifest is not a brand and must not be offered as one.
  fs.mkdirSync(path.join(brandsDir, 'not-a-brand'))
})

afterAll(() => {
  fs.rmSync(brandsDir, { recursive: true, force: true })
})

describe('netxmsBrand', () => {
  function load(brand) {
    const plugin = netxmsBrand({ brand, brandsDir })
    return plugin.load(plugin.resolveId(VIRTUAL_ID))
  }

  it('re-exports the selected manifest from a private id', () => {
    const plugin = netxmsBrand({ brand: 'acme', brandsDir })
    expect(plugin.resolveId(VIRTUAL_ID)).toBe(`\0${VIRTUAL_ID}`)
    const file = posix(path.join(brandsDir, 'acme', 'index.js'))
    expect(load('acme')).toBe(`export { default } from ${JSON.stringify(file)}\n`)
  })

  // Older envs may still say `default`.
  it.each([undefined, '', 'default'])('reads %j as the NetXMS brand', (value) => {
    expect(load(value)).toContain('/netxms/index.js')
  })

  describe('vendor logo', () => {
    function loadLogo(vendorBranding) {
      const plugin = netxmsBrand({ brand: 'acme', vendorBranding, brandsDir })
      return plugin.load(plugin.resolveId('virtual:netxms-vendor-logo'))
    }

    it('re-exports the shared NetXMS logo when the build sets VITE_VENDOR_BRANDING=true', () => {
      const file = posix(path.join(brandsDir, 'netxms-logo.png'))
      expect(loadLogo('true')).toBe(`export { default } from ${JSON.stringify(file)}\n`)
    })

    // An import that no code uses still puts the image into dist/.
    it.each([undefined, '', 'false', 'yes'])('imports no image for %j', (value) => {
      expect(loadLogo(value)).toBe('export default null\n')
    })
  })

  it('leaves every other id to the rest of the pipeline', () => {
    const plugin = netxmsBrand({ brand: 'netxms', brandsDir })
    expect(plugin.resolveId('vue')).toBeUndefined()
    expect(plugin.load('/some/file.js')).toBeUndefined()
  })

  it('fails on an unknown brand and lists the brands that exist', () => {
    expect(() => netxmsBrand({ brand: 'bogus', brandsDir })).toThrow(
      /unknown brand "bogus"\. Available: acme, netxms$/,
    )
  })

  it('refuses ids that are not plain lowercase folder names', () => {
    expect(() => netxmsBrand({ brand: '../netxms', brandsDir })).toThrow(
      /unknown brand "\.\.\/netxms"/,
    )
    expect(() => netxmsBrand({ brand: 'ACME', brandsDir })).toThrow(/unknown brand "ACME"/)
  })

  describe('index.html', () => {
    const transform = (brand) => netxmsBrand({ brand, brandsDir }).transformIndexHtml(HTML)

    it('leaves the page as it is for a brand with this title and no favicon', () => {
      expect(transform('netxms')).toEqual({ html: HTML, tags: [] })
    })

    it('writes the product name as the title, escaped', () => {
      expect(transform('acme').html).toContain('<title>Acme &lt;Ops&gt; &amp; Co</title>')
    })

    it('inlines the favicons as icon links at the end of head, ICO, PNG, SVG', () => {
      const link = (attrs, content) => ({
        tag: 'link',
        attrs: {
          rel: 'icon',
          ...attrs,
          href: `data:${attrs.type};base64,${Buffer.from(content).toString('base64')}`,
        },
        injectTo: 'head',
      })
      expect(transform('acme').tags).toEqual([
        link({ type: 'image/x-icon' }, 'ICO'),
        link({ type: 'image/png', sizes: '32x32' }, 'PNG'),
        link({ type: 'image/svg+xml' }, '<svg/>'),
      ])
    })
  })

  describe('bundle guard', () => {
    // generateBundle runs only when Vite writes a build, so this is the check every
    // `yarn build` makes, whatever import form brought another brand's file in.
    function generate(brand, moduleIds) {
      const plugin = netxmsBrand({ brand, brandsDir })
      const bundle = {
        'index.js': { type: 'chunk', moduleIds },
        'index.css': { type: 'asset' },
      }
      const context = {
        error(message) {
          throw new Error(message)
        },
      }
      return () => plugin.generateBundle.call(context, {}, bundle)
    }
    const fileIn = (...parts) => path.join(brandsDir, ...parts)

    it('fails when a file of another brand reaches the bundle', () => {
      expect(generate('netxms', ['/src/main.js', fileIn('acme', 'logo.svg')])).toThrow(
        /Brand "acme" .*logo\.svg.* VITE_BUILD_VARIANT/,
      )
    })

    it('lets the selected brand, the shared files and core through', () => {
      const ids = [
        '/src/main.js',
        '\0virtual:netxms-brand',
        fileIn('index.js'),
        fileIn('vendor.js'),
        fileIn('acme', 'index.js'),
        `${fileIn('acme', 'logo.svg')}?url`,
      ]
      expect(generate('acme', ids)).not.toThrow()
    })
  })
})
