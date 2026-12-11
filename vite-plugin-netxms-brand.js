import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const VIRTUAL_ID = 'virtual:netxms-brand'
const VENDOR_LOGO_ID = 'virtual:netxms-vendor-logo'
const VENDOR_LOGO_FILE = 'netxms-logo.png'
const DEFAULT_BRANDS_DIR = fileURLToPath(new URL('./src/brands', import.meta.url))
const BRAND_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/

export const DEFAULT_BRAND = 'netxms'

/**
 * Serves `virtual:netxms-brand` as a re-export of only the `src/brands/<VITE_BUILD_VARIANT>/`
 * manifest (empty or `default` means NetXMS), writes its title and favicon into index.html, and
 * fails a build in which another brand's file reached the bundle. Files directly in
 * `src/brands/` are shared.
 *
 * Also serves `virtual:netxms-vendor-logo`: the NetXMS logo of the "Built on NetXMS" mark, or
 * null unless `vendorBranding` (VITE_VENDOR_BRANDING) is "true". Vite emits every image it
 * imports, used or not, so only leaving the import out keeps the file out of dist/.
 *
 * @param {{ brand?: string, vendorBranding?: string, brandsDir?: string }} [options]
 */
export default function netxmsBrand({
  brand,
  vendorBranding,
  brandsDir = DEFAULT_BRANDS_DIR,
} = {}) {
  const id = !brand || brand === 'default' ? DEFAULT_BRAND : brand
  const dir = path.join(brandsDir, id)
  const manifest = path.join(dir, 'index.js')
  if (!BRAND_ID_PATTERN.test(id) || !fs.existsSync(manifest)) {
    const available = listBrands(brandsDir).join(', ') || '(none)'
    throw new Error(`VITE_BUILD_VARIANT names unknown brand "${id}". Available: ${available}`)
  }
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'brand.json'), 'utf8'))
  const brandsRoot = `${toPosix(brandsDir)}/`

  return {
    name: 'netxms-brand',
    resolveId(source) {
      return source === VIRTUAL_ID || source === VENDOR_LOGO_ID ? `\0${source}` : undefined
    },
    load(loadId) {
      if (loadId === `\0${VIRTUAL_ID}`) return reexport(manifest)
      if (loadId !== `\0${VENDOR_LOGO_ID}`) return undefined
      return vendorBranding === 'true'
        ? reexport(path.join(brandsDir, VENDOR_LOGO_FILE))
        : 'export default null\n'
    },
    transformIndexHtml(html) {
      return { html: writeTitle(html, meta), tags: faviconTags(meta.favicon, dir) }
    },
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        for (const moduleFile of output.moduleIds ?? []) {
          const file = toPosix(moduleFile.split('?')[0])
          if (!file.startsWith(brandsRoot)) continue
          const [brandId, ...rest] = file.slice(brandsRoot.length).split('/')
          if (rest.length === 0 || brandId === id) continue
          this.error(
            `Brand "${brandId}" reached the bundle through ${file}, but VITE_BUILD_VARIANT ` +
              `selects "${id}". Core code must reach brands only via @/brands.`,
          )
        }
      }
    },
  }
}

/** Title from `htmlTitle` (default `productName`). */
function writeTitle(html, meta) {
  const title = escapeHtml(meta.htmlTitle ?? meta.productName)
  return html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
}

// Most capable last: browsers that render SVG icons pick the SVG, the rest the PNG, then the ICO.
const FAVICON_FORMATS = [
  ['ico', { type: 'image/x-icon' }],
  ['png', { type: 'image/png', sizes: '32x32' }],
  ['svg', { type: 'image/svg+xml' }],
]

/**
 * The brand's `favicon` files ({ ico, png, svg }, each optional) inlined as icon links, so dist/
 * holds no icon file. At the end of head: the charset meta must stay in the first 1024 bytes.
 */
function faviconTags(favicon = {}, dir) {
  return FAVICON_FORMATS.filter(([format]) => favicon[format]).map(([format, attrs]) => ({
    tag: 'link',
    attrs: { rel: 'icon', ...attrs, href: dataUri(path.join(dir, favicon[format]), attrs.type) },
    injectTo: 'head',
  }))
}

function reexport(file) {
  return `export { default } from ${JSON.stringify(toPosix(file))}\n`
}

function dataUri(file, type) {
  return `data:${type};base64,${fs.readFileSync(file).toString('base64')}`
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function toPosix(file) {
  return file.split(path.sep).join('/')
}

/** Folder names under `dir` that hold a manifest, for the unknown-brand error. */
function listBrands(dir) {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'index.js')))
    .map((entry) => entry.name)
    .sort()
}
