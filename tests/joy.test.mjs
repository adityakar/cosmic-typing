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
test('only the launch and final runway get a closer view, with extra wing room on phones', async () => {
  const { runwayCloseup } = await import('../src/sky/finish.js')
  for (const aspect of [0.62, 1.64, 2.9]) {
    const weight = (d) => runwayCloseup(d, 2 * LAP, aspect)
    assert.ok(weight(-22) >= 0.19 && weight(-22) <= 0.32)
    assert.equal(weight(-22), weight(2 * LAP + 24))
    for (const d of [50, LAP, 2 * LAP - 90]) assert.equal(weight(d), 0)
    for (let d = -22; d < 2 * LAP + 45; d += 0.5)
      assert.ok(Math.abs(weight(d + 0.5) - weight(d)) < 0.008)
  }
  assert.equal(runwayCloseup(-22, LAP, 1.64, 1), 0, 'keep the wide establishing shot')
  assert.ok(runwayCloseup(0, LAP, 0.62) < runwayCloseup(0, LAP, 1.7))
})

test('landing prompt eases a moving glide back to chase view without dragging the plane backwards', async () => {
  const { joinApproach } = await import('../src/sky/finish.js')
  const { PerspectiveCamera, Object3D } = await import('three/webgpu')
  const camera = new PerspectiveCamera(),
    plane = new Object3D()
  camera.position.set(3, 4, -12)
  camera.rotateY(0.22)
  const join = joinApproach(camera, plane)
  let previous = camera.quaternion.clone()
  for (let i = 0; i <= 36; i++) {
    plane.position.x += 0.4
    camera.position.set(plane.position.x, 3, -9)
    camera.quaternion.identity()
    join(i / 60)
    assert.ok(previous.angleTo(camera.quaternion) < 0.012)
    previous.copy(camera.quaternion)
    if (i === 0) assert.equal(camera.position.x, plane.position.x + 3)
  }
  assert.equal(camera.position.x, plane.position.x)
  assert.equal(camera.quaternion.w, 1)
})

test('landing orbit and fireworks continue independently after the race clock stops', async () => {
  const { landingShot, sparkPose, celebrationProgress } = await import('../src/sky/finish.js')
  const r = start()
  r.phase = 'rollout'
  r.advance(2.5)
  assert.ok(r.done)
  const end = celebrationProgress(r.rollout, 0)
  const later = celebrationProgress(r.rollout, 0.2)
  assert.ok(later > end)
  for (let style = 0; style < 3; style++) {
    const views = [0, 0.15, 0.3, 0.45, 0.6].map((after) =>
      landingShot(style, 24, celebrationProgress(1, after))
    )
    for (let i = 1; i < views.length; i++) {
      const arc = Math.hypot(views[i].side - views[i - 1].side, views[i].along - views[i - 1].along)
      assert.ok(arc > 0.01 && arc < 0.5)
    }
    assert.ok(
      Array.from({ length: 48 }, (_, i) => i + 144).some(
        (i) => sparkPose(i, end, style)?.y > sparkPose(i, later, style)?.y
      )
    )
    for (let i = 0; i < 192; i++)
      assert.equal(sparkPose(i, celebrationProgress(1, 0.65), style, 0.156), null)
  }
  assert.equal(r.rollout, 1)
  assert.equal(r.events.filter((e) => e.name === 'finish').length, 1)
})

test('the landing roll starts at approach speed, brakes smoothly and stops on the strip', () => {
  for (const ready of [true, false]) {
    const r = start()
    r.phase = 'approach'
    r.speed = ready ? 29 : 20
    r.ready = ready
    r.distance = r.length - 0.01
    r.advance(1 / 60)
    assert.equal(r.phase, ready ? 'rollout' : 'landing')
    while (r.phase === 'landing') r.advance(1 / 60)
    let last = 0,
      velocity = ready ? 29 : 16
    for (let frame = 1; frame <= 144; frame++) {
      r.advance(1 / 60)
      const next = r.rollDistanceAt(r.rollout)
      const rate = (next - last) * 60
      if (frame === 1) assert.ok(Math.abs(rate - velocity) < 0.35)
      assert.ok(rate >= 0 && rate <= velocity + 0.001)
      assert.ok(Math.abs(rate - r.speed) < 0.35)
      velocity = rate
      last = next
    }
    assert.ok(Math.abs(last - 24) < 0.001)
  }
})

test('sub-frame approach and braking stay in motion across the line on a 120 Hz display', () => {
  const r = start()
  r.phase = 'approach'
  r.ready = true
  r.speed = 29
  r.distance = r.length - 1.07
  let prev = r.distance
  for (let i = 0; i < 104; i++) {
    r.advance(1 / 120)
    const movement = r.runwayDistance - prev
    assert.ok(movement > 0.08 && movement < 0.25)
    if (i < 10) assert.ok(movement > 0.23)
    prev = r.runwayDistance
  }
  assert.equal(r.events.filter((e) => e.name === 'line').length, 1)
  assert.equal(r.events.filter((e) => e.name === 'touchdown').length, 1)
})

test('a steady engine only schedules gain changes when the mix changes', async () => {
  const { AudioTrack } = await import('../src/sky/sound.js')
  const audio = new AudioTrack()
  const calls = []
  audio.ctx = { currentTime: 4 }
  audio.prefs = { music: 1, effects: 1 }
  audio.track = 'soar'
  for (const key of ['soar', 'motor', 'afterburn']) {
    audio.gains[key] = { gain: { setTargetAtTime: (target) => calls.push([key, target]) } }
    audio.clips[key] = { paused: false, playbackRate: 1 }
  }
  const state = { speed: 20, phase: 'race', boost: true }
  for (let i = 0; i < 180; i++) audio.engine(state)
  assert.equal(calls.length, 3)
  audio.wordSource = {}
  audio.engine(state)
  assert.equal(calls.length, 6)
  audio.wordSource = null
  audio.engine(state)
  assert.deepEqual(calls.slice(6), calls.slice(0, 3))
  audio.mix('motor')
  audio.engine(state)
  assert.equal(calls.length, 10)
})

test('commentary ducking resumes after a score fade even if the requested volume is unchanged', async () => {
  const { AudioTrack } = await import('../src/sky/sound.js')
  const audio = new AudioTrack(),
    calls = []
  audio.ctx = { currentTime: 1 }
  audio.prefs = { music: 1 }
  audio.track = 'soar'
  audio.gains.soar = {
    gain: {
      cancelScheduledValues() {},
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      setTargetAtTime(value, time) {
        calls.push([value, time])
      }
    }
  }
  audio.setEngineLevel('soar', 0.5, 0.08)
  audio.fadeScore(true)
  audio.ctx.currentTime = 1.2
  audio.setEngineLevel('soar', 1, 0.08)
  assert.equal(calls.length, 1)
  audio.ctx.currentTime = 2
  audio.setEngineLevel('soar', 0.5, 0.08)
  assert.deepEqual(calls, [
    [0.175, 1],
    [0.175, 2]
  ])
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
