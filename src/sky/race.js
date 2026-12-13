export const IGNITION = 0.87
import { SpellingBee } from './spelling.js'
import { pilots } from './flight.js'

export const LAP = 960
export const classes = {
  practice: { name: 'Practice', pace: 10, idle: Infinity },
  rookie: { name: 'Rookie', pace: 11, idle: 4.5 },
  racer: { name: 'Racer', pace: 18, idle: 3.35 },
  ace: { name: 'Ace', pace: 26, idle: 2.7 }
}

export const items = {
  boost: { name: 'Boost', power: 1, description: 'A burst of speed' },
  shield: { name: 'Shield', power: 1, description: 'Block one hit' },
  flares: { name: 'Flares', power: 1, description: 'Divert a rocket' },
  rocket: { name: 'Star Rocket', power: 2, description: 'Chase the next rival' },
  gust: { name: 'Gust', power: 1, description: 'Spin one rival' },
  cyclone: { name: 'Cyclone', power: 2, description: 'Spin both rivals' },
  comet: { name: 'Comet', power: 2, description: 'Long boost + shield' },
  freeze: { name: 'Frost', power: 2, description: 'Slow both rivals' }
}

const zip = ['zip', 'boost'],
  comet = ['comet', 'comet'],
  guard = ['guard', 'shield']
const flare = ['flare', 'flares'],
  rocket = ['rocket', 'rocket'],
  gust = ['puff', 'gust']
const cyclone = ['cyclone', 'cyclone'],
  frost = ['freeze', 'freeze']

// Cycle position-specific offers so a string of unlucky rolls can't deny a defense.
// Index zero is the solo practice pool. Choices share a clock and distinct initials.
const decks = [
  [
    [zip, comet],
    [['jet', 'boost']],
    [
      ['dash', 'boost'],
      ['rainbow', 'comet']
    ]
  ],
  [
    [guard, ['rainbow', 'comet']],
    [flare],
    [zip, ['rainbow', 'comet']],
    [flare, ['comets', 'comet']],
    [guard],
    [gust, cyclone]
  ],
  [[zip, rocket], [guard], [flare, ['comets', 'comet']], [gust, frost], [rocket], [zip, cyclone]],
  [[zip, rocket], [gust], [['dash', 'boost'], frost], [gust, cyclone], [rocket], [guard, rocket]]
]
export function offer(position, index) {
  const deck = decks[position]
  return deck[index % deck.length]
}
const sets = [
  'air fox cat jet hop sky red sun hot map run bee fun sea fly fin owl',
  'kite bird wind peak blue rain hill soar mist wing arch moon plum sand',
  'drift cloud mango eagle storm glide pilot flame spark river swoop',
  'valley canyon flight orange breeze comet forest splash island rainbow feather'
].map((s) => s.split(' '))

const step = 1 / 60
const bound = (x, min, max) => Math.max(min, Math.min(x, max))
const damp = (a, b, rate, step) => a + (b - a) * (1 - Math.exp(-rate * step))

export class Race {
  time = 0
  ready = false
  accumulator = 0
  paused = false
  done = false
  distance = 0
  speed = 0
  lift = 1
  vertical = 0
  cruise = 25
  power = 1
  lastHit = 0
  warning = false
  rescues = 0
  recovering = 0
  waiting = false
  offset = 0
  hits = 0
  misses = 0
  words = 0
  streak = 0
  bestStreak = 0
  dirty = false
  hint = false
  held = null
  shots = []
  attacks = 0
  flares = 0
  immune = 0
  incoming = 0
  shield = 0
  boost = 0
  spin = 0
  lane = 0
  pickups = 0
  bonusIndex = 0
  listening = 0
  events = []

