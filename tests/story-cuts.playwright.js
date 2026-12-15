async (page) => {
  // Use the actual film player and decoder in the development build.
  // Exercise all the footage without having to win the cup first.
  const origin = await page.evaluate(() => location.origin)
  const check = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  const result = []
  for (const [width, height] of [
    [390, 844],
    [844, 390]
  ]) {
    const ctx = await page
      .context()
      .browser()
      .newContext({ viewport: { width, height }, isMobile: true, hasTouch: true })
    const t = await ctx.newPage()
    const errors = [],
      movies = new Set()
    t.on('pageerror', (e) => errors.push(e.message))
    t.on('request', (r) => {
      if (r.url().endsWith('.mp4')) movies.add(r.url())
    })
    try {
      await t.goto(origin)
      await t.waitForSelector('#slide')
      await t.evaluate(async () => {
        const { shortFilm } = await import('/src/sky/story.js')
        const { AudioTrack } = await import('/src/sky/sound.js')
        const audio = new AudioTrack()
        const prefs = { motion: true, voice: true, sound: true, music: 0.5, effects: 0.4 }
        window.cues = []
        const say = audio.say.bind(audio)
        audio.say = (key, priority) => {
          const video = document.querySelector('#movie video')
          window.cues.push({ key, time: video?.currentTime })
          return say(key, priority)
        }
        const button = document.createElement('button')
        button.id = 'testFilm'
        Object.assign(button.style, { position: 'fixed', inset: 0, zIndex: 9999999 })
        button.onclick = () => {
          audio.configure(prefs)
          shortFilm(Number(button.dataset.chapter), audio, prefs, () => audio.stop())
        }
        document.body.append(button)
      })
      check(!movies.size, 'eager video request')
      const cuts = [['champ', 'dream', 'grid'], ['canyon'], ['radio'], ['reveal'], ['cup']]
      for (const [index, names] of cuts.entries()) {
        await t.locator('#testFilm').evaluate((b, i) => {
          b.dataset.chapter = i
        }, index)
        await t.tap('#testFilm')
        for (const name of names) {
          await t.waitForFunction(
            (n) =>
              document.querySelector('.picture')?.dataset.shot === n &&
              document.querySelector('#movie video')?.currentTime > 1.25,
            name,
            { timeout: 16000 }
          )
          const info = await t.evaluate(() => {
            const v = document.querySelector('#movie video')
            const p = document.querySelector('#movie p')
            return [
              v.videoWidth,
              v.videoHeight,
              v.currentSrc,
              p.textContent,
              p.getBoundingClientRect().bottom,
              document.querySelectorAll('video').length
            ]
          })
          check(info[0] < info[1] === width < height, 'wrong frame ' + name)
          check(info[2].endsWith('/' + name + '.mp4') && info[5] === 1, 'wrong cut ' + name)
          check(info[3] && info[4] <= height, 'caption missing or cropped ' + name)
          await t.screenshot({
            path: '.playwright-cli/film-' + width + '-' + name + '.jpg',
            quality: 85
          })
        }
        await t.waitForSelector('#movie', { state: 'detached', timeout: 16000 })
      }
      const cues = await t.evaluate(() => window.cues)
      const framing = width < height
      for (const [key, at] of [
        ['respect', framing ? 1.53 : 2.62],
        ['challenge', framing ? 3.55 : 3.09]
      ]) {
        const voice = cues.find((c) => c.key === (framing ? 'portrait/' : '') + key)
        check(voice && Math.abs(voice.time - at) < 0.2, key + ' out of sync')
      }
      const interruption = cues.find((c) => c.key === 'pip')
      check(
        Math.abs(interruption.time - (width < height ? 7.31 : 7.6)) < 0.18,
        'Pip timing ' + interruption.time
      )
      check(
        cues.length === (width < height ? 16 : 17) &&
          new Set(cues.map((c) => c.key)).size === cues.length,
        'lost or repeated voice ' + JSON.stringify(cues)
      )
      check(
        movies.size === 7 && [...movies].every((n) => n.includes('/portrait/') === width < height),
        'downloaded both orientations'
      )
      check(!errors.length, errors.join('|'))
      result.push({ width, shots: movies.size, voices: cues.length, pip: interruption.time })
    } finally {
      await ctx.close()
    }
  }
  return result
}
