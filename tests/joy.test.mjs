import { FlightTape } from '../src/sky/tape.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race, classes, LAP } from '../src/sky/race.js'
const type = (r, w) => {
  for (const c of w) r.type(c)
}
const start = (id = 0, mode = 'rookie', school = false) => {
  const r = new Race(id, mode, 'fox', null, { school })
  type(r, 'launch')
  r.advance(r.countLength)
  return r
}
const clear = (r) => {
  if (r.glide) r.advance(r.glide + 0.03)
}
const word = (r) => type(r, r.options[0].word)
test('class speeds separate, scenic time protects lift and excludes forced downtime from WPM', () => {
  const times = []
  for (const m of ['rookie', 'racer', 'ace']) {
    const r = start(0, m)
    r.advance(1)
    word(r)
    const elapsed = r.realTime,
      lift = r.lift,
      d = r.distance
    assert.ok(r.glide >= classes[m].glide)
    r.type('x')
    assert.equal(r.misses, 0)
    r.paused = true
    r.advance(3)
    assert.equal(r.distance, d)
    r.paused = false
    r.advance(r.glide - 0.03)
    assert.ok(r.lift >= lift - 0.03)
    assert.equal(r.realTime, elapsed)
    assert.ok(r.distance > d)
    times.push(r.distance / (r.time || 1))
  }
  assert.ok(times[0] < times[1] && times[1] < times[2], times)
})
test('Aurora always speaks, even after an earned power. No race letter selects a card', () => {
  const r = start(2)
  for (let i = 0; i < 3; i++) {
    word(r)
    assert.ok(r.glide >= 2.5)
    clear(r)
  }
  assert.equal(r.choice.length, 2)
  assert.equal(r.options.length, 0)
  const n = r.hits
  r.type('x')
  assert.equal(r.hits, n)
  assert.equal(r.misses, 0)
  const pick = r.choice[1]
  assert.ok(r.choose(1))
  assert.equal(r.held, pick)
  assert.ok(!r.choose(0))
  clear(r)
  assert.equal(r.events.filter((e) => e.name === 'speak').length, 4)
  assert.ok(r.bee.entry)
  assert.ok(r.use())
})
test('choices are bounded, respect pause and keep an existing power', () => {
  const r = start()
  for (let i = 0; i < 3; i++) {
    word(r)
    clear(r)
  }
  assert.ok(r.choice)
  const left = r.pickTime
  r.paused = true
  r.advance(14)
  assert.equal(r.pickTime, left)
  r.paused = false
  r.advance(10)
  assert.ok(!r.choice && r.held)
  const kept = r.held
  for (let i = 0; i < 3; i++) {
    word(r)
    clear(r)
  }
  assert.equal(r.held, kept)
  assert.equal(r.choice, null)
})
test('Sunset allows a tap to select, but all letters must still be earned', () => {
  const r = start(1)
  for (let i = 0; i < 2; i++) {
    word(r)
    clear(r)
  }
  const [, b] = r.options
  assert.ok(r.choose(1))
  assert.equal(r.offset, 0)
  assert.equal(r.held, null)
  assert.equal(r.options[0].word, b.word)
  word(r)
  assert.equal(r.held, b.item)
})
test('school teaches Boost and Shield in either order, then one player-triggered cinematic', () => {
  for (const pick of [0, 1]) {
    const r = start(0, 'rookie', true)
    assert.equal(r.length, LAP)
    for (let i = 0; i < 3; i++) {
      word(r)
      clear(r)
    }
    r.advance(15)
    assert.ok(r.choice)
    r.choose(pick)
    const seen = []
    for (let i = 0; i < 40 && r.phase === 'race'; i++) {
      if (r.held) {
        seen.push(r.held)
        if (r.held === 'rocket') {
          r.advance(12)
          assert.equal(r.shots.length, 0)
          assert.ok(!r.highlight && !r.options.length)
          assert.ok(r.use())
          assert.equal(r.shots[0].source, r.pilot)
          r.advance(2.9)
          assert.equal(r.highlight?.key, r.rivals[1].key)
          assert.ok(r.rivals[1].spin > 0)
          assert.equal(r.options.length, 0)
          r.advance(2)
          assert.ok(!r.highlight && !r.options.length)
        } else r.use()
      } else if (r.glide) clear(r)
      else if (r.choice) r.choose(0)
      else {
        r.advance(1)
        word(r)
      }
    }
    assert.equal(seen[2], 'rocket')
    assert.deepEqual(seen.sort(), ['boost', 'rocket', 'shield'])
    assert.equal(r.events.filter((e) => e.name === 'highlight').length, 1)
    assert.ok(r.events.some((e) => e.name === 'block'))
    assert.ok(r.phase !== 'race')
    type(r, 'land')
    r.advance(15)
    assert.ok(r.done && !r.rescues)
  }
})
test('highlights only retain short real samples and are safe on a short flight', async () => {
  const tape = new FlightTape()
  const source = { x: 0 }
  assert.equal(tape.play(0), null)
  for (let i = 0; i < 6000; i++) {
    source.x = i
    if (i === 120) tape.mark('Lift-off')
    if (i === 300) tape.mark('Low pass')
    if (i === 401) tape.mark('Low pass')
    if (i === 4800) tape.mark('Overtake')
    tape.record(1 / 60, () => ({ ...source }))
  }
  tape.finish()
  assert.equal(tape.clips.length, 3)
  assert.ok(tape.clips.every((c) => c.frames.length <= 65))
  assert.ok(tape.play(0).a.x < 120)
  assert.equal(tape.play(8).title, 'Overtake')
  assert.equal(tape.play(10), null)
  assert.equal(tape.play(99), null)
})
test('a first animation frame delivered before the click timestamp stays in the first clip', () => {
  const tape = new FlightTape()
  tape.mark('Lift-off')
  for (let i = 0; i < 20; i++) tape.record(0.05, () => ({ i }))
  tape.finish()
  assert.equal(tape.play(-0.008)?.title, 'Lift-off')
})
test('an emergency typing dodge keeps its seconds when no word is on screen', () => {
  const r = start()
  r.distance = 50
  r.type('s')
  r.type('u')
  r.fire(r.rivals[0], r)
  r.type('n')
  const left = r.threat.left
  r.advance(1.75)
  assert.equal(r.threat.left, left)
  assert.equal(r.threat.dodge, 2)
})
test('only the first listen is free on the typing clock', () => {
  const r = start(2)
  r.advance(0.3)
  assert.equal(r.realTime, 0)
  r.advance(1.7)
  const t = r.realTime
  r.replay()
  r.advance(0.5)
  assert.ok(r.realTime - t > 0.49)
})
test('celebration launches only at contact and fireworks stay above the strip', async () => {
  const { sparkPose, landingShot } = await import('../src/sky/finish.js')
  for (let style = 0; style < 3; style++) {
    const view = landingShot(style, 24)
    assert.ok(Math.abs(view.side) > 4 && view.height > 1)
    for (let i = 0; i < 180; i++) {
      for (let f = 0; f < 145; f += 4) {
        const t = f / 144
        const pose = sparkPose(i, t, style)
        if (pose) assert.ok(t >= 0.125 && pose.y > 0 && Number.isFinite(pose.x + pose.z))
      }
    }
  }
  assert.equal(new Set([0, 1, 2].map((style) => landingShot(style, 24).side)).size, 3)
})
test('boost plumes share the sky volume and release the effect as boost expires', async () => {
  const T = await import('three/webgpu')
  const { thrusters } = await import('../src/sky/thrusters.js')
  const body = new T.Group()
  const jets = thrusters(body, new T.Data3DTexture(new Uint8Array(8), 2, 2, 2))
  jets(true, 2, false)
  const pair = body.children[0]
  assert.ok(pair.visible)
  assert.equal(pair.children.filter((m) => m.material.isNodeMaterial).length, 2)
  jets(false, 2.1, false)
  assert.ok(!pair.visible)
})

