import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ShotClock } from '../src/sky/film-clock.js'
test('a delayed decoder starts at the first frame without skipping the opening cue', () => {
  const clock = new ShotClock()
  const video = { currentTime: 0, readyState: 4, videoWidth: 720 }
  for (let i = 0; i < 110; i++) clock.tick(0.02, video)
  assert.equal(clock.elapsed, 0)
  assert.equal(clock.started, false)
  video.currentTime = 0.08
  clock.tick(0.04, video)
  assert.equal(clock.elapsed, 0.08)
  assert.equal(clock.started, true)
})
test('a short stall preserves the media clock and a long one continues from that frame', () => {
  const clock = new ShotClock(),
    video = { currentTime: 7.45, readyState: 4, videoWidth: 720 }
  clock.tick(0.01, video)
  for (let i = 0; i < 12; i++) clock.tick(0.05, video)
  assert.equal(clock.elapsed, 7.45)
  assert.ok(clock.stalled)
  video.currentTime = 7.61
  clock.tick(0.1, video)
  assert.equal(clock.elapsed, 7.61)
  assert.ok(!clock.stalled)
  for (let i = 0; i < 60; i++) clock.tick(0.05, video)
  assert.ok(clock.fallback && clock.elapsed > 7.61)
  const elapsed = clock.elapsed
  video.currentTime = 1
  clock.tick(0.1, video)
  assert.ok(clock.elapsed > elapsed)
})
test('a failed or suppressed movie never deadlocks and a short clip keeps its last frame', () => {
  const clock = new ShotClock()
  clock.tick(0.04, null)
  assert.ok(clock.started)
  const load = new ShotClock()
  for (let i = 0; i < 80; i++) load.tick(0.05, { currentTime: 0 })
  assert.ok(load.started && load.fallback)
  const still = new ShotClock()
  still.tick(0.05, { ended: true, currentTime: 4.96 })
  still.tick(0.05, { ended: true, currentTime: 4.96 })
  assert.ok(still.elapsed > 5 && !still.fallback)
})

test('an undecoded frame waits, and a single long animation frame cannot skip an entire scene', () => {
  const clock = new ShotClock()
  clock.tick(8, { currentTime: 0.01, readyState: 1, videoWidth: 0 })
  assert.equal(clock.started, false)
  clock.tick(0.02, { currentTime: 0.03, readyState: 2, videoWidth: 720 })
  assert.equal(clock.started, true)
  clock.tick(10, null)
  assert.ok(clock.elapsed < 0.3)
})

test('slow downloads get more time while bytes arrive, with a hard cap and no premature resume', () => {
  const clock = new ShotClock()
  const v = { currentTime: 0, videoWidth: 540, readyState: 1 }
  for (let i = 0; i < 50; i++) {
    if (i % 6 === 0) clock.progress()
    clock.tick(0.1, v)
  }
  assert.ok(!clock.fallback && !clock.started)
  v.currentTime = 0.1
  v.readyState = 3
  clock.tick(0.04, v)
  clock.resume()
  clock.tick(0.04, v)
  assert.ok(clock.stalled)
  v.currentTime = 0.2
  clock.tick(0.04, v)
  assert.ok(!clock.stalled)
  for (let i = 0; i < 75; i++) {
    clock.progress()
    clock.tick(0.1, v)
  }
  assert.ok(clock.fallback)
})
