const notes = [523, 659, 784, 880, 1047, 1175, 1319, 1568]
// Match the level of each score to the little propeller and typing tones.
const tracks = { hangar: 0.24, soar: 0.35, sunset: 0.26, aurora: 0.23, midnight: 0.26 }
const levels = {
  mist: 0.65,
  press: 0.56,
  victory: 0.46,
  swell: 0.67,
  crank: 1,
  cough: 0.95,
  rev: 0.55,
  start: 0.82,
  pass: 0.28,
  boost: 0.61,
  cyclone: 0.53,
  hit: 0.5,
  burst: 0.44,
  latch: 0.61,
  ignition: 0.82,
  lift: 0.53,
  touchdown: 0.66,
  afterburn: 0.33,
  rush: 0.43,
  repel: 0.53,
  flares: 0.51,
  shield: 0.55,
  combo: 0.62,
  stars: 0.34,
  spin: 0.6,
  open: 0.38,
  motor: 0.41,
  ready: 0.4,
  mystery: 0.76,
  rescue: 0.66,
  stall: 0.39,
  cheers: 0.25,
  win: 0.31
}

export class AudioTrack {
  clips = {}
  gains = {}
  engineLevels = {}
  fadeUntil = 0
  track = ''
  enabled = false

  configure(prefs) {
    this.prefs = prefs
    this.enabled = prefs.sound
    if (!prefs.voice) this.speaker?.pause()
    if (!this.enabled) {
      this.pauseClips()
      this.ctx?.suspend().catch(() => {})
      return
    }
    if (!this.ctx && window.AudioContext) {
      try {
        this.ctx = new AudioContext()
      } catch {}
    }
    this.ctx?.resume().catch(() => {})
    this.prepareEffect('press')
    for (const name of Object.keys(this.clips)) this.mix(name)
    if (this.replayTrack) this.reprise(this.replayTrack)
    else if (this.track) this.music(this.track)
  }

  mix(name) {
    const clip = this.clips[name]
    if (this.ctx && !this.gains[name]) {
      try {
        const gain = this.ctx.createGain()
        this.ctx.createMediaElementSource(clip).connect(gain).connect(this.ctx.destination)
        this.gains[name] = gain
      } catch {
        /* Use native volume on browsers without media source nodes. */
      }
    }
    const gain = this.gains[name]
    delete this.engineLevels[name]
    if (gain) gain.gain.value = this.volume(name)
    else clip.volume = this.volume(name)
  }

  volume(name) {
    if (name.startsWith('radio/')) return 0.73
    return tracks[name] ? tracks[name] * this.prefs.music : levels[name] * this.prefs.effects
  }

  // Bring back the player's course theme without starting the motor or
  // interrupting the finish fanfare and co-pilot.
  reprise(name) {
    if (this.replayTrack === name && this.clips[name]?.paused === false) return
    this.replayTrack = name
    if (!this.enabled || !this.prefs.music) return
    this.play(name, true)
    const gain = this.gains[name]?.gain
    if (gain) {
      const at = this.ctx.currentTime
      gain.cancelScheduledValues(at)
      gain.setValueAtTime(0, at)
      gain.linearRampToValueAtTime(this.volume(name) * 0.9, at + 1.25)
    }
    if (this.speaker && !this.speaker.paused && !this.speaker.ended) this.followCommentary(true)
  }

  endReprise() {
    if (!this.replayTrack) return
    this.clips[this.replayTrack]?.pause()
    const gain = this.gains[this.replayTrack]?.gain
    if (gain) {
      gain.cancelScheduledValues(this.ctx.currentTime)
      gain.value = this.volume(this.replayTrack)
    }
    this.replayTrack = null
  }

  fadeScore(incoming) {
    const gain = this.gains[this.track]?.gain
    if (!gain) return
    const now = this.ctx.currentTime
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(incoming ? 0 : gain.value, now)
    delete this.engineLevels[this.track]
    this.fadeUntil = now + (incoming ? 0.72 : 0.46)
    gain.linearRampToValueAtTime(incoming ? this.volume(this.track) : 0, this.fadeUntil)
  }

  music(name) {
    if (this.track !== name) this.stop()
    this.track = name
    this.fadeUntil = 0
    const gain = this.gains[name]?.gain
    if (gain) {
      gain.cancelScheduledValues(this.ctx.currentTime)
      gain.setValueAtTime(this.volume(name), this.ctx.currentTime)
    }
    if (this.prefs.music) this.play(name, true)
    else this.clips[name]?.pause()
  }

