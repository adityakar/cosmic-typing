import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../src/sky/race.js'
import {
  chapter,
  qualify,
  canEnter,
  restoreClub,
  recordFlight,
  trailOptions,
  nextClass,
  activeRun,
  wins
} from '../src/sky/cup.js'
import { FlightTape } from '../src/sky/tape.js'

test('all three golds are required, only unfinished golds need replay, and old trophies survive a new run', () => {
  const cup = [2, 1, 3]
  assert.equal(wins(cup), 1)
  assert.equal(chapter(cup), 0)
  assert.equal(canEnter(cup, 3), false)
  qualify(cup, 3, 1)
  assert.equal(cup.length, 3)
  qualify(cup, 0, 1)
  assert.equal(chapter(cup), 2)
  qualify(cup, 2, 1)
  assert.equal(canEnter(cup, 3), true)
  const old = [3, 1, 1, 1]
  const club = restoreClub({}, old)
  assert.equal(club.cups, 1)
  assert.deepEqual(activeRun(old), [3, 1, 1])
  assert.equal(restoreClub(club, []).cups, 1)
  assert.equal(canEnter([1], 2), false)
})
test('optional suggestions reward a cup or three consecutive same-class Quick Race wins', () => {
  const data = restoreClub({}, [])
  const win = (place = 1, mode = 'rookie', story = false) =>
    recordFlight(data, { id: 3, mode, place, story })
  assert.equal(win().suggest, null)
  assert.equal(win(2).suggest, null)
  assert.equal(win().suggest, null)
  assert.equal(win().suggest, null)
  const third = win()
  assert.equal(third.suggest, 'racer')
  assert.equal(data.races, 5)
  assert.equal(win(1, 'practice').suggest, null)
  assert.equal(data.races, 5)
  assert.equal(win(1, 'ace', true).suggest, 'champion')
  assert.equal(data.cups, 1)
  assert.equal(nextClass('champion', true), null)
  assert.equal(nextClass('ace', false), null)
  assert.ok(trailOptions.some((t) => t.at > 0 && data.races >= t.at))
})
test('space acts on a held item except at the exact gap, Enter always activates', () => {
  const r = new Race(3, 'rookie', 'fox')
  for (const c of 'launch') r.type(c)
  r.advance(7.2)
  for (const c of 'go') r.type(c)
  r.advance(r.glide + 0.04)
  r.award('shield')
  assert.equal(r.actionFor(' '), 'use')
  for (const c of 'full') r.type(c)
  assert.equal(r.actionFor(' '), 'type')
  assert.equal(r.actionFor('Enter'), 'use')
  r.type(' ')
  assert.equal(r.offset, 5)
  assert.equal(r.held, 'shield')
  assert.equal(r.actionFor(' '), 'use')
  r.type('s')
  assert.equal(r.actionFor(' '), 'use')
})
test('main typing prompts draw a whole shuffled deck before repeating, including across restarts', () => {
  const decks = {}
  const found = []
  for (let i = 0; i < 2; i++) {
    const r = new Race(0, 'rookie', 'fox', null, { decks })
    for (let j = 0; j < 8; j++) {
      r.words = 1
      r.next()
      found.push(r.options[0].word)
    }
  }
  assert.equal(new Set(found).size, 16)
})
test('a late cinematic keeps its full lead-in and takes the finale slot, without landing', () => {
  const tape = new FlightTape()
  for (let i = 0; i < 800; i++) {
    if (i % 100 === 0) tape.mark('ordinary' + i)
    if (i === 670) tape.mark('Epic spinout', 2, 5)
    tape.record(0.05, () => ({ i }))
  }
  tape.finish()
  assert.ok(tape.clips.length <= 4)
  assert.equal(tape.clips.at(-1).title, 'Epic spinout')
  assert.ok(!tape.clips.some((c) => c.title === 'Touchdown'))
  assert.ok(tape.clips.at(-1).frames[0].i < 660)
})
test('replay music ducks under speech and returns to the selected gain without restarting', async () => {
  const { AudioTrack } = await import('../src/sky/sound.js')
  const a = new AudioTrack()
  a.prefs = { sound: true, music: 0.8, voice: true }
  a.enabled = true
  a.replayTrack = 'soar'
  a.clips.soar = { volume: 0.3, currentTime: 8, paused: false }
  const speaker = new EventTarget()
  a.play = () => speaker
  a.say('finish')
  speaker.dispatchEvent(new Event('playing'))
  assert.ok(a.clips.soar.volume < 0.18)
  speaker.dispatchEvent(new Event('ended'))
  assert.ok(Math.abs(a.clips.soar.volume - a.volume('soar') * 0.9) < 0.01)
  assert.equal(a.clips.soar.currentTime, 8)
})
test('waterfall rush fires as the plane meets the front of the curtain on both courses', () => {
  for (const id of [0, 3]) {
    const r = new Race(id, 'rookie', 'fox')
    r.phase = 'race'
    r.speed = 22
    r.distance = 390
    r.advanceDistance(0.12)
    assert.equal(r.events.filter((e) => e.name === 'mist').length, 1)
    r.advanceDistance(0.15)
    assert.equal(r.events.filter((e) => e.name === 'mist').length, 1)
  }
})
test('touch feedback respects opt-out and tolerates a browser blocking vibration', async () => {
  const { pulseTouch } = await import('../src/sky/tactile.js')
  const values = []
  const phone = { vibrate: (n) => values.push(n) }
  pulseTouch(phone, true, true)
  pulseTouch(phone, true, false)
  pulseTouch(phone, false, true)
  pulseTouch({}, true, true)
  pulseTouch(
    {
      vibrate() {
        throw Error()
      }
    },
    true,
    false
  )
  assert.ok(values[0] < values[1] && values.length === 2)
})
test('a mistyped phrase never consumes an item at the attempted gap', () => {
  const r = new Race(3, 'rookie', 'fox')
  for (const c of 'launch') r.type(c)
  r.advance(7)
  for (const c of 'go') r.type(c)
  r.advance(r.glide + 0.1)
  r.award('shield')
  for (const c of 'fukl') r.type(c)
  assert.equal(r.actionFor(' '), 'type')
})
test('a late spinout gets its tail without recording the landing', () => {
  const t = new FlightTape()
  for (let i = 0; i < 22; i++) t.record(0.05, () => ({ i }))
  t.mark('Epic spinout', 0, 5)
  for (let i = 22; i < 85 && t.pending; i++) t.record(0.05, () => ({ i }))
  t.finish()
  assert.ok(t.clips[0].frames.at(-1).i > 51)
  assert.equal(t.pending, false)
})
test('autopromotion remains optional and the harder class path respects unlocks and class changes', () => {
  const c = restoreClub({}, [])
  for (const mode of ['rookie', 'rookie', 'racer', 'racer']) {
    assert.equal(recordFlight(c, { mode, place: 1, story: false, id: 0 }).suggest, null)
  }
  assert.equal(recordFlight(c, { mode: 'racer', place: 1, story: false, id: 0 }).suggest, 'ace')
  assert.equal(restoreClub({ races: 2, trail: 3, landings: -1 }, []).trail, 0)
})
test('leaving during replay commentary restores the gain of a restarted course', async () => {
  const { AudioTrack } = await import('../src/sky/sound.js')
  const a = new AudioTrack()
  const events = []
  a.ctx = { currentTime: 1 }
  a.gains.soar = {
    gain: {
      cancelScheduledValues() {},
      setValueAtTime(v) {
        events.push(v)
      },
      setTargetAtTime(v) {
        events.push(v)
      }
    }
  }
  a.prefs = { music: 0.75, sound: true, voice: true }
  a.enabled = true
  a.clips.soar = { pause() {} }
  a.play = () => new EventTarget()
  a.replayTrack = 'soar'
  a.say('finish')
  a.speaker.dispatchEvent(new Event('playing'))
  a.enabled = false
  a.stop()
  a.music('soar')
  assert.equal(events.at(-1), a.volume('soar'))
})

