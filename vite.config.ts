import build from '@hono/vite-build/cloudflare-pages'
import devServer, { defaultOptions } from '@hono/vite-dev-server'
import adapter from '@hono/vite-dev-server/cloudflare'
import { defineConfig } from 'vite'

export default defineConfig({
  optimizeDeps: {
    include: [
      'three/webgpu',
      'three/tsl',
      'three/addons/utils/BufferGeometryUtils.js',
      'three/addons/math/ImprovedNoise.js',
      'three/addons/geometries/RoundedBoxGeometry.js',
      'three/addons/loaders/GLTFLoader.js',
      'three/addons/libs/meshopt_decoder.module.js',
      'three/addons/tsl/display/SSGINode.js',
      'three/addons/tsl/display/SSRNode.js',
      'three/addons/tsl/display/FXAANode.js'
    ]
  },
  plugins: [
    build({ emptyOutDir: true }),
    devServer({
      adapter,
      exclude: [...defaultOptions.exclude, /^\/src\/sky\//],
      entry: 'src/index.tsx'
    })
  ]
})
