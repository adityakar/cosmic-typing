export const routes = [
  { name: 'Breezy Isles', art: 'isle', description: 'Short words' },
  { name: 'Sunset Canyon', art: 'mesa', description: 'Race Pip' },
  { name: 'Aurora Peaks', art: 'peak', description: 'Code flight' }
]

function draw(pool, count) {
  const bag = pool.split(' ')
  return Array.from({ length: count }, () => bag.splice(Math.floor(Math.random() * bag.length), 1)[0])
}

function branch(star) {
  return ['if', 'then', 'left', 'else', 'right'].map((word, index) => ({
    word,
    star,
    index,
    action: index === 4 ? star : ''
  }))
}

export function course(id) {
  if (id === 2) {
    const left = Math.random() < 0.5
    return [
      ...branch(left ? 'left' : 'right'),
      { word: 'repeat', note: 'Repeat the next move twice' },
      { word: 'spin', note: 'Spin twice', action: 'double' },
      { word: 'clone', note: 'Make two copies of your plane', action: 'clone' },
      { word: 'forever', note: 'Loop until the flight ends' },
      { word: 'orbit', note: 'Your copies will circle you', action: 'orbit' },
      ...branch(left ? 'right' : 'left')
    ]
  }
  const words =
    id === 0
      ? [
          'sun',
          ...draw('sky air fly cat hat dog run map jet fox zip hot fun red hop big bug log fin', 9),
          ...draw('wing wind kite soar zoom blue bird star gold loop glow jump rain moon mist', 5)
        ]
      : [
          ...draw('dawn dusk rock dune camp cave fast sand rush wild peak jump turn', 5),
          ...draw(
            'cloud pilot river ridge eagle glide swoop trail spark flare wheel storm drift winged sunset',
            5
          ),
          ...draw(
            'valley flight canyon bright cruise breeze orange comet tumble balloon feather sparkle rainbow',
            5
          )
        ]
  const gates = words.map((word) => ({ word }))
  const forks =
    id === 0
      ? [
          ['safe', 'dash'],
          ['save', 'rush'],
          ['calm', 'bolt']
        ]
      : [
          ['guard', 'boost'],
          ['shield', 'rocket'],
          ['safety', 'charge']
        ]
  for (const [i, pair] of forks.entries()) {
    const options = pair.map((word, index) => ({ word, action: index ? 'right' : 'left' }))
    gates[3 + i * 4] = { word: pair[0], options }
  }
  return gates
}

export function keyLetter(event) {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return ''
  return /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : ''
}

export function records(best, stats) {
  return {
    wpm: Math.max(best.wpm || 0, stats.wpm),
    accuracy: Math.max(best.accuracy || 0, stats.accuracy),
    stars: Math.max(best.stars || 0, stats.stars),
    score: Math.max(best.score || 0, stats.score)
  }
}

export class Flight {
  index = 0
  offset = 0
  hits = 0
  misses = 0
  streak = 0
  bestStreak = 0
  clean = true
  hint = ''
  action = ''
  started = null
  paused = null
  ended = null
  orbit = false
  shield = false
  turbo = 0
  score = 0
  saved = false
  get choosing() {
    return !!this.gate?.options
  }
  wingmen = false

  constructor(id, recentWpm) {
    this.id = id
    this.gates = course(id)
    this.rival =
      id === 1
        ? {
            pace: Math.min(70, Math.max(4, Math.round((recentWpm || 12) * 0.9))),
            letters: this.gates.reduce((sum, gate) => sum + gate.word.length, 0)
          }
        : null
  }

  elapsed(now) {
    return this.started === null ? 0 : (this.ended ?? this.paused ?? now) - this.started
  }

  race(now) {
    // Each WPM represents five letters per minute. Fork options have equal lengths.
    const { letters, pace } = this.rival
    const opponent = (this.elapsed(now) * pace) / 12000
    return {
      pip: Math.min(1, opponent / letters),
      player: this.hits / letters,
      lead: this.hits - opponent,
      won: this.done && opponent <= letters
    }
  }

  get gate() {
    return this.gates[this.index]
  }
  get done() {
    return this.ended !== null
  }

  pause(now) {
    if (!this.done && this.paused === null) this.paused = now
  }

  resume(now) {
    if (this.paused === null) return
    if (this.started !== null) this.started += now - this.paused
    this.paused = null
  }

  type(letter, now) {
    if (this.done || this.paused !== null) return
    this.started ??= now
    this.saved = false
    if (this.choosing) {
      const gate = this.gate.options.find((option) => option.word[0] === letter)
      if (gate) this.gates[this.index] = gate
    }
    const { word, action } = this.gate
    if (letter !== word[this.offset]) {
      this.misses++
      this.hint = this.choosing ? this.gate.options.map((o) => o.word[0]).join(' or ') : word[this.offset]
      if (this.shield) {
        this.shield = false
        this.saved = true
        return 'miss'
      }
      this.clean = false
      this.streak = 0
      return 'miss'
    }
    this.hits++
    this.hint = ''
    if (++this.offset < word.length) return 'hit'
    this.action = action || ''
    if (action === 'clone') this.wingmen = true
    if (action === 'orbit') this.orbit = true
    if (this.clean) this.streak++
    this.bestStreak = Math.max(this.streak, this.bestStreak)
    const value = this.clean ? 100 + 10 * Math.min(this.streak, 5) : 50
    this.score += this.turbo ? value * 2 : value
    this.turbo = Math.max(0, this.turbo - 1)
    if (this.id !== 2 && action === 'left') this.shield = true
    if (this.id !== 2 && action === 'right') this.turbo = 3
    this.clean = true
    this.offset = 0
    if (++this.index === this.gates.length) this.ended = now
    return 'gate'
  }

  stats(now) {
    const elapsed = this.elapsed(now)
    return {
      wpm: Math.round((this.hits * 12000) / Math.max(elapsed, 1000)),
      accuracy: Math.round((100 * this.hits) / (this.hits + this.misses || 1)),
      stars: Math.floor(this.index / 5),
      score: this.score
    }
  }
}

export const paints = [
  { name: 'Cherry Red', color: '#ff3022' },
  { name: 'Lagoon Blue', color: '#00b4ee' },
  { name: 'Sunbeam', color: '#ffb000' },
  { name: 'Nebula Violet', color: '#a448ff' }
]
export function unlocked(index, best) {
  return index === 0 || (index > 0 && index < paints.length && best[index - 1]?.stars === 3)
}

export const pilots = {
  fox: { name: 'Kit', vehicle: 'Star Racer', course: -1 },
  pip: { name: 'Pip', vehicle: 'Blue Bolt', course: 1 },
  luna: { name: 'Luna', vehicle: 'Moon Glider', course: 2 }
}
export function canFly(pilot, best) {
  return pilot === 'fox' || (Object.hasOwn(pilots, pilot) && best[pilots[pilot].course]?.stars === 3)
}
export function rivalFor(pilot) {
  return pilot === 'pip' ? 'fox' : 'pip'
}
