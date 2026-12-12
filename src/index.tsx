import { Hono } from 'hono'
import { serveStatic } from 'hono/cloudflare-pages'
import classic from './classic.html?raw'
import sky from './sky.html?raw'

const app = new Hono({ strict: false })
app.use('/static/*', serveStatic())
app.get('/classic', (c) => c.html(classic))
app.get('/classic/index.html', (c) => c.html(classic))
app.get('/', (c) =>
  c.html(
    import.meta.env.DEV
      ? sky
          .replace('/static/flight/main.js', '/src/sky/main.js')
          .replace('/static/flight/style.css', '/src/sky/style.css')
      : sky
  )
)

export default app
