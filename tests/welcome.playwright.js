async (page) => {
  const results = []
  const url = page.url()
  for (const [width, height, reduce] of [[873, 393, false], [390, 833, true]]) {
    const context = await page.context().browser().newContext({
      viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
      reducedMotion: reduce ? 'reduce' : 'no-preference'
    })
    try {
      const phone = await context.newPage()
      await phone.addInitScript(() => {
        window.activations = []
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
        const touchPoints = fraction === undefined ? [] : [{ x: x + h / 2 + fraction * (w - h), y: y + h / 2 }]
        await client.send('Input.dispatchTouchEvent', { type, touchPoints })
      }
      for (const [distance, cancel] of [[0.45, false], [0.98, true], [1, false]]) {
        if (!await phone.locator('#welcome:not(.opening)').count()) throw Error('Unintended start')
        await touch('touchStart', 0)
        for (let i = 1; i <= 6; i++) await touch('touchMove', distance * i / 6)
        await touch(cancel ? 'touchCancel' : 'touchEnd')
        await phone.waitForTimeout(400)
      }
      if (reduce && await phone.locator('#wavefront').count()) throw Error('Reduced motion ignored')
      await phone.waitForSelector('#welcome', { state: 'detached', timeout: 3000 })
      const ready = await phone.evaluate(() => window.activations.length === 1 && window.activations[0] &&
        !document.querySelector('#wavefront') && !document.querySelector('#home').inert)
      if (!ready) throw Error('Gesture or cleanup failed')
      results.push({ width, height, reduce })
    } finally {
      await context.close()
    }
  }
  return results
}
