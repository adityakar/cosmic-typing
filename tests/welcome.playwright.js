async (page) => {
  const results = []
  const url = page.url()
  for (const [width, height, reduce] of [
    [873, 393, false],
    [390, 833, true],
    [363, 800, true]
  ]) {
    const context = await page
      .context()
      .browser()
      .newContext({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
        reducedMotion: reduce ? 'reduce' : 'no-preference'
      })
    try {
      const phone = await context.newPage()
      await phone.addInitScript(() => {
        window.activations = []
        window.waveImages = []
        window.waveWords = []
        const proto = CanvasRenderingContext2D.prototype
        const draw = proto.drawImage,
          fill = proto.fillText
        proto.drawImage = function (image, ...rest) {
          if (image.src) window.waveImages.push(image.src.split('/').pop())
          return draw.call(this, image, ...rest)
        }
        proto.fillText = function (text, ...rest) {
          window.waveWords.push(text)
          return fill.call(this, text, ...rest)
        }
        Object.defineProperty(document, 'fullscreenEnabled', { value: true })
        Element.prototype.requestFullscreen = () => {
          window.activations.push(navigator.userActivation.isActive)
          return Promise.reject(new Error('Simulated denial'))
        }
      })
      await phone.goto(url)
      await phone.tap('#slide')
      const { x, y, width: w, height: h } = await phone.locator('#slide').boundingBox()
      const client = await context.newCDPSession(phone)
      async function touch(type, fraction) {
        const touchPoints =
          fraction === undefined ? [] : [{ x: x + h / 2 + fraction * (w - h), y: y + h / 2 }]
        await client.send('Input.dispatchTouchEvent', { type, touchPoints })
      }
      for (const [distance, cancel] of [
        [0.45, false],
        [0.98, true],
        [1, false]
      ]) {
        if (!(await phone.locator('#welcome:not(.opening)').count())) throw Error('Unintended start')
        await touch('touchStart', 0)
        for (let i = 1; i <= 6; i++) await touch('touchMove', (distance * i) / 6)
        await touch(cancel ? 'touchCancel' : 'touchEnd')
        await phone.waitForTimeout(400)
      }
      if (reduce && (await phone.locator('#wavefront').count())) throw Error('Reduced motion ignored')
      if (!reduce) {
        await phone.setViewportSize({ width, height: height + 44 })
        await phone.waitForTimeout(100)
        if (!(await phone.locator('#wavefront').count())) throw Error('Resize cut off the wave')
      }
      await phone.waitForSelector('#welcome', { state: 'detached', timeout: 3000 })
      const ready = await phone.evaluate(
        () =>
          window.activations.length === 1 &&
          window.activations[0] &&
          !document.querySelector('#wavefront') &&
          !document.querySelector('#home').inert
      )
      if (!ready) throw Error('Gesture or cleanup failed')
      const captures = await phone.evaluate(() => [window.waveImages, window.waveWords.join('')])
      if (reduce && captures[0].length) throw Error('Reduced motion took snapshots')
      if (
        !reduce &&
        (!captures[0].includes('sunrise.webp') ||
          !captures[0].includes('cover.webp') ||
          !captures[0].includes('logo.webp') ||
          !captures[0].includes('midnight-card.webp') ||
          !captures[1].toLowerCase().includes('quick') ||
          !captures[1].toLowerCase().includes('story'))
      )
        throw Error('Missing content in wave ' + JSON.stringify(captures).slice(0, 400))
      // Simulate fullscreen entry after a denied request. Android's
      // fullscreen hint is browser UI, outside the page and its screenshots.
      const layout = await phone.evaluate(() => {
        Object.defineProperty(document, 'fullscreenElement', {
          configurable: true,
          value: document.documentElement
        })
        document.dispatchEvent(new Event('fullscreenchange'))
        const cards = [...document.querySelectorAll('#routes .card')].map((b) =>
          b.getBoundingClientRect()
        )
        const bottom = innerHeight - Math.max(...cards.map((r) => r.bottom))
        const gap =
          Math.min(...cards.map((r) => r.top)) -
          document.querySelector('.setup').getBoundingClientRect().bottom
        return { bottom, gap }
      })
      if (layout.bottom < (width < height ? 108 : 58) || layout.gap < 12)
        throw Error(
          'Fullscreen controls overlap the exit hint or the selector ' + JSON.stringify(layout)
        )
      results.push({ width, height, reduce })
    } finally {
      await context.close()
    }
  }
  return results
}
