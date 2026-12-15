async (page) => {
  // Simulate losing the celebration and replay draws after a saved finish.
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1280, height: 806 } })
  const t = await ctx.newPage()
  const errors = []
  t.on('pageerror', (e) => errors.push(e.message))
  try {
    await t.addInitScript(() =>
      localStorage.setItem(
        'sky-sprint-v1',
        JSON.stringify({ version: 2, prefs: { invited: true, laps: 1, fullscreen: false } })
      )
    )
    await t.route(/\/src\/sky\/world\.js(\?.*)?$/, async (route) => {
      const response = await route.fetch()
      const text = await response.text()
      const mark = 'function draw(dt, warm = false) {'
      const tape = 'function playback(seconds, shift = 0) {'
      const body = text
        .replace(
          mark,
          mark +
            ' if(race.done && window.sawEnd){window.failedOrbit=true;throw Error("skipped celebration")} if(race.done)window.sawEnd=true;'
        )
        .replace(tape, tape + ' window.failedReplay=true;throw Error("skipped replay");')
      await route.fulfill({ response, body })
    })
    await t.goto(await page.evaluate(() => location.origin))
    await t.waitForSelector('#slide')
    await t.click('#slide')
    await t.waitForSelector('#welcome', { state: 'detached' })
    await t.evaluate(async () => {
      const { Race } = await import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/sky/race.js')).name
      )
      const advance = Race.prototype.advance
      Race.prototype.advance = function (dt) {
        window.r = this
        advance.call(this, dt)
      }
    })
    await t.click('#play')
    await t.waitForFunction(() => {
      const b = document.querySelector('#startNow')
      if (b && !b.hidden) b.click()
      return !!window.r
    })
    await t.keyboard.type('launch')
    await t.evaluate(() => {
      r.advance(r.countdown)
      r.distance = r.length - 105
      r.speed = 21
      r.lastHit = r.time
    })
    await t.waitForFunction(() => r.phase === 'approach')
    await t.keyboard.type('land')
    await t.waitForFunction(() => r.done)
    await t.waitForTimeout(1400)
    const result = await t.evaluate(() => ({
      sawAbort: window.failedOrbit,
      sawSkipped: window.failedReplay,
      stats: !!document.querySelector('#panel[open] .score'),
      replay: !!document.querySelector('#replayStrip')
    }))
    if (!result.stats || result.replay || !result.sawAbort || !result.sawSkipped || errors.length)
      throw Error(JSON.stringify({ result, errors }))
    await t.click('#homeBtn')
    await t.waitForSelector('#story')
    return result
  } finally {
    await ctx.close()
  }
}
