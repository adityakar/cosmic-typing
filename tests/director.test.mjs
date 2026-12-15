import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race, LAP, IGNITION } from '../src/sky/race.js'

const type = (race, text) => {
  for (const k of text) race.type(k)
}
function start(laps = 2, cinematic = true) {
  const r = new Race(0, 'rookie', 'fox', null, { laps, cinematic })
  r.advance(r.countdown)
  assert.equal(r.options[0].word, 'launch')
  type(r, 'launch')
  return r
}
test('the player waits for launch, landing cannot change finishing place or race time', () => {
  const r = new Race(0, 'rookie', 'fox', null, { laps: 1 })
  r.advance(12)
  assert.equal(r.distance, 0)
  type(r, 'laun')
  assert.equal(r.phase, 'launch')
  type(r, 'ch')
  r.distance = LAP - 0.03
  r.speed = 20
  r.advance(0.3)
  assert.equal(r.phase, 'landing')
  const stats = r.stats()
  const order = r.place
  r.advance(0.3)
  assert.equal(r.done, false)
  assert.equal(r.options[0].word, 'land')
  type(r, 'land')
  r.advance(3)
  assert.ok(r.done)
  assert.equal(r.place, order)
  assert.deepEqual(r.stats(), stats)
})
test('lap count controls finishes, including rivals, and lap events', () => {
  for (const n of [1, 2, 3, 4, 5]) {
    const r = start(n)
    r.speed = 20
    for (let i = 1; i <= n; i++) {
      r.distance = i * LAP - 0.02
      r.rivals[0].distance = r.distance
      r.rivals[0].speed = 25
      r.advance(0.05)
      assert.equal(r.lap, Math.min(n, i + 1))
      assert.equal(r.rivals[0].finished, i === n)
      assert.equal(r.phase, i === n ? 'landing' : 'race')
    }
    assert.equal(r.events.filter((e) => e.name === 'lap').length, n - 1)
  }
  assert.equal(start(42).laps, 2)
})
test('slow motion has a real-time limit, accepts typing and protects lift and all racers', () => {
  const r = start()
  r.distance = 300
  r.rivals[0].distance = 310
  r.impact(r.rivals[0], 'rocket')
  assert.ok(r.highlight)
  r.type('s')
  assert.equal(r.offset, 1)
  r.advance(1)
  assert.ok(r.time < 0.5)
  assert.ok(r.rivals[0].distance < 321)
  assert.ok(r.lift > 0.9)
  r.advance(1)
  assert.ok(!r.highlight)
  assert.equal(r.realTime.toFixed(2), '2.00')
  assert.equal(r.stats().wpm, 6)
})
test('camera switch, near-line suppression, spacing and two-shot cap', () => {
  const off = start(1, false)
  off.distance = 220
  off.impact(off, 'rocket')
  assert.ok(!off.highlight)
  const r = start(5)
  for (let i = 0; i < 3; i++) {
    r.distance = 220 + i * 500
    r.time = i * 35
    r.immune = 0
    r.impact(r, 'rocket')
    assert.equal(!!r.highlight, i < 2)
    r.advance(2)
    r.immune = 0
    r.impact(r, 'rocket')
    assert.ok(!r.highlight)
  }
  const near = start(1)
  near.distance = LAP - 22
  near.impact(near, 'rocket')
  assert.ok(!near.highlight)
})

test('every course has a continuous flat runway and a low pass above water', async () => {
  const { coursePath } = await import('../src/sky/track.js')
  for (const id of [0, 1, 2]) {
    const { at } = coursePath(id)
    assert.ok(at(0).distanceTo(at(LAP)) < 0.01)
    assert.equal(at(40).y, at(-24).y)
    assert.ok(at(394).y < 2.2)
    for (let d = 0; d <= LAP; d++) assert.ok(at(d).y >= 1.5)
  }
})