test('a voice already speaking when the results music starts keeps priority', async () => {
  const { AudioTrack } = await import('../src/sky/sound.js')
  const a = new AudioTrack()
  a.prefs = { music: 0.8, sound: true, voice: true }
  a.enabled = true
  const voice = new EventTarget()
  voice.paused = false
  a.speaker = voice
  a.play = () => (a.clips.soar = { paused: false, volume: 0.9 })
  a.reprise('soar')
  assert.equal(a.clips.soar.volume, a.volume('soar') * 0.38)
  voice.dispatchEvent(new Event('ended'))
  assert.equal(a.clips.soar.volume, a.volume('soar') * 0.9)
})

test('both Blaze scenes have separately paced voice assets for each framing', async () => {
  const { readFileSync } = await import('node:fs')
  for (const name of ['respect', 'challenge']) {
    const audio = (prefix) => readFileSync('public/static/sky/radio/' + prefix + name + '.mp3')
    assert.notDeepEqual(audio(''), audio('portrait/'))
  }
})

test('water beads spring outwards then slide away without covering the centre', async () => {
  const { dropAt, dropField } = await import('../src/sky/spray.js')
  for (const d of dropField) {
    assert.equal(dropAt(d, -1), null)
    assert.equal(dropAt(d, 5), null)
    assert.ok(d.size <= 0.05)
    const p = dropAt(d, 0.3)
    if (p) {
      assert.ok(Math.hypot(p.x, p.y) > 0.13)
      assert.ok(p.size > 0 && p.opacity <= 1)
    }
  }
  // The heaviest beads shouldn't all fall down one side of the lens.
  for (const side of [-1, 1]) {
    assert.ok(dropField.filter((d) => d.x * side > 0 && d.size > 0.027).length >= 5)
  }
  const lingering = dropField
    .map((d) => dropAt(d, 2.25))
    .filter((p) => p && Math.abs(p.y) < 0.5 && p.opacity > 0.24)
  assert.ok(lingering.length >= 12 && lingering.length < dropField.length * 0.75)
  assert.ok(lingering.some((p) => p.size < 0.015))
  assert.ok(dropField.length <= 96)
})

