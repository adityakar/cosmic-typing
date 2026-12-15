async (page) => {
  const origin = await page.evaluate(() => location.origin)
  const out = []
  const check = (ok, reason) => {
    if (!ok) throw Error(reason)
  }
  for (const kind of ['android', 'iphone', 'app', 'desktop']) {
    const mobile = kind !== 'desktop'
    const ios = kind === 'iphone'
    const ctx = await page
      .context()
      .browser()
      .newContext({
        viewport: mobile
          ? { width: ios ? 390 : 363, height: ios ? 844 : 800 }
          : { width: 1250, height: 830 },
        isMobile: mobile,
        hasTouch: mobile,
        deviceScaleFactor: mobile ? 2 : 1,
        ...(mobile
          ? {
              userAgent: ios
                ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1'
                : 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/158.0.0.0 Mobile Safari/537.36'
            }
          : {})
      })
    const t = await ctx.newPage()
    try {
      const issues = []
      t.on('pageerror', (e) => issues.push(e.message))
      const snap = async (tag) => {
        await t.waitForTimeout(380)
        await t.screenshot({
          path: '.playwright-cli/add-' + kind + '-' + tag + '.jpg',
          scale: 'css',
          quality: 94
        })
      }
      await t.addInitScript((kind) => {
        if (kind === 'app') Object.defineProperty(navigator, 'standalone', { value: true })
        if (!localStorage.getItem('sky-sprint-v1'))
          localStorage.setItem(
            'sky-sprint-v1',
            JSON.stringify({
              version: 2,
              prefs: { invited: true, laps: 1, sound: false, fullscreen: false, motion: false }
            })
          )
        window.called = 0
        window.installOffer = (outcome) => {
          const e = new Event('beforeinstallprompt', { cancelable: true })
          e.prompt = () => {
            window.called++
            return Promise.resolve({ outcome })
          }
          window.dispatchEvent(e)
          return e.defaultPrevented
        }
      }, kind)
      async function open() {
        await t.goto(origin)
        await t.waitForSelector('#slide')
        if (!mobile) await t.click('#slide')
        else {
          await t.waitForTimeout(390)
          const b = await t.locator('#slide').boundingBox()
          await t.mouse.move(b.x + b.height / 2, b.y + b.height / 2)
          await t.mouse.down()
          await t.mouse.move(b.x + b.width - b.height / 2, b.y + b.height / 2, { steps: 15 })
          await t.mouse.up()
        }
        await t.waitForSelector('#welcome', { state: 'detached' })
      }
      async function finish() {
        await t.evaluate(async () => {
          const { Race } = await import(
            performance.getEntriesByType('resource').find((e) => e.name.includes('/sky/race.js')).name
          )
          const advance = Race.prototype.advance
          Race.prototype.advance = function (dt) {
            window.pilot = this
            advance.call(this, dt)
          }
        })
        await t.click('#play')
        await t.waitForFunction(() => {
          const b = document.getElementById('startNow')
          if (b && !b.hidden) b.click()
          return !!window.pilot
        })
        check(!(await t.locator('.installPass').count()), 'unexpected install row at launch')
        await t.keyboard.type('launch')
        await t.evaluate(() => pilot.advance(pilot.countdown))
        await t.keyboard.type(await t.evaluate(() => pilot.options[0].word), { delay: 380 })
        await t.evaluate(() => {
          pilot.distance = pilot.length - 96
          pilot.lastHit = pilot.time
          pilot.speed = 22
        })
        await t.waitForFunction(() => pilot.phase === 'approach')
        await t.keyboard.type('land')
        await t.evaluate(() => pilot.advance(6))
        await t.waitForSelector('#next', { timeout: 7500 })
      }
      await open()
      if (kind === 'app' || !mobile) {
        await t.click('#options')
        await t.waitForSelector('#mix')
        check(!(await t.locator('.installPass').count()), 'install option in app or desktop')
      } else {
        if (!ios)
          check(await t.evaluate(() => installOffer('dismissed')), 'native banner was not deferred')
        await finish()
        check(await t.locator('.flightChoices .installAction').isVisible(), 'missing invitation')
        check(await t.evaluate(() => called === 0), 'automatically prompted')
        check(
          (await t.locator('.installAction small').textContent()) === 'Launch Sky Sprint from your apps',
          'installation copy'
        )
        await snap('first')
        if (ios) {
          await t.evaluate(() => {
            Object.defineProperty(document, 'fullscreenElement', {
              configurable: true,
              value: document.documentElement
            })
            document.exitFullscreen = async () => {
              Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
              document.dispatchEvent(new Event('fullscreenchange'))
            }
          })
          await t.tap('.installAction')
          check(await t.evaluate(() => !document.fullscreenElement), 'toolbar should be visible')
          check((await t.locator('#next').count()) === 1, 'lost results after leaving fullscreen')
          await t.waitForSelector('#installHelp')
          const text = await t.locator('#installHelp').innerText()
          check(
            text.includes('Open as Web App') &&
              text.includes('Share') &&
              !/progress|pilot|save/i.test(text),
            'iOS guide'
          )
          await snap('guide')
          await t.tap('#installHelp button')
          await t.tap('.ignoreInstall')
        } else {
          await t.tap('.installAction')
          check(await t.evaluate(() => called === 1), 'prompt count')
        }
        check(!(await t.locator('.installPass').count()), 'still prompting')
        await t.tap('#homeBtn')
        await open()
        await finish()
        check(!(await t.locator('.installPass').count()), 'repeated after reload')
        await t.tap('#homeBtn')
        await t.tap('#options')
        await t.waitForSelector('#mix .installAction')
        check(
          (await t.locator('.installAction small').textContent()) === 'Launch Sky Sprint from your apps',
          'installation copy'
        )
        await snap('settings')
        if (!ios) {
          await t.tap('.installAction')
          await t.waitForSelector('#installHelp')
          check((await t.locator('#installHelp').innerText()).includes('Chrome'), 'menu fallback')
          await snap('manual')
          await t.tap('#installHelp button')
          await t.evaluate(() => installOffer('accepted'))
          await t.tap('.installAction')
          check(await t.evaluate(() => called === 1), 'second attempt')
          check(!(await t.locator('.installPass').count()), 'installed action stayed')
        }
      }
      check(!issues.length, issues.join('|'))
      out.push(kind)
    } catch (e) {
      await t
        .screenshot({ path: '.playwright-cli/add-error-' + kind + '.jpg', scale: 'css' })
        .catch(() => {})
      throw e
    } finally {
      await ctx.close()
    }
  }
  return out
}
