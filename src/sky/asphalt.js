import * as T from 'three/webgpu'
import { mesh } from './effects.js'

// A reusable runway atlas. Keep the painted markings as the separate
// instanced shapes that already receive the moving aircraft shadows.
let asphalt
function surface() {
  if (asphalt) return asphalt
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const { width: w, height: h } = canvas
  let seed = 734
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const pixels = ctx.createImageData(w, h)
  const p = pixels.data
  // Fine aggregate, variations from each strip of the paver, tar-filled joints.
  for (let y = 0; y < h; y++) {
    const row = y % 256
    for (let x = 0; x < w; x++) {
      const col = (x + 64) % 128
      const base = 82 + (rand() + rand() - 1) * 52 + 5 * Math.sin(x * 0.042) + 3 * Math.sin(y * 0.085)
      const shade =
        base -
        (col < 2 || row < 2 ? 26 : 0) +
        (col === 3 || row === 3 ? 15 : 0) +
        (rand() > 0.97 ? 32 : 0)
      const k = (y * w + x) * 4
      p[k] = shade * 0.78
      p[k + 1] = shade * 0.87
      p[k + 2] = shade * 1.04
      p[k + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  ctx.lineCap = 'round'
  for (let i = 0; i < 142; i++) {
    const center = [121, 256, 391][i % 3]
    const x = center + rand() * 49 - 24
    const y = rand() * h
    const l = 55 + rand() * 260
    const gradient = ctx.createLinearGradient(x, y, x, y + l)
    gradient.addColorStop(0, '#12122500')
    gradient.addColorStop(0.22, '#080e2138')
    gradient.addColorStop(1, '#12122500')
    ctx.strokeStyle = gradient
    ctx.lineWidth = 0.55 + rand() * 2.3
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + rand() * 6 - 3, y + l * 0.47, x + rand() * 10 - 5, y + l)
    ctx.stroke()
  }
  for (let y = 45; y < h; y += 68) {
    for (const x of [18, w - 22]) {
      ctx.fillStyle = '#ffbc3e'
      ctx.fillRect(x, y, 4, 16)
      ctx.fillStyle = '#ffd892'
      ctx.fillRect(x - 1, y, 6, 3)
    }
  }
  asphalt = canvas
  return canvas
}
export function runway(scene, point, turn) {
  const map = new T.CanvasTexture(surface())
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const material = new T.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0.035 })
  const strip = mesh(scene, new T.PlaneGeometry(20, 88), material)
  strip.position.copy(point)
  strip.rotation.set(-Math.PI / 2, turn, 0, 'YXZ')
  strip.receiveShadow = true
}
