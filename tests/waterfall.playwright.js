async (p) => {
  // Compare the same crossing after a cold start and on two repeats.
  const origin = await p.evaluate(() => location.origin)
  const out = []
  for (const [width, height] of [
    [1360, 800],
    [390, 844],
    [873, 393]
  ]) {
    const m = width < 1000,
      ctx = await p
        .context()
        .browser()
        .newContext({
          viewport: { width, height },
          isMobile: m,
          hasTouch: m,
          deviceScaleFactor: m ? 2.25 : 1
        })
    const t = await ctx.newPage(),
      errors = []
    t.on('pageerror', (e) => errors.push(e.message))
    t.on('console', (e) => {
      if (e.type() === 'error' || e.text().includes('unavailable')) errors.push(e.text().slice(0, 280))
    })
    try {
      await t.addInitScript(() =>
        localStorage.setItem(
          'sky-sprint-v1',
          JSON.stringify({
            version: 2,
            prefs: {
              invited: true,
              fullscreen: false,
              sound: false,
              laps: 2,
              mode: 'rookie',
              quality: 'auto'
            }
          })
        )
      )
      await t.goto(origin + '/' + (m ? '?webgl' : ''))
      await t.waitForSelector('#slide')
      await t.evaluate(async () => {
        const { Race } = await import(
          performance.getEntriesByType('resource').find((e) => e.name.includes('/sky/race.js')).name
        )
        const old = Race.prototype.advance
        Race.prototype.advance = function (dt) {
          window.r = this
          old.call(this, dt)
        }
      })
      await t.waitForTimeout(480)
      const { x, y, width: w, height: h } = await t.locator('#slide').boundingBox()
      if (!m) await t.click('#slide')
      else {
        await t.mouse.move(x + h / 2, y + h / 2)
        await t.mouse.down()
        await t.mouse.move(x + w - h / 2, y + h / 2, { steps: 12 })
        await t.mouse.up()
      }
      await t.waitForSelector('#welcome', { state: 'detached' })
      await t.click('#play')
      await t.waitForFunction(
        () => {
          const button = document.querySelector('#startNow')
          if (button && !button.hidden) button.click()
          return !document.querySelector('#loading') && !!window.r
        },
        null,
        { timeout: 24000 }
      )
      await t.waitForSelector('#target')
      await t.keyboard.type('launch')
      await t.waitForFunction(() => window.r)
      await t.evaluate(() => r.advance(r.countdown))
      await t.waitForTimeout(1200)
      const passes = await t.evaluate(async () => {
        const c = document.querySelector('#scene canvas')
        const results = []
        window.cross = () => {
          Object.assign(r, { distance: 391.48, lastHit: r.time, lift: 1, speed: 22, power: 1.1 })
          r.rivals.forEach((o, i) => {
            o.distance = r.distance + 8 + i * 5
            o.nextMove = 500
          })
        }
        for (let n = 0; n < 3; n++) {
          cross()
          const samples = []
          let start = performance.now(),
            last = start
          do {
            await new Promise(requestAnimationFrame)
            const now = performance.now()
            samples.push(now - last)
            last = now
          } while (last - start < 4050)
          const fps = (samples.length * 1000) / (last - start)
          samples.sort((a, b) => a - b)
          results.push([
            +fps.toFixed(1),
            +samples[Math.floor(samples.length * 0.95)].toFixed(1),
            Math.round(samples.at(-1))
          ])
          await new Promise((resolve) => setTimeout(resolve, 240))
        }
        return [c?.dataset.renderer, c?.width, c?.height, results]
      })
      await t.evaluate(() => cross())
      for (const [wait, label] of [
        [240, 'first'],
        [475, 'next'],
        [510, 'last'],
        [1100, 'lingering']
      ]) {
        await t.waitForTimeout(wait)
        await t.screenshot({
          path: '.playwright-cli/drops' + width + label + '.jpg',
          quality: 92,
          scale: 'css'
        })
      }
      out.push({ width, passes, errors: errors.slice(0, 3) })
    } catch (e) {
      out.push({ width, error: e.message.slice(0, 170), errors: errors.slice(0, 3) })
    } finally {
      await ctx.close()
    }
  }
  if (out.some((row) => !row.passes?.[0] || row.errors.length)) throw Error(JSON.stringify(out))
  return out
}
