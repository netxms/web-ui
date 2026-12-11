import '@fontsource-variable/arimo'
import '@fontsource-variable/arimo/wght-italic.css'
import './brand.css'
import meta from './brand.json'
import logo from '../netxms-logo.png'
import { THEMES } from './themes'

/** NetXMS, the default brand. */
export default {
  id: 'netxms',
  productName: meta.productName,
  logo: { color: logo, white: logo },
  header: { divider: false },
  login: { logo: 'color' },
  // No copyright line of its own: the About dialog shows NETXMS_VENDOR.copyright for every brand.
  about: { productLine: 'NetXMS Management Console', copyright: null },
  whatsNew: true,
  vendorMark: false,
  themes: THEMES,
  defaultTheme: 'flame',
}