test('one contact per mystery box, before choosing or earning an item on either track', () => {
  for (const id of [1, 2]) {
    const r = new Race(id, 'rookie', 'fox')
    for (const c of 'launch') r.type(c)
    r.advance(r.countLength)
    for (let n = 0; n < (id === 1 ? 2 : 3); n++) {
      for (const c of r.options[0].word) r.type(c)
      if (r.due) assert.equal(r.pickupAhead, true)
      r.advance(r.glide + 0.01)
    }
    const events = () => r.events.map((e) => e.name)
    assert.equal(events().filter((e) => e === 'pickup').length, 1)
    assert.ok(events().indexOf('pickup') < events().indexOf(id === 1 ? 'offer' : 'choice'))
    r.choose(0)
    if (id === 1) for (const c of r.options[0].word) r.type(c)
    assert.equal(events().filter((e) => e === 'pickup').length, 1)
    assert.equal(events().filter((e) => e === 'earned').length, 1)
  }
})
test('a visible box cannot disappear silently on the final approach', () => {
  for (const id of [1, 2]) {
    for (const mode of ['rookie', 'racer', 'ace', 'champion']) {
      const outcomes = new Set()
      for (let distance = 165; distance <= 280; distance++) {
        const r = new Race(id, mode, 'fox', null, { laps: 1 })
        r.phase = 'race'
        r.countdown = 0
        r.words = id === 1 ? 1 : 2
        r.distance = r.length - distance
        r.options = [{ word: 'sky' }]
        r.speed = 28
        r.boost = 3
        for (const c of 'sky') r.type(c)
        const offered = r.pickupAhead
        outcomes.add(offered)
        r.advance(r.glide + 0.1)
        assert.equal(r.events.filter((e) => e.name === 'pickup').length, Number(offered))
      }
      assert.equal(outcomes.size, 2)
    }
  }
})
