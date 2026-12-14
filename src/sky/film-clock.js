// Use the decoder's time for both subtitles and voices. If it never
// advances, finish on the illustration, without seeking or repeating cues.
export class ShotClock {
  elapsed = 0
  waiting = 0
  idle = 0
  started = false
  fallback = false
  stalled = false

  progress() {
    this.idle = 0
  }

  resume() {
    this.waiting = this.idle = 0
    this.stalled = this.started
  }

  tick(dt, video) {
    dt = Math.min(0.2, dt)
    if (!video || this.fallback || video.ended) {
      this.started = true
      this.stalled = false
      this.elapsed = Math.max(this.elapsed, !this.fallback && video?.ended ? video.currentTime : 0) + dt
    } else if (video.currentTime > this.elapsed && video.readyState >= 2 && video.videoWidth > 0) {
      this.elapsed = video.currentTime
      this.started = true
      this.stalled = false
      this.waiting = this.idle = 0
    } else {
      this.waiting += dt
      this.idle += dt
      this.stalled ||= this.started && this.waiting > 0.32
      // Give a slow connection time to fill the buffer, but don't let
      // periodic progress events keep an unusable video alive forever.
      if (this.idle >= (this.started ? 2 : 3.8) || this.waiting >= (this.started ? 4 : 7)) {
        this.fallback = this.started = true
        this.stalled = false
      }
    }
  }
}