  constructor(id, mode, pilot, recent, { laps = 2, cinematic = true, book } = {}) {
    this.laps = Number.isInteger(laps) && laps >= 1 && laps <= 5 ? laps : 2
    this.length = this.laps * LAP
    this.cinematic = cinematic
    this.phase = 'launch'
    this.countdown = this.countLength = { practice: 7, rookie: 7, racer: 5, ace: 4 }[mode]
    this.realTime = 0
    this.approachTime = 0
    this.rollout = 0
    this.highlights = 0
    this.lastCut = -40
    this.highlight = null
    this.id = id
    if (id === 2) this.bee = new SpellingBee(mode, book)
    this.mode = mode
    this.pilot = pilot
    this.key = pilot
    this.rescueTime = pilot === 'fox' ? 1.85 : 2.4
    this.practice = mode === 'practice'
    const base = classes[mode].pace
    this.pace = bound(recent || base, base * 0.84, base * 1.24)
    this.rivals = this.practice
      ? []
      : Object.keys(pilots)
          .filter((k) => k !== pilot)
          .map((key, i) => ({
            key,
            distance: 0,
            speed: 0,
            lane: i ? 1 : -1,
            spin: 0,
            freeze: 0,
            boost: 0,
            shield: 0,
            flares: 0,
            immune: 0,
            counter: null,
            reaction: i ? 0.52 : 0.16,
            nextMove: 9 + i * 6,
            move: 0,
            finished: false
          }))
    this.options = [{ word: 'launch' }]
    this.duration = this.deadline = 0
  }

  get lap() {
    return Math.min(this.laps, Math.floor(this.distance / LAP) + 1)
  }
  get place() {
    if (this.placement) return this.placement
    return 1 + this.rivals.filter((r) => r.distance > this.distance || r.finished).length
  }
  get remaining() {
    return Math.max(0, this.deadline - this.time)
  }
  get timed() {
    return !!this.options[0].item
  }
  takeoff() {
    this.phase = 'race'
    this.ready = false
    this.lastHit = this.time
    this.emit('takeoff')
    this.next()
  }

  get active() {
    return !this.paused && !this.done
  }
  emit(name, value) {
    this.events.push({ name, value })
  }

  replay() {
    if (this.active && this.bee?.entry) this.emit('speak', this.bee.entry)
  }

  next() {
    this.offset = 0
    this.dirty = false
    this.hint = false
    this.duration = 0
    this.deadline = 0
    this.listening = 0
    const interval = this.id === 2 ? 4 : 3
    if (!this.held && this.words % interval === interval - 1) {
      const i = this.bonusIndex++
      const position = this.practice ? 0 : this.place
      const premium =
        position < 2
          ? [
              [guard, ['comets', 'comet']],
              [flare, ['comets', 'comet']],
              [zip, comet]
            ]
          : [
              [zip, cyclone],
              [gust, frost],
              [flare, rocket]
            ]
      const pair = this.bee?.streak >= 3 ? premium[i % premium.length] : offer(position, i)
      this.options = pair.map(([word, item], j) => ({
        word,
        item,
        lane: pair.length === 1 ? 0 : j ? 1 : -1
      }))
      this.duration =
        1.3 + (((pair.at(-1)[0].length - 0.45) * 12) / this.pace) * (this.lap > 1 ? 0.89 : 1)
      this.deadline = this.time + this.duration
      this.emit('offer', this.options.length)
    } else if (this.bee) {
      const entry = this.bee.next()
      this.options = [{ word: entry.word }]
      this.listening = entry.duration / 1000 + 0.16
      this.emit('speak', entry)
    } else {
      const difficulty = Number(this.lap > 1) + Number(this.mode === 'ace') + this.id
      const bag = sets[Math.min(3, difficulty + Number(this.words % 5 === 3))]
      let word = this.words === 0 && this.id === 0 ? 'sun' : bag[Math.floor(Math.random() * bag.length)]
      if (word === this.options?.[0]?.word) word = bag[(bag.indexOf(word) + 1) % bag.length]
      this.options = [{ word }]
    }
  }