test('launch animation drops before ignition, points along the curve and arrives at the target', async () => {
  const { starFlight } = await import('../src/sky/choreography.js')
  const T = await import('three/webgpu')
  const from = new T.Vector3(0, 10, 0),
    to = new T.Vector3(5, 12, -20)
  const right = new T.Vector3(1, 0, 0)
  const sample = (age) => starFlight(from, to, right, age, 2.1)
  assert.ok(sample(IGNITION).y < sample(0.1).y)
  assert.ok(sample(2.1).distanceTo(to) < 0.01)
  assert.ok(sample(1.6).z < sample(1.2).z)
})

test('touchdown emits just one tire cue at contact after the last key', () => {
  const r = start(1)
  r.distance = LAP - 0.01
  r.speed = 24
  r.advance(0.1)
  type(r, 'land')
  const total = () => r.events.filter((e) => e.name === 'touchdown').length
  assert.equal(total(), 0)
  r.advance(0.4)
  assert.equal(total(), 1)
  r.advance(4)
  assert.equal(total(), 1)
})
test('rivals spinning each other do not trigger the player camera', () => {
  const r = start()
  r.distance = 286
  r.rivals[0].distance = 291
  r.impact(r.rivals[0], 'rocket', r.rivals[1].key)
  assert.equal(r.highlight, null)
})

test('race rules and title entry do not import the 3D engine before launch', async () => {
  const fs = await import('node:fs')
  const seen = new Set()
  async function walk(url) {
    if (seen.has(url.href)) return
    seen.add(url.href)
    const text = fs.readFileSync(url, 'utf8')
    for (const [, path] of text.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) {
      assert.ok(!path.startsWith('three'), url.pathname + ' pulled in ' + path)
      if (path.startsWith('.')) await walk(new URL(path, url))
    }
  }
  await walk(new URL('../src/sky/main.js', import.meta.url))
})

test('slow motion advances race distance on every fixed step and protects against stalling', () => {
  const r = start()
  r.distance = 300
  r.speed = 26
  r.impact(r, 'rocket')
  for (let i = 0; i < 40; i++) {
    const d = r.distance
    r.advance(1 / 60)
    assert.ok(r.distance > d)
  }
  assert.equal(r.rescues, 0)
})
test('assist completes a missed landing without losing the locked result', () => {
  const r = start(1)
  r.distance = LAP - 0.02
  r.speed = 20
  r.advance(0.1)
  const fixed = r.stats()
  r.advance(15)
  assert.ok(r.done)
  assert.deepEqual(fixed, r.stats())
})
test('lap records compare like with like and preserve the earlier two-lap best', async () => {
  const { raceRecord, importRecords } = await import('../src/sky/flight.js')
  const original = { stars: 3, score: 1200, accuracy: 92, wpm: 11 }
  const next = raceRecord(original, { stars: 2, score: 5000, accuracy: 89, wpm: 16 }, 5)
  const reload = importRecords({ version: 2, best: [next] })[0]
  assert.equal(reload.stars, 3)
  assert.equal(reload.byLaps[2].score, 1200)
  assert.equal(reload.byLaps[5].score, 5000)
  assert.equal(reload.recent, 16)
})

test('typing during the count arms takeoff and a late launch gives rivals a head start', () => {
  const early = new Race(0, 'rookie', 'fox')
  type(early, 'launch')
  assert.equal(early.offset, 6)
  early.advance(early.countdown - 0.1)
  assert.equal(early.distance, 0)
  early.advance(0.5)
  assert.ok(early.distance > 0)
  const late = new Race(0, 'rookie', 'fox')
  type(late, 'la')
  late.advance(late.countdown + 3)
  assert.ok(late.rivals.every((r) => r.distance > 20))
  assert.equal(late.distance, 0)
  assert.equal(late.offset, 2)
  type(late, 'unch')
  late.advance(0.2)
  assert.equal(late.place, 3)
  assert.ok(late.distance > 0)
})
test('land is available on final approach, with no stop before touchdown', () => {
  const r = start(3)
  r.distance = 3 * LAP - 110
  r.speed = 24
  r.advance(0.1)
  assert.equal(r.options[0].word, 'land')
  assert.ok(r.distance < r.length)
  const initial = r.distance
  type(r, 'land')
  r.advance(0.6)
  assert.ok(r.distance > initial)
  assert.ok(!r.done)
  r.advance(7)
  assert.ok(r.done)
  assert.equal(r.events.filter((e) => e.name === 'touchdown').length, 1)
})

