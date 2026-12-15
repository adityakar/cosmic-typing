import { midnightPrompt, moves } from './cup.js'
export const IGNITION = 0.87
import { SpellingBee } from './spelling.js'
import { pilots } from './flight.js'

export const LAP = 960
export const ROLL_SECONDS = 2.4
const rollLength = 24

export const classes = {
  practice: { name: 'Practice', pace: 10, idle: Infinity, speed: 0.65, glide: 2, pick: 8 },
  rookie: { name: 'Rookie', pace: 11, idle: 7, speed: 0.65, glide: 2, pick: 8 },
  racer: { name: 'Racer', pace: 18, idle: 5, speed: 0.85, glide: 1, pick: 6 },
  champion: { name: 'Champion', pace: 34, idle: 2.6, speed: 1.12, glide: 0.35, pick: 3.6 },
  ace: { name: 'Ace', pace: 26, idle: 3, speed: 1, glide: 0.4, pick: 4 }
}

export const items = {
  boost: { name: 'Boost', role: 'Speed', description: 'Speed past rivals', power: 1 },
  shield: { name: 'Shield', role: 'Defence', description: 'Block one hit', power: 1 },
  rocket: { name: 'Star Rocket', role: 'Attack', description: 'Spin the pilot ahead', power: 2 },
  cyclone: { name: 'Cyclone', role: 'Attack', description: 'Spin all rivals', power: 2 }
}
const boost = ['zip', 'boost'],
  guard = ['guard', 'shield'],
  rocket = ['rocket', 'rocket'],
  cyclone = ['cyclone', 'cyclone']
// Sunset's long route also makes the boost or shield last longer.
const decks = [
  [
    [boost, ['protect', 'shield']],
    [guard, ['turbojet', 'boost']]
  ],
  [
    [guard, cyclone],
    [boost, ['protect', 'shield']],
    [guard, ['turbojet', 'boost']],
    [boost, cyclone]
  ],
  [
    [boost, rocket],
    [guard, rocket],
    [boost, cyclone],
    [guard, rocket]
  ],
  [
    [boost, rocket],
    [guard, rocket],
    [boost, rocket],
    [boost, cyclone]
  ]
]
export function offer(position, index) {
  const deck = decks[Math.min(3, position)]
  return deck[index % deck.length]
}
const sets = [
  'air fox cat jet hop sky red sun hot map run bee fun sea fly fin owl bat gem key hat fan win zip bay top dog pop joy fog hut toy wet dot web pin ink',
  'kite bird wind peak blue rain hill soar mist wing arch moon plum sand dive wave zoom boat gold dusk snow flag soft ring jump swim tree warm leaf turn star calm grow rock',
  'drift cloud mango eagle storm glide pilot flame spark river swoop comet coral beach trail light climb speed tiger zebra grain night wings smile chase crisp shine north cabin magic maple',
  'valley canyon flight orange breeze sunset forest splash island rainbow feather silver lantern thunder planet horizon blanket meadow whistle dolphin rocket marble yellow engine castle bright dragon glacier summit desert'
].map((s) => s.split(' '))

