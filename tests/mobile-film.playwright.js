async (page) => {
  // A slow first request should leave the film at its opening, with Skip
  // available and narration waiting for the picture.
  const origin = await page.evaluate(() => location.origin)
  const ctx = await page
    .context()
    .browser()
    .newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true
    })
  const t = await ctx.newPage()
  const movies = [],
    errors = [],
    engineLoads = []
  const check = (value, why) => {
    if (!value) throw Error(why)
  }
  t.on('pageerror', (e) => errors.push(e.message))
  t.on('request', (r) => {
    if (r.url().endsWith('.mp4')) movies.push(r.url())
    if (/\/(crank|cough|rev|motor)\.mp3$/.test(r.url())) engineLoads.push(r.url())
  })
  let unlock
  const gate = new Promise((resolve) => {
    unlock = resolve
  })
  try {
    await t.route('**/champ.mp4', async (route) => {
      await gate
      await route.continue()
    })
    await t.goto(origin)
    const { x, y, width, height } = await t.locator('#slide').boundingBox()
    await t.mouse.move(x + height / 2, y + height / 2)
    await t.mouse.down()
    await t.mouse.move(x + width - height / 2, y + height / 2, { steps: 14 })
    await t.mouse.up()
    await t.waitForSelector('#welcome', { state: 'detached' })
    check(!movies.length, 'startup movie')
    await t.tap('#story')
    await t.tap('#continueCup')
    await t.tap('#skipSchool')
    await t.waitForSelector('#skipFilm')
    await t.waitForTimeout(3250)
    const early = await t.locator('#movie p').textContent()
    unlock()
    await t.waitForFunction(() => document.querySelector('video')?.currentTime > 0.25, null, {
      timeout: 4500
    })
    check(!early, 'narration ran ahead of the first frame')
    // WebKit may probe the first two bytes before requesting the movie.
    check(new Set(movies).size === 1 && movies[0].endsWith('/portrait/champ.mp4'), 'wrong orientation')
    await t.waitForFunction(() => document.querySelector('#movie p').textContent.includes('red moon'))
    const clip = await t.locator('video').elementHandle()
    const start = await clip.evaluate((v) => v.currentTime)
    await t.setViewportSize({ width: 844, height: 390 })
    await t.waitForTimeout(400)
    check((await t.locator('video').evaluate((v) => v.currentTime)) > start, 'rotation reset the shot')
    check(await clip.evaluate((v) => v.isConnected), 'rotation created a new video element')
    check(new Set(movies).size === 1, 'downloaded another orientation during a shot')
    check(!engineLoads.length, 'engine preload during film ' + engineLoads.length)
    await t.tap('#skipFilm')
    await t.waitForSelector('#loading')
    check(!(await t.locator('#movie,video').count()), 'player survived skip')
    check(!errors.length, errors.join(','))
    return 'delayed start, orientation, rotation and skip passed'
  } finally {
    unlock()
    await ctx.close()
  }
}
