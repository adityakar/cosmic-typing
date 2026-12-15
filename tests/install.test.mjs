import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { installPlatform, installation } from '../src/sky/install.js'

function browser(ua = 'Android Chrome') {
  const win = new EventTarget()
  const values = new Map()
  win.navigator = { userAgent: ua, maxTouchPoints: 5 }
  win.matchMedia = () => ({ matches: false })
  win.document = { fullscreenElement: null, querySelectorAll: () => [] }
  win.localStorage = { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) }
  return win
}

test('mobile platforms include desktop-class iPad Safari, without hijacking desktop browsers', () => {
  assert.equal(installPlatform(browser('iPhone Safari')), 'ios')
  assert.equal(installPlatform(browser('Macintosh Safari')), 'ios')
  assert.equal(installPlatform(browser('Android Chrome')), 'android')
  const tablet = browser('Linux Chrome')
  tablet.navigator.userAgentData = { platform: 'Android' }
  assert.equal(installPlatform(tablet), 'android')
  const desktop = browser('Macintosh Chrome')
  desktop.navigator.maxTouchPoints = 0
  assert.equal(installPlatform(desktop), null)
  assert.equal(installPlatform(browser('Windows NT Win64')), null)
})

test('an installed launch is different from a browser game that just went fullscreen', () => {
  const win = browser()
  win.matchMedia = () => ({ matches: true })
  assert.equal(installPlatform(win), null)
  win.document.fullscreenElement = {}
  assert.equal(installPlatform(win), 'android')
  const ios = browser('iPhone')
  ios.navigator.standalone = true
  assert.equal(installPlatform(ios), null)
})

test('a first race offer is remembered separately from flight saves and works when storage is unavailable', () => {
  const win = browser()
  win.localStorage.setItem('sky-sprint-v1', 'keep')
  const state = installation(win)
  assert.ok(state.canInvite())
  state.remember()
  assert.ok(!state.canInvite())
  assert.ok(!installation(win).canInvite())
  assert.equal(win.localStorage.getItem('sky-sprint-v1'), 'keep')
  const restricted = browser()
  Object.defineProperty(restricted, 'localStorage', {
    get() {
      throw Error('denied')
    }
  })
  const local = installation(restricted)
  local.remember()
  assert.equal(local.canInvite(), false)
})

test('native confirmation requires a tap, never reuses an event or treats dismissal as installation', async () => {
  const win = browser(),
    state = installation(win)
  let calls = 0
  const offer = new Event('beforeinstallprompt', { cancelable: true })
  offer.prompt = () => {
    calls++
    return Promise.resolve({ outcome: 'dismissed' })
  }
  win.dispatchEvent(offer)
  assert.ok(offer.defaultPrevented)
  assert.equal(calls, 0)
  const result = state.request()
  assert.equal(calls, 1)
  assert.equal(await result, 'dismissed')
  assert.equal(await state.request(), 'guide')
  assert.equal(calls, 1)
  assert.ok(state.available())
  win.dispatchEvent(new Event('appinstalled'))
  assert.equal(state.available(), false)
  assert.equal(state.canInvite(), false)
})

test('installation handles legacy userChoice, failed prompts and a second attempt through Settings', async () => {
  const win = browser(),
    state = installation(win)
  const denied = new Event('beforeinstallprompt')
  denied.prompt = () => Promise.reject(Error('blocked'))
  win.dispatchEvent(denied)
  assert.equal(await state.request(), 'guide')
  const retry = new Event('beforeinstallprompt')
  retry.prompt = () => {}
  retry.userChoice = Promise.resolve({ outcome: 'accepted' })
  win.dispatchEvent(retry)
  assert.equal(await state.request(), 'accepted')
  assert.equal(state.available(), false)
})

test('the Sky Sprint launcher points to new, correctly sized Kit icons', () => {
  const info = JSON.parse(fs.readFileSync('public/site.webmanifest', 'utf8'))
  assert.equal(info.name, 'Sky Sprint')
  assert.deepEqual(
    info.icons.map((icon) => icon.sizes),
    ['192x192', '512x512']
  )
  for (const icon of info.icons) {
    assert.match(icon.src, /sky-sprint/)
    if (icon.sizes === '512x512') assert.ok(icon.purpose?.split(' ').includes('maskable'))
    const data = fs.readFileSync('public' + icon.src)
    assert.equal(data.readUInt32BE(16) + 'x' + data.readUInt32BE(20), icon.sizes)
  }
})
