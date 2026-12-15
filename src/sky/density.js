import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
export function bake(n) {
  const field = new Uint8Array(n ** 3),
    noise = new ImprovedNoise()
  let i = 0
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let sum = 0
        for (const k of [4, 8, 16]) {
          const u = (x * k) / n,
            v = (y * k) / n,
            w = (z * k) / n
          let value = 0
          for (let a = 0; a < 2; a++)
            for (let b = 0; b < 2; b++)
              for (let c = 0; c < 2; c++)
                value +=
                  noise.noise(u - a * k, v - b * k, w - c * k) *
                  (a ? x / n : 1 - x / n) *
                  (b ? y / n : 1 - y / n) *
                  (c ? z / n : 1 - z / n)
          sum += (4 * value) / k
        }
        field[i++] = Math.min(255, Math.max(0, 128 + 215 * sum))
      }
  return field
}
