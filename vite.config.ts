import build from '@hono/vite-build/cloudflare-pages'
import devServer, { defaultOptions } from '@hono/vite-dev-server'
import adapter from '@hono/vite-dev-server/cloudflare'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    build({ emptyOutDir: true }),
    devServer({
      adapter,
      exclude: [...defaultOptions.exclude, /^\/src\/sky\//],
      entry: 'src/index.tsx'
    })
  ]
})
