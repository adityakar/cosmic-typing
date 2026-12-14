import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AudioTrack } from '../src/sky/sound.js'
function radio() {
  const audio = new AudioTrack()
  audio.prefs = { voice: true, sound: true }
  audio.enabled = true
  const played = []
  audio.play = (name) => {
    played.push(name)
    return { paused: true }
  }
  return { audio, played }
}
test('consecutive overtakes do not replay a quip, and the pilot gets a longer break', () => {
  const { audio, played } = radio()
  audio.banter('fox', 'pass', 9)
  audio.banter('luna', 'pass', 13)
  audio.banter('fox', 'pass', 22)
  audio.banter('fox', 'block', 23)
  audio.banter('luna', 'pass', 25)
  audio.banter('fox', 'pass', 38)
  audio.banter('fox', 'pass', 53)
  audio.banter('fox', 'pass', 99)
  assert.deepEqual(played, ['radio/fox-pass', 'radio/luna-pass', 'radio/fox-pass'])
})
test('skipped quips do not consume a turn or disturb the spelling and coach channels', () => {
  const { audio, played } = radio()
  audio.wordSource = {}
  audio.banter('luna', 'pass', 15)
  audio.wordSource = null
  audio.banter('luna', 'pass', 16)
  audio.say('thrust')
  audio.say('thrust')
  audio.banter('luna', 'pass', 80)
  assert.deepEqual(played, ['radio/luna-pass', 'radio/thrust', 'radio/thrust'])
})

test('only a clear change in lead earns a passing line, including when ranks flicker', async () => {
  const { Race } = await import('../src/sky/race.js')
  const r = new Race(1, 'rookie', 'fox')
  r.phase = 'race'
  r.distance = 200
  r.time = 10
  const owl = r.rivals.find((p) => p.key === 'luna')
  for (const gap of [4, 1, -0.3, 0.1, -0.8, 0.4, -4, -3, 0, 0.3, 4]) {
    owl.distance = r.distance + gap
    r.moveRivals(0)
  }
  assert.deepEqual(
    r.events.filter((e) => e.name === 'overtake').map((e) => e.value),
    ['fox', 'luna']
  )
})
