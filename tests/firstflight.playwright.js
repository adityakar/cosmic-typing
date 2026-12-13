async (page) => {
  const check = (ok, detail) => {
    if (!ok) throw Error(detail)
  }
  const url = page.url()
  const results = []
  for (const [width, height, mobile] of [
    [1280, 800, false],
    [873, 393, true],
    [390, 844, true],
    [320, 650, true]
  ]) {
    const ctx = await page
      .context()
      .browser()
      .newContext({
        viewport: { width, height },
        hasTouch: mobile,
        isMobile: mobile,
        reducedMotion: width === 320 ? 'reduce' : 'no-preference'
      })
    try {
      const t = await ctx.newPage()
      const enter = async () => {
        await t.goto(url)
        const { x, y, width: w, height: h } = await t.locator('#slide').boundingBox()
        await t.mouse.move(x + h * 0.5, y + h * 0.5)
        await t.mouse.down()
        await t.mouse.move(x + w - h * 0.5, y + h * 0.5, { steps: 14 })
        await t.mouse.up()
        await t.waitForSelector('#welcome', { state: 'detached' })
      }
      await enter()
      check(await t.locator('#school .startHere').isVisible(), 'Missing Flight School nudge')
      check(
        await t
          .locator('#school')
          .innerText()
          .then((text) => /Flight School/i.test(text)),
        'Needs a visible label'
      )
      check(
        (await t.locator('#school .startHere').evaluate((el) => el.getAnimations().length > 0)) ===
          (width !== 320),
        'missing invitation motion'
      )
      await t.click('#school')
      await t.waitForSelector('#lesson')
      await t.click('#skipSchool')
      await t.waitForSelector('#loading')
      await enter()
      check(!(await t.locator('#school .startHere').isVisible()), 'Nudge repeated')
      check(await t.locator('#school').isVisible(), 'School should stay available')
      results.push(width)
    } finally {
      await ctx.close()
    }
  }
  return results
}
