import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import mockApiPlugin from './vite-plugin-mock-api.js'
import netxmsModules, { parseModuleList } from './vite-plugin-netxms-modules.js'
import netxmsBrand from './vite-plugin-netxms-brand.js'
import netxmsDemo from './vite-plugin-netxms-demo.js'

const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8'),
)

const packages = (names) => new RegExp(`[\\\\/]node_modules[\\\\/](${names})[\\\\/]`)

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_')
  const useMocks = env.VITE_USE_MOCKS === 'true'
  const sourcemap = env.VITE_SOURCEMAP === 'true'
  const isDev = mode === 'development'
  const modules = parseModuleList(env.VITE_MODULES)

  return {
    define: {
      // define substitutes raw text, hence JSON.stringify.
      __APP_VERSION__: JSON.stringify(pkg.version),
      __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    },
    plugins: [
      vue(),
      isDev && vueDevTools(),
      useMocks && mockApiPlugin({ modules }),
      netxmsModules({ modules }),
      netxmsBrand({ brand: env.VITE_BUILD_VARIANT, vendorBranding: env.VITE_VENDOR_BRANDING }),
      netxmsDemo({ enabled: env.VITE_DEMO_CONTENT !== 'false' }),
    ].filter(Boolean),
    build: {
      // Not the default `assets`: that is the Assets view's route, and the servers answer a
      // missing file in the bundle folder with a 404 instead of index.html.
      assetsDir: 'static',
      sourcemap,
      // Sized for the largest lazy library chunk (echarts). Says nothing about the startup total.
      chunkSizeWarningLimit: 700,
      rolldownOptions: {
        output: {
          codeSplitting: {
            // A group also takes the dependencies of its modules unless a group with a higher
            // priority claims them: vue must outrank primevue, leaflet must outrank cytoscape.
            groups: [
              { name: 'vendor-vue', test: packages('@vue|vue|vue-router|pinia'), priority: 4 },
              { name: 'vendor-query', test: packages('@tanstack'), priority: 3 },
              { name: 'vendor-leaflet', test: packages('leaflet|leaflet-editable'), priority: 2 },
              {
                // Components used only by lazy routes stay with those routes.
                name: 'vendor-primevue',
                test: packages('primevue|@primevue|@primeuix'),
                tags: ['$initial'],
                priority: 1,
              },
              { name: 'vendor-echarts', test: packages('echarts|zrender') },
              { name: 'vendor-cytoscape', test: packages('cytoscape[^\\\\/]*') },
              { name: 'vendor-codemirror', test: packages('@codemirror|@lezer|codemirror') },
              { name: 'vendor-three', test: packages('three') },
            ],
          },
        },
      },
    },
    optimizeDeps: {
      include: ['vue', 'vue-echarts', 'echarts'],
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      proxy: {
        '/api': {
          target: env.VITE_API_TARGET || 'http://localhost:8000',
          changeOrigin: true,
          secure: false,
          ws: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
    preview: {
      proxy: {
        '/api': {
          target: env.VITE_API_TARGET || 'http://localhost:8000',
          changeOrigin: true,
          secure: false,
          ws: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  }
})