  effects = new Map()
  playingEffects = new Set()
  prepareEffect(name) {
    if (!this.ctx || !this.enabled || !this.prefs.effects || this.effects.has(name)) return
    this.effects.set(name, null)
    fetch('/static/sky/' + name + '.mp3')
      .then((r) => {
        if (!r.ok) throw Error('Effect unavailable')
        return r.arrayBuffer()
      })
      .then((data) => this.ctx.decodeAudioData(data))
      .then((buffer) => this.effects.set(name, buffer))
      .catch(() => this.effects.delete(name))
  }

  effect(name) {
    if (!this.enabled || !this.prefs.effects) return
    const buffer = this.effects.get(name)
    if (!buffer || !this.ctx) {
      if (name === 'press' && this.ctx) this.note(2)
      else this.play(name)
      return
    }
    const node = this.ctx.createBufferSource()
    const level = this.ctx.createGain()
    level.gain.value = this.volume(name)
    node.buffer = buffer
    node.connect(level).connect(this.ctx.destination)
    this.playingEffects.add(node)
    node.onended = () => this.playingEffects.delete(node)
    node.start()
  }

  prepareEngine() {
    this.prepareEffect('mist')
    this.prepareEffect('mystery')
    this.prepareEffect('ready')
    this.prepareEffect('victory')
    this.prepareEffect('touchdown')
    this.prepareEffect('win')
    this.prepareLines(['landing', 'finish'])
    if (!this.enabled || !this.prefs.effects) return
    for (const cue of ['crank', 'cough', 'rev', 'motor'])
      this.clips[cue] ??= new Audio('/static/sky/' + cue + '.mp3')
  }

  // A single sprite for the current class. A late response may prepare
  // the next word, but can never play a stale prompt over the current one.
  prepareWords(level) {
    if (!this.ctx || !this.enabled || this.words?.level === level) return
    const pack = (this.words = { level })
    pack.ready = fetch('/static/sky/bee-' + level + '.mp3')
      .then((r) => {
        if (!r.ok) throw Error('Audio unavailable')
        return r.arrayBuffer()
      })
      .then((data) => this.ctx.decodeAudioData(data))
      .then((buffer) => {
        pack.buffer = buffer
      })
      .catch(() => {
        if (this.words === pack) this.words = null
      })
  }

  endWord() {
    this.speechRequest = null
    this.wordSource?.stop()
    this.wordSource = null
  }

  async pronounce(bee) {
    this.endWord()
    if (!bee.entry) return
    this.speaker?.pause()
    const ctx = this.ctx
    bee.silent = true
    const pack = this.words
    if (!this.enabled || !ctx || pack?.level !== bee.level) return
    const request = (this.speechRequest = {})
    const entry = bee.entry
    try {
      if (ctx.state !== 'running') await ctx.resume()
      if (!pack.buffer) await pack.ready
      if (
        this.speechRequest !== request ||
        !this.enabled ||
        this.words !== pack ||
        !pack.buffer ||
        bee.entry !== entry ||
        ctx.state !== 'running'
      )
        return
      this.speaker?.pause()
      const source = ctx.createBufferSource()
      source.buffer = pack.buffer
      source.connect(ctx.destination)
      source.onended = () => {
        if (this.wordSource === source) this.wordSource = null
      }
      source.start(ctx.currentTime + 0.135, entry.start / 1000, entry.duration / 1000)
      this.wordSource = source
      bee.silent = false
    } catch {
      /* Keep the clue and extra letters if this browser cannot decode a prompt. */
    }
  }

  pauseClips() {
    this.endWord()
    for (const node of this.playingEffects) node.stop()
    this.playingEffects.clear()
    for (const clip of Object.values(this.clips)) clip.pause()
  }

  stop() {
    this.endReprise()
    this.track = ''
    this.pauseClips()
  }

  prepareLines(lines) {
    if (!this.enabled || !this.prefs.voice) return
    for (const line of lines) {
      const name = 'radio/' + line
      this.clips[name] ??= new Audio('/static/sky/' + name + '.mp3')
    }
  }

  releaseLines(lines) {
    for (const line of lines) {
      const name = 'radio/' + line
      const clip = this.clips[name]
      if (!clip) continue
      if (this.speaker === clip) this.speaker = null
      clip.pause()
      clip.removeAttribute('src')
      clip.load()
      this.gains[name]?.disconnect()
      delete this.gains[name]
      delete this.clips[name]
    }
  }

