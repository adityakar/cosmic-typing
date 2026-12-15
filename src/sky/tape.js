// A short rolling lead-in plus one window per event. No video, network or storage.
export class FlightTape {
  recent = []
  clips = []
  elapsed = 0
  last = -1
  finished = false
  get pending() {
    return !this.finished && this.clips.some((c) => c.end > this.elapsed)
  }
  mark(title, subject = 0, priority = 0) {
    if (this.finished) return
    // An impact can upgrade the very same beat from a launch or pass.
    const nearby = this.clips.find((c) => this.elapsed - c.at < 1.55)
    if (nearby && nearby.priority >= priority) return
    if (this.clips.some((c) => c.title === title && c !== nearby)) return
    if (nearby) this.clips.splice(this.clips.indexOf(nearby), 1)
    if (this.clips.length >= 4) {
      const weakest = this.clips.reduce((a, b) => (a.priority < b.priority ? a : b))
      if (weakest.priority >= priority) return
      this.clips.splice(this.clips.indexOf(weakest), 1)
    }
    this.clips.push({
      title,
      subject,
      priority,
      at: this.elapsed,
      frames: this.recent.slice(-17),
      end: this.elapsed + 2
    })
  }
  record(dt, read) {
    if (this.finished) return
    this.elapsed += dt
    if (this.elapsed - this.last < 0.049) return
    this.last = this.elapsed
    const frame = { time: this.elapsed, ...read() }
    this.recent.push(frame)
    if (this.recent.length > 17) this.recent.shift()
    for (const c of this.clips) if (this.elapsed < c.end) c.frames.push(frame)
  }
  finish() {
    if (this.finished) return
    this.finished = true
    this.clips = this.clips.filter((c) => c.frames.length > 3)
    // Keep the most exciting moment for the final camera cut.
    this.clips.sort((a, b) => a.priority - b.priority || a.at - b.at)
    this.recent.length = 0
  }
  play(seconds) {
    seconds = Math.max(seconds, 0)
    const index = Math.floor(seconds / 3)
    const clip = this.clips[index]
    if (!clip || !this.finished) return null
    const t = seconds / 3 - index
    const list = clip.frames
    const time = list[0].time + (list.at(-1).time - list[0].time) * t
    const match = list.findIndex((f) => f.time >= time)
    const i = match === -1 ? list.length - 1 : Math.max(1, match)
    const a = list[i - 1],
      b = list[i]
    return {
      a,
      b,
      mix: b.time > a.time ? (time - a.time) / (b.time - a.time) : 0,
      index,
      t,
      title: clip.title,
      subject: clip.subject
    }
  }
}
