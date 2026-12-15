import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    copyPublicDir: false,
    outDir: 'dist/static/flight',
    lib: {
      entry: 'src/sky/main.js',
      formats: ['es'],
      fileName: () => 'main.js',
      cssFileName: 'style'
    }
  }
})
