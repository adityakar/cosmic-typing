async (page) => {
  const origin = await page.evaluate(() => location.origin)
  const results = []
  for (const reduced of [true, false]) {
    const ctx = await page
      .context()
      .browser()
      .newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: reduced ? 'reduce' : 'no-preference'
      })
    const t = await ctx.newPage()
    const movies = [],
      errors = []
    t.on('pageerror', (e) => errors.push(e.message))
    await t.route('**/*.mp4', (route) => {
      movies.push(route.request().url())
      return route.abort()
    })
    try {
      await t.goto(origin)
      await t.tap('#welcomeSound')
      const { x, y, width, height } = await t.locator('#slide').boundingBox()
      await t.mouse.move(x + height / 2, y + height / 2)
      await t.mouse.down()
      await t.mouse.move(x + width - height / 2, y + height / 2, { steps: 14 })
      await t.mouse.up()
      await t.waitForSelector('#welcome', { state: 'detached' })
      if (movies.length) throw Error('Movie requested before Story')
      await t.tap('#story')
      await t.tap('#continueCup')
      await t.tap('#skipSchool')
      await t.waitForFunction(() => document.querySelector('#movie p')?.textContent.includes('red moon'))
      if (reduced && movies.length) throw Error('Downloaded video with reduced motion')
      if (!reduced && !movies.length) throw Error('Failed to exercise movie fallback')
      await t.tap('#skipFilm')
      await t.waitForSelector('#loading')
      await t.waitForSelector('#startNow', { timeout: 18000 })
      await t.tap('#startNow')
      await t.waitForSelector('#target')
      if (await t.locator('#movie,video').count()) throw Error('Leaked player')
      if (errors.length) throw Error(errors.join(' '))
      results.push({ reduced, blocked: movies.length })
    } finally {
      await ctx.close()
    }
  }
  return results
}
