import * as T from 'three/webgpu'
import {
  Fn,
  uv,
  vec2,
  vec3,
  vec4,
  mix,
  screenUV,
  viewportSharedTexture,
  attribute,
  uniform
} from 'three/tsl'

// Seed a few large, irregular beads and many smaller impact specks.
// All distances are expressed in fractions of the short edge of the lens.
export const dropField = Array.from({ length: 84 }, (_, i) => {
  const angle = (i + 0.21) * 2.399963
  const seed = ((i * 67) % 83) / 83
  return {
    start: (i % 13) * 0.013,
    x: Math.cos(angle),
    y: Math.sin(angle),
    size: 0.012 + 0.097 * seed ** 4,
    distance: 0.215 + (0.5 + 0.5 * Math.cos(i * 23.9)) * 0.26,
    drift: (((i * 19) % 61) / 61 - 0.5) * 0.13,
    lifetime: 0.84 + seed * 0.73,
    seed
  }
})

export function dropAt(d, age, out = {}) {
  const t = age - d.start
  if (t < 0 || t >= d.lifetime) return null
  const f = t / d.lifetime
  const splash = 1 - Math.exp(-t * 16)
  const slide = Math.max(0, t - 0.21)
  const radius = d.distance * (0.62 + 0.38 * splash) + 0.038 * t
  out.x = d.x * radius + d.drift * slide
  out.y = d.y * radius + slide * slide * (0.22 + 0.2 * d.seed)
  if (Math.hypot(out.x, out.y) < 0.16) return null
  out.opacity = Math.min(1, 12 * t, 3.6 * (1 - f), Math.max(0, (Math.hypot(out.x, out.y) - 0.16) * 19))
  out.size = d.size * (0.45 + 0.55 * splash) * (1 - 0.22 * f * f)
  out.stretch = 1 + 0.28 * Math.cos(t * 26) * Math.exp(-t * 7) + 0.64 * slide
  return out
}

// Draw only small lens patches. All instances sample one shared live frame.
// The Performance tier uses the same moving geometry without a scene copy.
export function lensSpray(scene, camera) {
  const capacity = dropField.length * 3
  const shape = new T.PlaneGeometry(1, 1)
  const params = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  shape.setAttribute('bead', params)
  const pixelScale = uniform(new T.Vector2())
  function material(refract) {
    const mat = new T.MeshBasicNodeMaterial({
      depthWrite: false,
      depthTest: false,
      transparent: true,
      fog: false
    })
    mat.outputNode = Fn(() => {
      const bead = attribute('bead', 'vec3')
      const p = uv().mul(2).sub(1).toVar()
      const skew = p.y.mul(0.18).add(p.y.mul(4).add(bead.z).sin().mul(0.055)).add(1)
      p.x.mulAssign(skew)
      const r = p.length().add(p.x.mul(5).add(bead.z).sin().mul(0.04)).toVar()
      const alpha = r.smoothstep(0.81, 0.9).oneMinus().mul(bead.y)
      const glint = p.sub(vec2(-0.31, 0.41)).length().smoothstep(0.04, 0.22).oneMinus()
      const rim = r.smoothstep(0.48, 0.84).mul(p.y.mul(-0.5).add(0.5))
      const sheen = vec3(0.63, 0.87, 1).mul(rim.mul(0.48).add(glint.mul(1.48)))
      const bend = vec2(p.x, p.y.negate()).mul(pixelScale).mul(bead.x).mul(r.mul(0.78).add(0.44))
      const base = refract
        ? viewportSharedTexture(screenUV.sub(bend).clamp(0.002, 0.998)).rgb
        : vec3(0.084, 0.25, 0.34)
      const tint = mix(base, vec3(0.25, 0.56, 0.66), 0.09).mul(r.mul(-0.31).add(1))
      return vec4(tint.add(sheen), alpha.mul(refract ? 0.9 : rim.add(glint).mul(0.7).add(0.2).min(1)))
    })()
    return mat
  }
  const dry = material(false),
    wet = material(true)
  const drops = new T.InstancedMesh(shape, dry, capacity)
  drops.visible = false
  drops.layers.set(4)
  drops.frustumCulled = false
  drops.renderOrder = 999
  scene.add(drops)
  const m = new T.Matrix4(),
    point = {}
  function draw(age, quality = 0, warm = false) {
    drops.visible = warm || (age >= 0 && age < 1.74)
    if (!drops.visible) return
    camera.layers.enable(4)
    drops.material = quality > 0 ? wet : dry
    const height = 2 * Math.tan((camera.fov * Math.PI) / 360)
    const width = height * camera.aspect,
      unit = Math.min(width, height)
    pixelScale.value.set(unit / width, unit / height)
    drops.position.copy(camera.position)
    drops.quaternion.copy(camera.quaternion)
    // The hidden first render behind the briefing compiles this exact
    // material/pipeline pair and allocates its colour copy before takeoff.
    if (warm) {
      drops.count = 1
      m.makeScale(0.01, 0.01, 1)
      m.setPosition(0, 0, -1)
      drops.setMatrixAt(0, m)
      params.setXYZ(0, 0.01, 0.01, 0)
      drops.instanceMatrix.needsUpdate = params.needsUpdate = true
      return
    }
    let count = 0
    for (const d of dropField) {
      const p = dropAt(d, age, point)
      if (!p) continue
      const x = p.x * width,
        y = -p.y * height
      const size = p.size * unit
      if (Math.abs(x) > width * 0.5 + size || Math.abs(y) > height * 0.5 + size * 2) continue
      if (!quality && d.size < 0.023) continue
      const trail = quality && d.size > 0.054 && age > 0.37 ? 2 : 0
      for (let j = trail; j >= 0; j--) {
        const scale = j ? size * (j === 1 ? 0.29 : 0.13) : size
        m.makeScale(scale, scale * (j ? 1 : p.stretch), 1)
        m.setPosition(x - d.drift * j * 0.012, y + j * size * p.stretch * 0.5, -1)
        drops.setMatrixAt(count, m)
        params.setXYZ(count, scale / unit, j ? p.opacity * 0.55 : p.opacity, d.seed * 16)
        count++
      }
    }
    drops.count = count
    drops.instanceMatrix.needsUpdate = params.needsUpdate = true
  }
  // Auto can drop to Performance after the first frame. Precompile its
  // no-copy variant without another scene render or a second frame texture.
  draw.prepareFallback = async (renderer) => {
    drops.material = dry
    await renderer.compileAsync(drops, camera, scene)
  }
  draw.dispose = () => {
    dry.dispose()
    wet.dispose()
  }
  return draw
}