  type(key) {
    if (!this.active) return
    if (this.phase !== 'race') {
      if (this.phase === 'rollout' || this.ready) return
      const word = this.options[0].word
      this.hint = key !== word[this.offset]
      if (this.hint) {
        this.dirty = true
        this.emit('miss')
        return
      }
      this.emit('hit', this.offset)
      this.offset++
      if (this.phase === 'launch' && [1, 4, 6].includes(this.offset)) this.emit('starter', this.offset)
      if (this.offset === word.length) {
        this.ready = true
        if (this.phase === 'launch' && !this.countdown) this.takeoff()
        if (this.phase === 'landing') this.phase = 'rollout'
      }
      return
    }
    const selected = this.options.find((o) => o.word[this.offset] === key)
    if (!selected) {
      if (this.threat?.dodge) this.threat.dodge = 3
      if (this.bee?.entry) this.bee.mistake()
      this.misses++
      this.streak = 0
      this.dirty = true
      this.power = Math.max(0, this.power - 0.14)
      this.hint = true
      this.emit('miss')
      return
    }
    this.hint = false
    this.waiting = false
    if (this.options.length > 1) {
      this.options = [selected]
      this.lane = selected.lane
    }
    this.lastHit = this.time
    if (this.warning) {
      this.vertical = Math.max(0, this.vertical)
      this.emit('saved')
    }
    this.warning = false
    if (this.threat?.dodge && --this.threat.dodge === 0) {
      this.dodgeLap = this.lap
      this.protect(this, 'flares')
    }
    this.hits++
    this.power = Math.min(1.32, this.power + (this.highlight ? 4 : 12) / (2.65 * this.pace))
    this.emit('hit', this.offset)
    if (++this.offset < selected.word.length) return
    this.words++
    if (this.bee?.entry) {
      const clean = this.bee.complete(!this.dirty)
      if (!clean) this.streak = 0
      if (clean && this.bee.streak % 3 === 0) {
        this.boost = Math.max(this.boost, 1.7)
        this.emit('spellingStreak', this.bee.streak)
      }
      this.emit('spelled', selected.word)
      if (!clean) this.dirty = true
    }
    if (!this.dirty) this.streak++
    this.bestStreak = Math.max(this.streak, this.bestStreak)
    this.emit('word', this.streak)
    if (this.streak > 0 && this.streak % 5 === 0) {
      this.boost = Math.max(this.boost, 1.4)
      this.emit('chain')
    }
    if (this.timed && this.remaining > 0) {
      this.held = selected.item
      this.pickups++
      this.emit('earned', this.held)
    }
    this.next()
  }

  get threat() {
    return this.shots.find((shot) => shot.target === this.pilot)
  }

  get racers() {
    return [this, ...this.rivals]
  }

  aheadOf(source) {
    return this.racers
      .filter((r) => r.distance > source.distance && !r.finished && !r.done)
      .sort((a, b) => a.distance - b.distance)
  }

  protect(racer, item) {
    if (item === 'flares') {
      racer.flares = 8
      this.emit('flares', racer.key)
    } else racer.shield = item === 'comet' ? 7 : racer === this ? 14 : 4
  }

  fire(source, target) {
    if (
      !target ||
      target.finished ||
      target.done ||
      target.immune > 0 ||
      target.recovering ||
      target.waiting ||
      target.distance > this.length - 182 ||
      target.distance <= source.distance ||
      this.shots.some((s) => s.target === target.key)
    )
      return false
    if (target === this && (this.incoming || this.attacks >= Math.max(2, this.laps))) return false
    const duration = target === this ? 3.2 : 2.1
    const shot = { source: source.key, target: target.key, duration, left: duration }
    this.shots.push(shot)
    if (target === this) {
      this.attacks++
      // One emergency dodge per lap if the inventory has no defensive power.
      if (
        this.shield <= duration &&
        !this.flares &&
        !['shield', 'flares', 'comet'].includes(this.held) &&
        this.dodgeLap !== this.lap
      )
        shot.dodge = 3
    }
    this.emit('launch', shot)
    return true
  }