test('a slow student can use Star Rocket before landing with the cinematic turned off', () => {
  const r = start(0, 'rookie', true)
  r.cinematic = false
  for (let n = 0; n < 6; n++) {
    r.advance(9)
    word(r)
    clear(r)
    if (r.choice) r.choose(0)
    if (r.held && r.held !== 'rocket') {
      r.use()
      clear(r)
    }
  }
  r.advance(90)
  assert.equal(r.held, 'rocket')
  assert.equal(r.phase, 'race')
  r.use()
  assert.equal(r.shots[0].target, 'luna')
  r.advance(3)
  assert.ok(r.events.some((e) => e.name === 'impact' && e.value.kind === 'rocket'))
  assert.equal(r.highlights, 0)
  assert.equal(r.shots.length, 0)
})

test('cloud opens a moving scenic chase before the box, with time to fly before a reminder', () => {
  const r = start(0, 'rookie', true)
  for (let i = 0; i < 5; i++) {
    word(r)
    clear(r)
    if (r.choice) r.choose(0)
    if (r.held) {
      r.use()
      clear(r)
    }
  }
  assert.equal(r.options[0].word, 'cloud')
  word(r)
  r.advance(3)
  assert.ok(r.glide && !r.pickupAhead && !r.held)
  r.advance(3)
  assert.ok(r.pickupAhead)
  clear(r)
  assert.equal(r.held, 'rocket')
  assert.ok(r.rivals[1].distance > r.distance)
  const d = r.distance
  r.advance(3)
  assert.ok(r.distance > d + 22 && r.cueDelay > 0)
  r.advance(2)
  assert.equal(r.cueDelay, 0)
  assert.ok(r.use())
})

test('a learner typing one key a second still finishes the lesson in one circuit', () => {
  const r = start(0, 'rookie', true)
  for (let i = 0; i < 135 && !r.done; i++) {
    if (r.choice) r.choose(0)
    else if (r.held) {
      r.advance(4)
      r.use()
    } else if (r.options.length && !r.ready) r.type(r.options[0].word[r.offset])
    r.advance(1)
  }
  assert.equal(r.length, LAP)
  assert.ok(r.done)
})