// Persist only indices from the known vocabulary. Scripted lessons and
// item choices never consume these decks.
export function readDecks(raw) {
  const decks = {}
  sets.forEach((bag, i) => {
    const ids = raw?.[i]
    if (
      Array.isArray(ids) &&
      ids.length <= bag.length &&
      new Set(ids).size === ids.length &&
      ids.every((n) => Number.isInteger(n) && n >= 0 && n < bag.length)
    )
      decks[i] = ids
  })
  return decks
}
function drawWord(decks, index, previous) {
  const bag = sets[index]
  const fresh = !decks[index]
  if (!decks[index]?.length) {
    const order = bag.map((_, i) => i)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    if (fresh && index === 0) order.push(...order.splice(order.indexOf(bag.indexOf('sun')), 1))
    if (bag[order.at(-1)] === previous) order.unshift(order.pop())
    decks[index] = order
  }
  return bag[decks[index].pop()]
}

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
  tricks = 0
  streak = 0
  bestStreak = 0
  dirty = false
  hint = false
  held = null
  shots = []
  attacks = 0
  glide = 0
  glideLength = 0
  choice = null
  pickTime = 0
  due = false
  dodge = false
  immune = 0
  shield = 0
  boost = 0
  spin = 0
  lane = 0
  pickups = 0
  bonusIndex = 0
  listening = 0
  events = []

  constructor(
    id,
    mode,
    pilot,
    recent,
    { laps = 2, cinematic = true, book, decks = {}, school = false } = {}
  ) {
    this.decks = decks
    this.school = school
    if (school) {
      laps = 1
      mode = 'practice'
      pilot = 'fox'
      id = 0
    }
    this.laps = Number.isInteger(laps) && laps >= 1 && laps <= 5 ? laps : 2
    this.length = this.laps * LAP
    this.cinematic = cinematic
    this.phase = 'launch'
    this.countdown = this.countLength = { practice: 7, rookie: 7, racer: 5, ace: 4, champion: 3.5 }[mode]
    this.realTime = 0
    this.approachTime = 0
    this.rollout = 0
    this.rollSpeed = 16
    this.lineRemainder = 0
    this.highlights = 0
    this.lastCut = -40
    this.highlight = null
    this.id = id
    if (id >= 2) this.bee = new SpellingBee(mode, book)
    this.mode = mode
    this.pilot = pilot
    this.key = pilot
    this.rescueTime = pilot === 'fox' ? 1.85 : 2.4
    this.practice = mode === 'practice' && !school
    this.cruise *= classes[mode].speed
    const base = classes[mode].pace
    this.pace = bound(recent || base, base * 0.84, base * 1.24)
    this.rivals = this.practice
      ? []
      : Object.keys(pilots)
          .filter((k) => k !== pilot)
          .slice(0, id === 3 ? 3 : 2)
          .map((key, i) => ({
            key,
            distance: 0,
            speed: 0,
            lane: i === 2 ? -0.86 : i ? 1 : id === 3 ? -1.68 : -1,
            spin: 0,
            boost: 0,
            shield: 0,
            immune: 0,
            counter: null,
            reaction: i === 2 ? 0.05 : i ? 0.52 : 0.16,
            nextMove: (mode === 'rookie' ? 18 : 9) + i * 7,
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
    return !!this.options[0]?.item
  }
  takeoff() {
    this.phase = 'race'
    this.ready = false
    this.lastHit = this.time
    this.emit('takeoff')
    if (this.school) this.emit('coach', 'thrust')
    this.next()
  }

  // Hermite curve with the actual incoming velocity and zero exit velocity.
  // The gameplay clock and the length of the landing strip stay unchanged.
  rollDistanceAt(t) {
    return this.rollSpeed * ROLL_SECONDS * t * (1 - t) ** 2 + rollLength * t * t * (3 - 2 * t)
  }

  // Present the fraction of a physics step already elapsed. Without it a
  // 120 Hz camera shows every other pose twice during the fastest pan.
  get rollProgress() {
    return Math.min(1, this.rollout + (this.accumulator + this.lineRemainder) / ROLL_SECONDS)
  }
  get runwayDistance() {
    if (this.phase === 'approach') return this.distance + this.accumulator * this.speed
    const line = this.length + 16 * this.approachTime
    return this.phase === 'landing'
      ? line + 16 * (this.lineRemainder + this.accumulator)
      : line + this.rollDistanceAt(this.rollProgress)
  }

  get active() {
    return !this.paused && !this.done
  }
  emit(name, value) {
    this.events.push({ name, value })
  }

  replay() {
    if (!this.active || !this.bee?.entry) return
    this.bee.repeated = true
    this.emit('speak', this.bee.entry)
  }

  get lessonPending() {
    return this.school && (this.pickups < 3 || !!this.held)
  }

  get resting() {
    return !!(this.glide || this.choice || (this.school && this.held))
  }
  cueDelay = 0
  get chasing() {
    return this.school && this.words === 6 && this.pickups === 2
  }
  get pickupAhead() {
    if (this.chasing) return this.glide > 0 && this.glide < 2.6
    return !!this.glide && this.due && !this.held
  }
  award(item, strong = false) {
    this.held = item
    this.strong = strong
    this.pickups++
    this.emit('earned', item)
  }
  choose(index) {
    if (!this.active || this.phase !== 'race') return false
    if (this.choice?.[index]) {
      const item = this.choice[index]
      this.choice = null
      this.pickTime = 0
      this.award(item)
      this.rest(0.88)
      return true
    }
    if (!this.timed || this.options.length !== 2 || !this.options[index]) return false
    const selected = this.options[index]
    this.lane = selected.lane
    this.options = [selected]
    return true
  }
  rest(seconds) {
    this.listening = 0
    this.options = []
    this.duration = this.deadline = this.offset = 0
    this.glide = this.glideLength = seconds
    this.lastHit = this.time
    this.hint = this.warning = false
    this.vertical = Math.max(0, this.vertical)
  }
  next() {
    this.offset = 0
    this.dirty = this.hint = false
    this.duration = this.deadline = this.listening = 0
    this.lastHit = this.time
    if (this.school && this.held) return
    if (this.chasing) {
      this.emit('pickup')
      this.cueDelay = 4
      this.award('rocket')
      return
    }
    if (this.due && !this.held && (this.school || this.length - this.distance > 165)) {
      this.due = false
      this.emit('pickup')
      const pair = offer(this.practice || this.school ? 0 : this.place, this.bonusIndex++)
      if (this.id === 1) {
        this.options = pair.map(([word, item], j) => ({ word, item, lane: j ? 1 : -1, strong: j === 1 }))
        this.duration = 2.1 + (pair[1][0].length * 12) / this.pace
        this.deadline = this.time + this.duration
        this.emit('offer', 2)
      } else {
        this.choice = pair.map((choice) => choice[1])
        this.pickTime = classes[this.mode].pick
        this.emit('choice')
      }
      return
    }
    this.due = false
    const phrase = this.id === 3 ? midnightPrompt(this) : null
    if (phrase) {
      this.options = [{ word: phrase }]
      if (this.words === 1) this.emit('coach', 'spacebar')
    } else if (this.bee) {
      const entry = this.bee.next()
      this.options = [{ word: entry.word }]
      this.listening = entry.duration / 1000 + 0.16
      this.emit('speak', entry)
    } else {
      const difficulty =
        Number(this.lap > 1) + Number(this.mode === 'ace' || this.mode === 'champion') + this.id
      let word
      if (!this.school)
        word = drawWord(
          this.decks,
          Math.min(3, difficulty + Number(this.words % 5 === 3)),
          this.lastWord
        )
      if (this.school)
        word = ['sun', 'sky', 'fly', 'sea', 'wing', 'cloud', 'air', 'bird', 'loop', 'jet', 'hill'][
          this.words % 11
        ]
      this.options = [{ word }]
    }
  }

  actionFor(key) {
    if (key === 'Enter') return 'use'
    if (key !== ' ') return null
    const word = this.options[0]?.word
    const gap = word?.indexOf(' ') ?? -1
    // A missed letter just before a gap should give typing feedback.
    return gap >= 0 && (this.offset === gap || (this.dirty && this.offset > 0 && this.offset < gap))
      ? 'type'
      : 'use'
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
    if (this.resting) return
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
    this.bee?.progress()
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
      this.dodge = true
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
    if (this.id === 3 && Object.hasOwn(moves, selected.word)) {
      this.tricks++
      const move = selected.word
      if (move === 'hold tight') this.shield = Math.max(10, this.shield)
      else if (move === 'barrel roll') {
        this.immune = Math.max(this.immune, 3)
        this.spin = 0
      } else {
        this.boost = Math.max(this.boost, move === 'full speed' ? 2.6 : 4.4)
        if (move === 'final push') this.finalPush = true
      }
      this.emit('move', move)
    }
    const typedFork = this.timed
    if (typedFork && this.remaining > 0) this.award(selected.item, selected.strong)
    this.lastWord = selected.word
    this.due =
      !this.held &&
      (this.school ? this.words === 3 : this.id === 1 ? this.words % 3 === 2 : this.words % 3 === 0)
    const coast = Math.abs((this.distance % LAP) - 370) < 60
    const scenic = coast || this.highlight
    let hold = classes[this.mode].glide * (this.bee ? 1.25 : 1) + (scenic ? 0.65 : 0)
    if (this.school) {
      if (this.words === 1) {
        this.emit('coach', 'glide')
        hold = 3
      }
      if (this.chasing) {
        hold = 7.5
        const crossing = this.distance + 58
        this.fallsAt = Math.abs(crossing - 510) < 21 ? (crossing < 510 ? 489 : 531) : crossing
      }
      if (this.words === 5 && this.pickups === 1)
        this.award(this.firstPower === 'shield' ? 'boost' : 'shield')
    }
    // Decide once, before displaying the box. Keep room for the entire
    // glide at full boost so a visible pickup always reaches the plane.
    if (this.due && !this.school) {
      const throughGlide = hold * 0.76 * Math.max(this.speed, 45 * classes[this.mode].speed)
      this.due = this.length - this.distance > 165 + throughGlide
    }
    this.rest(hold)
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

  protect(racer) {
    racer.shield = racer === this ? 14 : 4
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
    if (target === this && this.attacks >= Math.max(2, this.laps)) return false
    const duration = target === this ? (this.mode === 'rookie' ? 4.5 : 3.2) : 2.1
    const shot = { source: source.key, target: target.key, duration, left: duration }
    this.shots.push(shot)
    if (target === this) {
      this.attacks++
      // One emergency dodge per lap if the inventory has no defensive power.
      if (this.shield <= duration && this.held !== 'shield' && this.dodgeLap !== this.lap) shot.dodge = 3
    }
    this.emit('launch', shot)
    return true
  }

  impact(target, kind, source = this.pilot) {
    if (target.finished || target.done || target.immune > 0 || target.recovering || target.waiting)
      return
    const data = { target: target.key, kind }
    if (kind === 'rocket' && target.dodge) {
      target.dodge = false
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
    if (target === this) {
      this.spin = this.pilot === 'luna' ? 0.58 : 1.15
      this.emit('tumble', kind)
    } else target.spin = kind === 'cyclone' ? 2.5 : 1.85
    target.immune = target === this ? 5 : 2.6
    this.emit('impact', data)
    const close = Math.abs(this.distance - target.distance) < 58
    const lesson = this.school && source === this.pilot && target !== this && kind === 'rocket'
    if (
      (source === this.pilot || target === this) &&
      (!this.school || lesson) &&
      this.cinematic &&
      this.phase === 'race' &&
      !this.warning &&
      !this.recovering &&
      !this.waiting &&
      (lesson || this.distance > 110) &&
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
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i]
      const target = this.racers.find((r) => r.key === shot.target)
      if (shot.dodge && (this.resting || this.listening > 0)) continue
      const age = shot.duration - shot.left
      shot.left -= step
      if (age < IGNITION && age + step >= IGNITION) this.emit('ignite', shot)
      if (target !== this && target.counter && shot.left < 0.65 && !target.shield) {
        this.protect(target, target.counter)
        target.counter = null
      }
      if (shot.left > 0 && !target.finished && !target.dodge) continue
      this.shots.splice(i, 1)
      this.impact(target, 'rocket', shot.source)
    }
  }

  use() {
    if (this.phase !== 'race' || !this.active || !this.held || this.recovering) return false
    let item = this.held
    this.held = null
    if (item === 'rocket') {
      const rival = this.school ? this.rivals.find((r) => r.key === 'luna') : this.aheadOf(this)[0]
      if (!this.fire(this, rival)) item = 'boost'
    }
    const attack = item === 'cyclone'
    const targets = attack
      ? this.rivals.filter((r) => !r.finished && !r.immune).sort((a, b) => b.distance - a.distance)
      : []
    if (attack && !targets.length) item = 'boost'
    this.emit('use', item)
    if (item === 'boost') this.boost = (this.strong ? 5.4 : 3.2) + (this.pilot === 'pip' ? 0.9 : 0)
    if (item === 'shield') this.shield = this.strong ? 21 : 14
    for (const r of targets) this.impact(r, item)
    this.strong = false
    if (this.school) {
      this.firstPower ??= item
      // Leave the sky clear through the launch, spin and return to chase view.
      if (item === 'rocket') {
        this.cueDelay = 0
        this.rest(5.5)
        return true
      }
      this.rest(item === 'shield' ? 5.4 : 3.65)
      if (item === 'shield') {
        const coach = this.rivals[0]
        coach.distance = this.distance - 8
        this.fire(coach, this)
      } else this.emit('coach', 'boosted')
    }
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
              this.boost = this.pilot === 'blaze' ? 2.2 : 1.2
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
        this.rollout += step / ROLL_SECONDS
        if (this.rollout > 1 - 1e-9) this.rollout = 1
        if (before < 0.125 && this.rollout >= 0.125) this.emit('touchdown')
        const t = this.rollout
        this.speed = (1 - t) * (this.rollSpeed * (1 - 3 * t) + (6 * rollLength * t) / ROLL_SECONDS)
        if (this.rollout >= 1) {
          this.done = true
          this.emit('finish')
        }
      } else if (this.phase === 'race') {
        if (!this.resting && !this.recovering && !(this.listening > 0 && !this.offset))
          this.realTime += step
        if (this.chasing && this.glide > 5 && this.glide - step <= 5) this.emit('coach', 'swoop')
        if (this.cueDelay) {
          this.cueDelay = Math.max(0, this.cueDelay - step)
          if (!this.cueDelay && this.held) this.emit('remind', this.held)
        }
        if (this.choice && !this.school) {
          this.pickTime -= step
          if (this.pickTime <= 0) this.choose(0)
        } else if (this.glide > 0) {
          this.glide = Math.max(0, this.glide - step)
          if (this.glide < 1e-8) {
            this.glide = 0
            this.next()
          }
        }
        // Keep all pilots on a 60 Hz clock. Scale the integrated time, never skip poses.
        const dt = step * this.timeScale
        if (this.highlight) {
          this.highlight.elapsed += step
          this.highlight.steps++
          if (this.highlight.steps >= 108) this.highlight = null
        }
        this.tick(dt)
      }
    }
  }

  get timeScale() {
    if (this.highlight) return 1 / 3
    if (this.school && this.held === 'rocket') return 0.46 + Math.min(0.38, this.cueDelay * 0.22)
    if (this.choice || (this.school && this.held)) return 0.14
    // Reserve the low pass and home straight for the last lesson, even
    // when the pilot is finding each key for the first time.
    const pace = this.school && this.words < 6 ? bound((430 - this.distance) / 215, 0.4, 1) : 1
    return (this.glide ? 0.76 : 1) * pace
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
    if (this.highlight || hearing || this.resting) this.lastHit += step
    const idle = this.time - this.lastHit
    if (this.recovering > 0) {
      this.recovering = Math.max(0, this.recovering - step)
      this.lift = 1 - this.recovering / this.rescueTime
      if (!this.recovering) this.waiting = idle > this.rescueTime
      return
    }
    if (this.waiting) return

    const grace = classes[this.mode].idle
    if (!hearing && !this.highlight && this.bee?.entry && this.bee.needsRepeat(step, grace))
      this.replay()
    if (!hearing && !this.resting) this.power *= Math.exp(-step / 2.65)
    const thrust = Math.min(this.power, 1.1)
    const target =
      idle > grace || ((this.practice || this.school) && idle > 3)
        ? 0
        : 8 + 20 * thrust + Number(this.boost > 0) * 12 + Math.min(this.streak, 5) * 0.42
    this.speed = damp(
      this.speed,
      target * classes[this.mode].speed * (this.spin ? 0.26 : 1),
      this.spin ? 3 : 1.45,
      step
    )
    this.lane = damp(this.lane, 0, 0.62, step)
    if (!this.practice && idle > grace - 1.4 && !this.warning) {
      this.warning = true
      this.emit('warning')
    }
    const wanted =
      this.highlight || hearing || this.resting
        ? Math.max(this.lift, 1)
        : this.practice
          ? 1
          : idle > grace
            ? -0.6
            : 0.37 + 0.68 * thrust
    if (hearing || this.resting) this.vertical = Math.max(0, this.vertical)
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
    const fall = this.school
      ? this.fallsAt
      : this.id === 0 || this.id === 3
        ? (previous - 1) * LAP + 394
        : Infinity
    // The sheet bends towards us by about 2.5 metres before reaching the lake.
    const curtain = fall - 2.5
    if (this.distance < curtain && this.distance + this.speed * step >= curtain) this.emit('mist')
    // Reserve the home straight for the student's own launch, even after a long wait.
    if (this.lessonPending && this.distance >= this.length - 245) this.length += LAP
    const nextDistance = this.distance + this.speed * step
    this.distance = Math.min(this.length, nextDistance)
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
      this.deadline = this.duration = this.shield = this.boost = this.glide = this.pickTime = 0
      this.choice = null
      this.due = false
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
      this.order = [this, ...this.rivals]
        .sort(
          (a, b) => b.distance - a.distance || (a.finishTime ?? this.time) - (b.finishTime ?? this.time)
        )
        .map((x) => x.key)
      this.lineRemainder = this.speed > 0 ? (nextDistance - this.length) / this.speed : 0
      this.rollSpeed = this.ready ? bound(this.speed, 16, 29) : 16
      this.phase = this.ready ? 'rollout' : 'landing'
      this.emit('line')
    }
  }

  moveRivals(step) {
    this.rivals.forEach((r, i) => {
      if (r.finished || (r.distance === 0 && this.time < r.reaction)) return
      for (const key of ['spin', 'boost', 'shield']) r[key] = Math.max(0, r[key] - step)
      if (this.school) {
        const passing = this.pickups >= 3 || (this.chasing && this.glide <= 5)
        const gap = this.distance + (i ? (passing ? 10 : -5) : -7) - r.distance
        r.speed = Math.max(0, this.speed + gap * (this.chasing ? 1.4 : 0.7)) * (r.spin ? 0.45 : 1)
        r.distance += step * r.speed
        return
      }
      if (this.phase === 'race' && !this.resting && this.time >= r.nextMove) {
        const ahead = this.aheadOf(r)
        const move = (r.move++ + i) % 3
        r.nextMove =
          this.time +
          (this.mode === 'champion' ? 7 : this.mode === 'ace' ? 9 : this.mode === 'rookie' ? 22 : 14)
        if (!ahead.length) {
          if (move === 0) r.boost = 2.35
          else if (move === 1) r.counter = 'shield'
          else this.protect(r, 'shield')
        } else if (move === 1 || (move === 2 && ahead.length === 2)) {
          if (!this.fire(r, ahead[0])) r.boost = 2.35
        } else r.boost = 2.35
      }
      const turn = Math.sin((r.distance / LAP) * 8 * Math.PI + i * 2)
      // Hold a pack on lap one. Release the pace assist before the last bends.
      const goal =
        ({ rookie: 25, racer: 29, ace: 31, champion: 33 }[this.mode] +
          (this.id === 3 ? -1 : this.bee ? -3 : this.id * 0.45) +
          i * 0.85) *
        classes[this.mode].speed
      const assist = bound((this.laps - 0.28 - r.distance / LAP) * 1.65, 0, 1)
      const gap = this.distance - r.distance
      // Wait for a clear lead on each side of the pass. Side-by-side
      // pilots can trade positions several times without actually passing.
      if (this.phase === 'race' && Math.abs(gap) >= 2) {
        const ahead = gap < 0
        if (r.wasAhead !== undefined && ahead !== r.wasAhead && this.distance > 105)
          this.emit('overtake', ahead ? r.key : this.pilot)
        r.wasAhead = ahead
      }
      const following = bound(this.cruise + 0.42 * (gap + (i ? 11 : 4)), goal - 8, goal + 9)
      const pace = following * assist + (goal + bound(gap * 0.018, -1, 1)) * (1 - assist)
      const target = (pace + turn * 2.3 + (r.boost ? 8 : 0)) * (r.spin ? 0.18 : 1)
      r.speed = damp(r.speed, target, 1.7, step)
      r.distance += r.speed * step
      r.lane =
        this.id === 3
          ? (i === 2 ? -0.86 : i ? 1 : -1.68) + turn * 0.1
          : (i ? 1 : -1) * (0.77 + turn * 0.24)
      if (r.distance >= this.length) {
        r.distance = this.length
        r.finishTime = this.time
        r.finished = true
      }
    })
  }

  stats() {
    return {
      wpm: Math.round((this.hits * 12) / Math.max(1, this.realTime)),
      accuracy: Math.round((100 * this.hits) / (this.hits + this.misses || 1)),
      stars: this.practice ? 1 : Math.max(1, 4 - this.place),
      score: Math.max(
        0,
        this.words * 100 +
          this.pickups * 200 +
          this.bestStreak * 30 +
          (this.practice ? 0 : (this.rivals.length + 1 - this.place) * 500) -
          this.rescues * 100
      )
    }
  }
}