test('auto resists a single slow pan, then trims supersampling before losing lighting', async () => {
  const { adjustQuality } = await import('../src/sky/graphics.js')
  const state = { quality: 2, post: true, good: 0, ceiling: 2 }
  for (const fps of [40, 60, 39]) adjustQuality(state, fps)
  assert.equal(state.quality, 2)
  assert.equal(state.post, true)
  adjustQuality(state, 39)
  assert.equal(state.quality, 1)
  assert.equal(state.post, true)
  for (let i = 0; i < 8; i++) adjustQuality(state, 60)
  assert.equal(state.quality, 1, 'no promotion back into an unsustainable tier')
  for (let i = 0; i < 2; i++) adjustQuality(state, 34)
  assert.equal(state.post, false)
  assert.equal(state.quality, 1)
  for (let i = 0; i < 2; i++) adjustQuality(state, 32)
  assert.equal(state.quality, 0)
  for (let i = 0; i < 4; i++) adjustQuality(state, 60)
  assert.equal(state.quality, 0, 'no second shadow recompile before next race')
  assert.equal(state.post, false)
})

test('preflight sizes the Auto buffer from the median and leaves manual limits alone', async () => {
  const { autoPixels } = await import('../src/sky/graphics.js')
  assert.equal(autoPixels([12, 11, 93], 4100000), 4100000)
  assert.equal(autoPixels([36, 32, 27], 4100000), 1900000)
  assert.equal(autoPixels([10, 12, 14], 1080000), 1080000)
  const mac = autoPixels([23, 22, 24], 4100000)
  assert.ok(mac > 2200000 && mac < 2600000)
  assert.equal(autoPixels([], 4100000), 1900000)
})

test('Auto verifies a scaled render and safely handles interrupted and small windows', async () => {
  const { preflightBudget } = await import('../src/sky/graphics.js')
  const trial = (tested, ...samples) => preflightBudget(tested, async () => samples.shift())
  assert.equal(await trial(4100000, [11]), null)
  assert.equal(await trial(1080000, [26, 22, 22]), null)
  assert.equal(await trial(1080000, [12, 11, 12]), 1080000)
  assert.equal(await trial(4100000, [22, 23, 22], [26, 19, 20]), null)
  assert.equal(await trial(4100000, [22, 23, 22], [30, 14, 13]), Math.floor((4100000 * 13) / 22))
})

test('aborting preflight releases a suspended animation frame immediately', async () => {
  const { nextPaint } = await import('../src/sky/graphics.js')
  const controller = new AbortController()
  let cancelled
  const raf = { requestAnimationFrame: () => 19, cancelAnimationFrame: (n) => (cancelled = n) }
  const wait = nextPaint(controller.signal, raf)
  controller.abort()
  assert.equal(await wait, false)
  assert.equal(cancelled, 19)
})

test('mobile auto preserves the mirror and shadows as its pixel budget falls', async () => {
  const { adjustQuality } = await import('../src/sky/graphics.js')
  const s = { quality: 2, ceiling: 2, post: false, touch: true, good: 0, pixels: 1825200 }
  for (const fps of [52, 60, 53]) adjustQuality(s, fps)
  assert.equal(s.quality, 2)
  assert.ok(!s.reduced)
  adjustQuality(s, 53)
  assert.equal(s.quality, 1)
  assert.equal(s.reduced, true)
  for (const fps of [50, 60, 51]) adjustQuality(s, fps)
  assert.ok(!s.trim)
  adjustQuality(s, 51)
  assert.equal(s.trim, 1350000)
  for (const fps of [38, 39]) adjustQuality(s, fps)
  assert.equal(s.quality, 1)
  assert.equal(s.trim, 850000)
  for (let i = 0; i < 8; i++) adjustQuality(s, 60)
  assert.equal(s.quality, 1)
  assert.equal(s.ceiling, 1)
})