  impact(target, kind, source = this.pilot) {
    if (target.finished || target.done || target.immune > 0 || target.recovering || target.waiting)
      return
    const data = { target: target.key, kind }
    if (kind === 'rocket' && target.flares > 0) {
      target.flares = 0
      target.immune = 2
      this.emit('decoy', data)
      return
    }
    if (target.shield) {
      target.shield = 0
      target.immune = 1.5
      this.emit('absorb', data)
      if (target === this) this.emit('block', kind)
      return
    }
    if (kind === 'freeze') target.freeze = 4
    else if (target === this) {
      this.spin = this.pilot === 'luna' ? 0.58 : 1.15
      this.emit('tumble', kind)
    } else target.spin = kind === 'cyclone' ? 2.5 : 1.85
    target.immune = target === this ? 5 : 2.6
    this.emit('impact', data)
    const close = Math.abs(this.distance - target.distance) < 58
    if (
      (source === this.pilot || target === this) &&
      this.cinematic &&
      this.phase === 'race' &&
      !this.warning &&
      !this.recovering &&
      !this.waiting &&
      this.distance > 110 &&
      this.length - this.distance > 176 &&
      close &&
      this.highlights < 2 &&
      this.time - this.lastCut > 24 &&
      (kind === 'rocket' || (kind === 'cyclone' && this.streak >= 3))
    ) {
      this.highlights++
      this.lastCut = this.time
      this.highlight = { key: target.key, elapsed: 0, steps: 0 }
      this.emit('highlight', target.key)
    }
  }

