async (page) => {
  // On the dev build, accelerate the game clock between prompts. Enter the
  // actual keystrokes through the page. No edits to standings or save data.
  const origin = await page.evaluate(() => location.origin)
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1350, height: 805 } })
  const t = await ctx.newPage()
  const issues = [],
    movies = [],
    seen = []
  const check = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  t.on('pageerror', (e) => issues.push(e.message))
  t.on('request', (r) => {
    if (r.url().endsWith('.mp4')) movies.push(r.url().split('/').pop())
  })
  const snap = async (tag) => {
    await t.waitForTimeout(240)
    await t.screenshot({ path: '.playwright-cli/prix-' + tag + '.jpg' })
  }
  // On a cold GPU the briefing may finish itself as soon as the course is ready.
  const startFlight = () =>
    t.waitForFunction(
      () => {
        const button = document.querySelector('#startNow')
        if (button && !button.hidden) button.click()
        return !document.querySelector('#loading') && !!window.r && !window.r.done
      },
      null,
      { timeout: 24000 }
    )
  const state = () => t.evaluate(() => JSON.parse(localStorage.getItem('sky-sprint-v1')))
  try {
    await t.goto(origin)
    await t.waitForSelector('#slide')
    await t.click('#welcomeFull')
    await t.click('#slide')
    await t.waitForSelector('#welcome', { state: 'detached' })
    check(!movies.length, 'movie requested on home')
    await t.click('#laps')
    await t.click('[data-laps="1"]')
    await t.evaluate(async () => {
      const NativeAudio = window.Audio
      window.clips = {}
      window.Audio = function (url) {
        const clip = new NativeAudio(url)
        window.clips[url.split('/').pop()] = clip
        return clip
      }
      const { Race } = await import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/sky/race.js')).name
      )
      const original = Race.prototype.advance
      Race.prototype.advance = function (dt) {
        window.r = this
        original.call(
          this,
          dt *
            ((this.resting && !this.choice) ||
            this.phase === 'rollout' ||
            (this.phase === 'approach' && this.ready) ||
            (this.phase === 'launch' && this.ready)
              ? 10
              : 1)
        )
      }
    })
    await t.click('#story')
    check((await t.locator('[data-chapter]:disabled').count()) === 3, 'fresh locks')
    await t.click('#continueCup')
    await t.click('#skipSchool')
    for (let c = 0; c < 4; c++) {
      await t.waitForSelector('#skipFilm')
      await t.waitForTimeout(420)
      await t.click('#skipFilm')
      await startFlight()
      await t.waitForSelector('#target')
      await t.waitForFunction((c) => window.r?.id === c && r.phase === 'launch', c)
      await t.keyboard.type('launch')
      const start = Date.now()
      while (Date.now() - start < 85000) {
        const action = await t.evaluate(() =>
          r.done
            ? 'done'
            : r.choice
              ? 'choose'
              : r.held
                ? 'item'
                : r.ready
                  ? ''
                  : r.options[0]?.word || ''
        )
        if (action === 'done') break
        if (action === 'choose') await t.keyboard.press('ArrowLeft')
        else if (action === 'item') await t.keyboard.press('Enter')
        else if (action) {
          if (action.includes(' ')) seen.push(action)
          await t.keyboard.type(action, { delay: 22 })
        } else await t.waitForTimeout(50)
      }
      if (c === 3) {
        await t.waitForSelector('#movie', { timeout: 6000 })
        check(!(await t.locator('#panel[open],#replayStrip').count()), 'results before ceremony')
        check((await state()).cup[3] === 1, 'win not saved before ceremony')
        await snap('ceremony')
        await t.click('#skipFilm')
        await t.waitForSelector('#replayStrip button', { timeout: 3000 })
        check(
          !(await t.locator('#movie,#panel[open]').count()),
          'replay should have the screen to itself'
        )
        await snap('highlights')
        await t.waitForSelector('#replayStory', { timeout: 20000 })
        check(!(await t.locator('#replayStrip').count()), 'second automatic replay')
        check(await t.locator('.finalScore').isVisible(), 'missing final stats')
        check(await t.locator('#homeBtn').isVisible(), 'missing Home button')
      } else await t.waitForSelector('#next', { timeout: 6000 })
      check((await state()).cup.length === c + 1, 'chapter failed to save')
      await snap('race' + c)
      if (c === 3) {
        // A manual replay should return to results with the same music clock.
        await t.click('#watch')
        const before = await t.evaluate(() => window.clips['midnight.mp3'].currentTime)
        await t.waitForTimeout(500)
        await t.click('#replayStrip button')
        await t.waitForTimeout(350)
        check(
          await t.evaluate((time) => {
            const score = window.clips['midnight.mp3']
            return !score.paused && score.currentTime > time + 0.3
          }, before),
          'score stopped when leaving replay'
        )
        break
      }
      await t.click('#next')
    }
    const saved = await state()
    check(saved.cup[3] === 1, 'expected first after fast race ' + saved.cup)
    check(seen.includes('full speed'), 'missed moves')
    await snap('champion')
    check(await t.locator('#promote').isVisible(), 'missing class invitation')
    check(!(await t.getByRole('button', { name: /ceremony/i }).count()), 'unwanted replay ceremony link')
    await t.click('#replayStory')
    await t.waitForSelector('#skipFilm')
    check(
      (await state()).cup.length === 0 && (await state()).club.cups > 0,
      'new run should preserve trophy'
    )
    await t.click('#skipFilm')
    await startFlight()
    await t.waitForSelector('#target')
    await t.keyboard.press('Escape')
    await t.click('#homeBtn')
    await t.click('#mode')
    await t.click('[data-mode=champion]')
    await t.click('#hangar')
    await t.click('[data-pilot=blaze]')
    await t.waitForTimeout(1200)
    await snap('blaze')
    await t.click('#turntable button:last-child')
    await t.waitForTimeout(800)
    await snap('panda')
    await t.click('#ready')
    check((await state()).pilot === 'blaze', 'reward persistence')
    await t.reload()
    await t.click('#slide')
    await t.waitForSelector('#welcome', { state: 'detached' })
    check((await t.locator('#mode').textContent()).includes('Champion'), 'lost mode')
    check(!issues.length, issues.join(' '))
    return { cup: saved.cup, seen, movies, issues }
  } catch (error) {
    await snap('error')
    throw Error(error.message + ' ' + issues.join('|'))
  } finally {
    await ctx.close()
  }
}