test('Auto on a smaller screen skips ineffective reductions and keeps a necessary fallback for the race', async () => {
  const { adjustQuality } = await import('../src/sky/graphics.js')
  const s = { quality: 1, ceiling: 2, post: false, touch: true, good: 0, pixels: 1024000 }
  for (const fps of [39, 39]) adjustQuality(s, fps)
  assert.equal(s.quality, 1)
  assert.equal(s.trim, 850000)
  for (const fps of [25, 26]) adjustQuality(s, fps)
  assert.equal(s.quality, 0)
  for (let i = 0; i < 6; i++) adjustQuality(s, 60)
  assert.equal(s.quality, 0)
})

test('smooth phone flight can earn more detail without showing a downgrade message', async () => {
  const { adjustQuality } = await import('../src/sky/graphics.js')
  const s = { quality: 1, ceiling: 2, post: false, touch: true, good: 0 }
  for (let i = 0; i < 4; i++) adjustQuality(s, 60)
  assert.equal(s.quality, 1)
  for (let i = 0; i < 2; i++) adjustQuality(s, 60)
  assert.equal(s.quality, 2)
  assert.ok(!s.reduced)
})

test('a lost desktop lighting pass is a real Auto downgrade', async () => {
  const { adjustQuality } = await import('../src/sky/graphics.js')
  const s = { quality: 1, ceiling: 1, post: true, good: 0 }
  adjustQuality(s, 37)
  assert.ok(!s.reduced)
  adjustQuality(s, 38)
  assert.equal(s.post, false)
  assert.equal(s.reduced, true)
})

test('quality notice waits for a clear moment, yields to alerts and appears once', async () => {
  const { qualityMessage } = await import('../src/sky/instruments.js')
  for (const target of ['phone', 'computer']) {
    const read = qualityMessage()
    assert.equal(read(null, 0, true), '')
    assert.equal(read(target, 1, false), '')
    const line = read(target, 4, true)
    assert.ok(line.includes(target) && line.includes('this race'))
    assert.equal(read(target, 5, true), line)
    assert.equal(read(target, 6, false), '')
    assert.equal(read(target, 7, true), '')
    assert.equal(read(target, 22, true), '')
    const next = qualityMessage()
    assert.equal(next(target, 4, true), line)
    assert.equal(next(target, 9, true), '')
  }
})

test('a failed warmup restores culling and nested visibility before launch', async () => {
  const { warmScene } = await import('../src/sky/graphics.js')
  const { Scene, Group, Mesh } = await import('three/webgpu')
  const scene = new Scene(),
    group = new Group(),
    mesh = new Mesh()
  group.visible = false
  scene.add(group)
  group.add(mesh)
  assert.throws(
    () =>
      warmScene(scene, () => {
        assert.equal(group.visible, true)
        assert.equal(mesh.frustumCulled, false)
        throw new Error('render failed')
      }),
    /render failed/
  )
  assert.equal(group.visible, false)
  assert.equal(mesh.frustumCulled, true)
  assert.equal(mesh.visible, true)
})

test('a low plane climbs smoothly into assisted final approach', () => {
  const r = start(1)
  r.distance = LAP - 138.1
  r.speed = 20
  r.lift = 0.6
  r.advance(1 / 60)
  assert.equal(r.phase, 'approach')
  assert.ok(Math.abs(r.lift - 0.6) < 0.01)
  r.advance(0.4)
  assert.ok(r.lift > 0.6 && r.lift < 1)
  r.advance(2)
  assert.ok(r.lift > 0.98)
})