  // Wall time covers cuts, glides and rematches without resetting a pilot’s
  // cooldown. Only a line accepted by the voice mixer consumes a turn.
  lastQuip = ''
  nextChat = 0
  pilotReady = new Map()
  banter(key, action, now = performance.now() / 1000) {
    const line = key + '-' + action
    if (line === this.lastQuip || now < this.nextChat || now < (this.pilotReady.get(key) ?? 0)) return
    if (!this.say(line)) return
    this.lastQuip = line
    this.nextChat = now + 12
    this.pilotReady.set(key, now + 36)
  }

  followCommentary(alreadyPlaying = false) {
    if (this.replayTrack && this.speaker) {
      const name = this.replayTrack,
        voice = this.speaker
      const fade = (speaking) => {
        if (this.speaker !== voice || this.replayTrack !== name) return
        const gain = this.gains[name]?.gain
        const target = this.volume(name) * (speaking ? 0.38 : 0.9)
        if (gain) {
          const now = this.ctx.currentTime
          gain.cancelScheduledValues(now)
          gain.setTargetAtTime(target, now, speaking ? 0.06 : 0.35)
        } else if (this.clips[name]) this.clips[name].volume = target
      }
      if (alreadyPlaying) fade(true)
      else voice.addEventListener('playing', () => fade(true), { once: true })
      const restore = () => {
        voice.removeEventListener('ended', restore)
        voice.removeEventListener('pause', restore)
        fade(false)
      }
      voice.addEventListener('pause', restore)
      voice.addEventListener('ended', restore)
    }
  }

  say(line, priority = false) {
    if (this.wordSource) return
    if (priority) this.speaker?.pause()
    if (!this.enabled || !this.prefs.voice || (this.speaker && !this.speaker.paused)) return
    this.speaker = this.play('radio/' + line)
    this.followCommentary()
    return this.speaker
  }

  play(name, loop = false) {
    if (!this.enabled) return
    const clip = (this.clips[name] ??= new Audio('/static/sky/' + name + '.mp3'))
    this.mix(name)
    clip.loop = loop
    if (!loop) clip.currentTime = 0
    clip.play().catch(() => {})
    return clip
  }

  // Each target keeps easing on the audio clock until the mix changes.
  setEngineLevel(name, weight, ramp) {
    const gain = this.gains[name]?.gain
    if (!gain) return
    if (name === this.track && this.ctx.currentTime < this.fadeUntil) return
    const target = this.volume(name) * weight
    if (this.engineLevels[name] === target) return
    this.engineLevels[name] = target
    gain.setTargetAtTime(target, this.ctx.currentTime, ramp)
  }

  engine({ speed, warning, boost, highlight: slow, phase, ready, countdown, glide }) {
    const onGrid = phase === 'launch'
    if (this.enabled && (!onGrid || ready) && (!this.clips.motor || this.clips.motor.paused))
      this.play('motor', true)
    if (this.enabled && boost && (!this.clips.afterburn || this.clips.afterburn.paused))
      this.play('afterburn', true)
    if (!boost) this.clips.afterburn?.pause()
    const score = this.wordSource
      ? 0.19
      : this.speaker && !this.speaker.paused
        ? 0.5
        : slow
          ? 0.44
          : glide
            ? 1.21
            : 1
    this.setEngineLevel(this.track, score, 0.08)
    this.setEngineLevel('afterburn', this.wordSource ? 0.2 : 1, 0.04)
    const clip = this.clips.motor
    if (!clip || clip.paused) return
    this.setEngineLevel('motor', this.wordSource ? 0.3 : 1, 0.06)
    if (clip.preservesPitch) clip.preservesPitch = false
    const pitch = onGrid
      ? 0.83 + 0.28 * Math.max(0, 1 - countdown / 3)
      : slow
        ? 0.52
        : warning
          ? 0.61
          : 0.76 + speed * 0.018
    if (Math.abs(clip.playbackRate - pitch) > 0.03) clip.playbackRate = pitch
  }
  note(step, delay = 0) {
    const ctx = this.ctx
    if (!ctx || !this.enabled || !this.prefs.effects) return
    const at = ctx.currentTime + delay
    const voice = ctx.createOscillator()
    const gain = ctx.createGain()
    voice.type = 'sine'
    voice.frequency.value = notes[step % notes.length] || 220
    if (step < 0) voice.frequency.exponentialRampToValueAtTime(130, at + 0.14)
    gain.gain.setValueAtTime(0.001, at)
    gain.gain.exponentialRampToValueAtTime(0.11 * this.prefs.effects, at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.23)
    voice.connect(gain).connect(ctx.destination)
    voice.start(at)
    voice.stop(at + 0.24)
  }
}
