// Liquid Glass UI's DOM painter, Distortion Waves model and renderer.
// Adapt the timeline to the game and release everything before play.
import { drawDom } from '../../vendor/liquid-glass/dom-snapshot.ts'
import { WaveRenderer } from '../../vendor/liquid-glass/glass-wave-renderer.ts'
import {
  defaultStyle,
  duration,
  newFront,
  makeParticles,
  particleAt,
  rimLumps,
  waveFront,
  COVER_ZONE
} from '../../vendor/liquid-glass/glass-wave-model.ts'

const origin = { left: 0, top: 0 }
function menu(ctx) {
  for (const id of ['home', 'tools']) drawDom(ctx, document.getElementById(id), { origin })
}

// Ask the painter to decode the CSS backgrounds and SVG controls before
// capture. A single pixel suffices for this first pass.
export function primeMenu() {
  const tiny = document.createElement('canvas')
  tiny.width = tiny.height = 1
  const ctx = tiny.getContext('2d')
  const welcome = document.getElementById('welcome')
  if (ctx && welcome) {
    menu(ctx)
    drawDom(ctx, welcome, { origin })
  }
}

export function createLens(stage) {
  const canvas = document.createElement('canvas')
  canvas.id = 'wavefront'
  canvas.setAttribute('aria-hidden', 'true')
  const renderer = new WaveRenderer(canvas, { alpha: true })
  if (!renderer.ok) return
  function dispose() {
    canvas.remove()
    renderer.dispose()
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  try {
    let k, width, height, source
    const style = Object.assign(defaultStyle('center'), {
      cornerRadius: 0,
      anticipation: 0.09,
      travel: 2.8,
      easeX1: 0.28,
      easeY1: 0.7,
      easeX2: 0.33,
      easeY2: 1,
      amplitude: 32,
      aberration: 0.065,
      blur: 7,
      blurAhead: 24,
      blurBehind: 54,
      strength: 0.88,
      lead: 52,
      tail: 112,
      rimFade: 1.45,
      hairlineFade: 1.15,
      hairlineLinger: 0.6,
      particleLife: 1.65,
      rimStrength: 0.38
    })
    // A sky-blue and violet wake on the sunset.
    style.palette = {
      colors: [
        [38, 139, 253],
        [111, 211, 255],
        [86, 58, 211],
        [228, 248, 255],
        [68, 175, 255],
        [168, 224, 255],
        [99, 84, 255]
      ],
      ahead: [198, 236, 255],
      behind: [42, 38, 172]
    }
    document.body.appendChild(canvas)
    const front = newFront(),
      total = duration(style)
    const particles = makeParticles(style)
    const dots = { count: 0, data: new Float32Array(particles.length * 3) }
    const spot = { x: 0, y: 0, a: 0 }
    const release = COVER_ZONE + style.swell + 12
    return {
      dispose,
      resize(rect, w, h) {
        const ratio = Math.min(devicePixelRatio, Math.sqrt(1800000 / (w * h)))
        canvas.width = Math.round(w * ratio)
        canvas.height = Math.round(h * ratio)

        k = Math.min(2.2, Math.max(0.6, Math.sqrt((w * h) / (393 * 852))))
        width = w / k
        height = h / k
        source = { x: rect.left / k, y: rect.top / k, w: rect.width / k, h: rect.height / k }

        const photo = document.createElement('canvas')
        photo.width = canvas.width
        photo.height = canvas.height
        const ctx = photo.getContext('2d')
        ctx.scale(ratio, ratio)
        drawDom(ctx, stage, { origin })
        renderer.setScreen(photo, width, height, style.blur, 'content')
        ctx.clearRect(0, 0, w, h)
        menu(ctx)
        renderer.setScreen(photo, width, height, style.blur, 'revealed')
        photo.width = photo.height = 0
      },
      draw(t) {
        // Keep the full-speed moving front, shorten the long afterglow.
        const seconds = t * 1.88
        waveFront(seconds / total, source, width, height, style, null, front)
        dots.count = 0
        for (const p of particles) {
          particleAt(p, front, source, style, spot)
          if (spot.a <= 0.002) continue
          const j = 3 * dots.count++
          dots.data[j] = spot.x
          dots.data[j + 1] = spot.y
          dots.data[j + 2] = Math.floor(p.size * 10) + Math.min(0.999, spot.a)
        }
        if (!renderer.lost)
          renderer.render(front, style, rimLumps(seconds, width, height, 0, style.rimPulse), dots, {
            release,
            round: true
          })
        if (t > 0.78) canvas.style.opacity = String((1 - t) / 0.22)
        return front.launched ? front.radius * k : 0
      }
    }
  } catch (e) {
    dispose()
    throw e
  }
}
