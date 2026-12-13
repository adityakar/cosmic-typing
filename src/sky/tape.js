// A short rolling lead-in plus one window per event. No video, network or storage.
export class FlightTape {
  recent = []
  clips = []
  elapsed = 0
  last = -1
  finished = false
  mark(title, subject = 0) {
    if (this.finished || this.clips.length >= 5 || this.clips.some((c) => c.title === title)) return
    this.clips.push({ title, subject, frames: this.recent.slice(-17), end: this.elapsed + 1.9 })
  }
  record(dt, read) {
    if (this.finished) return
    this.elapsed += dt
    if (this.elapsed - this.last < 0.049) return
    this.last = this.elapsed
    const frame = { time: this.elapsed, ...read() }
    this.recent.push(frame)
    if (this.recent.length > 56) this.recent.shift()
    for (const c of this.clips) if (this.elapsed < c.end) c.frames.push(frame)
  }
  finish() {
    if (this.finished) return
    this.finished = true
    this.clips = this.clips.filter((c) => c.frames.length > 3)
    if (this.recent.length > 3) this.clips.push({ title: 'Touchdown', subject: 0, frames: this.recent })
  }
  play(seconds) {
    seconds = Math.max(seconds, 0)
    const index = Math.floor(seconds / 3)
    const clip = this.clips[index]
    if (!clip || !this.finished) return null
    const t = seconds / 3 - index
    const list = clip.frames
    const time = list[0].time + (list.at(-1).time - list[0].time) * t
    const i = Math.max(
      1,
      list.findIndex((f) => f.time >= time)
    )
    const a = list[i - 1],
      b = list[i]
    return {
      a,
      b,
      mix: (time - a.time) / (b.time - a.time),
      index,
      t,
      title: clip.title,
      subject: clip.subject
    }
  }
}