  advanceShots(step) {
    for (const racer of this.racers) {
      racer.immune = Math.max(0, racer.immune - step)
      racer.flares = Math.max(0, racer.flares - step)
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i]
      const target = this.racers.find((r) => r.key === shot.target)
      const age = shot.duration - shot.left
      shot.left -= step
      if (age < IGNITION && age + step >= IGNITION) this.emit('ignite', shot)
      if (target !== this && target.counter && shot.left < 0.65 && !target.shield && !target.flares) {
        this.protect(target, target.counter)
        target.counter = null
      }
      if (shot.left > 0 && !target.finished && !target.flares) continue
      this.shots.splice(i, 1)
      this.impact(target, 'rocket', shot.source)
    }
  }

  use() {
    if (this.phase !== 'race' || !this.active || !this.held || this.recovering) return false
    let item = this.held
    this.held = null
    if (item === 'rocket' && !this.fire(this, this.aheadOf(this)[0])) item = 'boost'
    const attack = ['gust', 'freeze', 'cyclone'].includes(item)
    const targets = attack
      ? this.rivals.filter((r) => !r.finished && !r.immune).sort((a, b) => b.distance - a.distance)
      : []
    if (attack && !targets.length) item = 'boost'
    this.emit('use', item)
    if (item === 'boost' || item === 'comet')
      this.boost = (item === 'comet' ? 5.5 : 3.2) + (this.pilot === 'pip' ? 0.9 : 0)
    if (['shield', 'comet', 'flares'].includes(item)) this.protect(this, item)
    for (const r of item === 'gust' ? targets.slice(0, 1) : targets) this.impact(r, item)
    return true
  }

  advance(dt) {
    if (this.paused || this.done) return
    this.accumulator += dt
    while (this.accumulator + 1e-9 >= step && !this.done) {
      this.accumulator -= step
      if (this.countdown > 0) {
        this.countdown = Math.max(0, this.countdown - step)
        if (this.countdown < 1e-8) {
          this.countdown = 0
          this.emit('go')
          if (this.ready) {
            if (!this.dirty) {
              this.boost = 1.2
              this.emit('perfect')
            }
            this.takeoff()
          }
        }
      } else if (this.phase === 'launch') {
        this.time += step
        this.moveRivals(step)
      } else if (this.phase === 'approach') {
        this.time += step
        this.moveRivals(step)
        this.lift = damp(this.lift, 1, 2, step)
        this.speed = damp(this.speed, this.ready ? 29 : 20, 1.7, step)
        this.advanceDistance(step)
      } else if (this.phase === 'landing') {
        this.approachTime += step
        this.speed = 16
        if (this.approachTime >= 1.25) this.phase = 'rollout'
      } else if (this.phase === 'rollout') {
        const before = this.rollout
        this.rollout = Math.min(1, this.rollout + step / 2.4)
        if (before < 0.125 && this.rollout >= 0.125) this.emit('touchdown')
        this.speed = 18 * (1 - this.rollout)
        if (this.rollout >= 1) {
          this.done = true
          this.emit('finish')
        }
      } else if (this.phase === 'race') {
        this.realTime += step
        // Keep all pilots on a 60 Hz clock. Scale the integrated time, never skip poses.
        const dt = this.highlight ? step / 3 : step
        if (this.highlight) {
          this.highlight.elapsed += step
          this.highlight.steps++
          if (this.highlight.steps >= 108) this.highlight = null
        }
        this.tick(dt)
      }
    }
  }

  tick(step) {
    this.time += step
    if (this.timed && this.deadline && !this.remaining) {
      this.deadline = 0
      this.emit('expired')
    }
    for (const key of ['boost', 'spin', 'shield']) this[key] = Math.max(0, this[key] - step)
    this.cruise = damp(this.cruise, this.speed, 0.42, step)
    this.advanceShots(step)
    this.moveRivals(step)
    const hearing = this.listening > 0
    this.listening = Math.max(0, this.listening - step)
    if (this.highlight || hearing) this.lastHit += step
    const idle = this.time - this.lastHit
    if (this.recovering > 0) {
      this.recovering = Math.max(0, this.recovering - step)
      this.lift = 1 - this.recovering / this.rescueTime
      if (!this.recovering) this.waiting = idle > this.rescueTime
      return
    }
    if (this.waiting) return

    const grace = classes[this.mode].idle
    if (!hearing) this.power *= Math.exp(-step / 2.65)
    const thrust = Math.min(this.power, 1.1)
    const target =
      idle > grace || (this.practice && idle > 3)
        ? 0
        : 8 + 20 * thrust + Number(this.boost > 0) * 12 + Math.min(this.streak, 5) * 0.42
    this.speed = damp(this.speed, target * (this.spin ? 0.26 : 1), this.spin ? 3 : 1.45, step)
    this.lane = damp(this.lane, 0, 0.62, step)
    if (!this.practice && idle > grace - 1.4 && !this.warning) {
      this.warning = true
      this.emit('warning')
    }
    const wanted =
      this.highlight || hearing
        ? Math.max(this.lift, 1)
        : this.practice
          ? 1
          : idle > grace
            ? -0.6
            : 0.37 + 0.68 * thrust
    if (hearing) this.vertical = Math.max(0, this.vertical)
    this.vertical += step * ((wanted - this.lift) * 4 - 3.4 * this.vertical)
    this.lift = Math.min(1.15, this.lift + this.vertical * step)
    if (this.lift < 0.025) {
      this.lift = 0
      this.vertical = 0
      this.rescues++
      this.recovering = this.rescueTime
      this.speed = 0
      this.power = 0.45
      this.streak = 0
      this.distance = Math.floor(this.distance / (LAP / 12)) * (LAP / 12)
      this.emit('rescue')
      return
    }
    this.advanceDistance(step)
  }

  advanceDistance(step) {
    const previous = this.lap
    this.distance = Math.min(this.length, this.distance + this.speed * step)
    if (this.lap !== previous) this.emit('lap')
    // Give hesitant spellers time to complete a word before changing to the
    // landing prompt. Never take the plane past the threshold without a prompt.
    const remaining = this.length - this.distance
    if (this.phase === 'race' && remaining <= 138 && (!this.offset || remaining <= 100)) {
      this.phase = 'approach'
      this.spin = 0
      this.lane = 0
      this.vertical = 0
      this.highlight = null
      this.shots.length = 0
      this.options = [{ word: 'land' }]
      this.offset = 0
      this.incoming = this.deadline = this.duration = this.shield = this.boost = this.flares = 0
      this.held = null
      this.listening = 0
      if (this.bee?.entry) {
        if (this.bee.errors || this.bee.assisted) this.bee.review()
        this.bee.entry = null
      }
      this.hint = this.warning = false
      this.emit('approach')
    }
    if (remaining === 0) {
      this.placement = this.place
      this.phase = this.ready ? 'rollout' : 'landing'
      this.emit('line')
    }
  }

  moveRivals(step) {
    if (this.incoming > 0) {
      this.incoming = Math.max(0, this.incoming - step)
      if (!this.incoming) {
        this.impact(this, 'gust')
      }
    }
    this.rivals.forEach((r, i) => {
      if (r.finished || (r.distance === 0 && this.time < r.reaction)) return
      for (const key of ['spin', 'boost', 'shield', 'freeze']) r[key] = Math.max(0, r[key] - step)
      if (this.phase === 'race' && this.time >= r.nextMove) {
        const ahead = this.aheadOf(r)
        const move = (r.move++ + i) % 3
        r.nextMove = this.time + (this.mode === 'ace' ? 9 : 14)
        if (!ahead.length) {
          if (move === 0) r.boost = 2.35
          else if (move === 1) r.counter = 'flares'
          else this.protect(r, 'shield')
        } else if (move === 1 || (move === 2 && ahead.length === 2)) {
          if (!this.fire(r, ahead[0])) r.boost = 2.35
        } else if (
          move === 2 &&
          ahead[0] === this &&
          this.distance - r.distance < 110 &&
          !this.incoming &&
          !this.threat &&
          !this.immune &&
          !this.waiting &&
          !this.recovering &&
          this.distance < this.length - 182
        ) {
          this.incoming = 2.4
          this.emit('attack', r.key)
        } else r.boost = 2.35
      }
      const turn = Math.sin((r.distance / LAP) * 8 * Math.PI + i * 2)
      // Hold a pack on lap one. Release the pace assist before the last bends.
      const goal =
        { rookie: 26, racer: 29, ace: 31 }[this.mode] + (this.bee ? -3 : this.id * 0.45) + i * 0.85
      const assist = bound((this.laps - 0.28 - r.distance / LAP) * 1.65, 0, 1)
      const gap = this.distance - r.distance
      const following = bound(this.cruise + 0.42 * (gap + (i ? 11 : 4)), goal - 8, goal + 9)
      const pace = following * assist + (goal + bound(gap * 0.018, -1, 1)) * (1 - assist)
      const target = (pace + turn * 2.3 + (r.boost ? 8 : 0)) * (r.spin ? 0.18 : r.freeze ? 0.48 : 1)
      r.speed = damp(r.speed, target, 1.7, step)
      r.distance += r.speed * step
      r.lane = (i ? 1 : -1) * (0.77 + turn * 0.24)
      if (r.distance >= this.length) {
        r.distance = this.length
        r.finished = true
      }
    })
  }

  stats() {
    return {
      wpm: Math.round((this.hits * 12) / Math.max(1, this.realTime)),
      accuracy: Math.round((100 * this.hits) / (this.hits + this.misses || 1)),
      stars: this.practice ? 1 : 4 - this.place,
      score: Math.max(
        0,
        this.words * 100 +
          this.pickups * 200 +
          this.bestStreak * 30 +
          (this.practice ? 0 : (3 - this.place) * 500) -
          this.rescues * 100
      )
    }
  }
}
