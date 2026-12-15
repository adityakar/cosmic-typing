import { uniform, positionGeometry, vec2, vec3, color, texture, select, mix, Fn } from 'three/tsl'
import * as T from 'three/webgpu'
import { paints } from './flight.js'

// Tripo mesh coordinates before the common aircraft group is centred.
export function preparePlane(plane, paint, key = 'fox') {
  const pip = key === 'pip'
  const propellerStart = pip ? 0.38 : 0.42
  const axis = pip ? 0.31 : 0.204
  const prop = uniform(0)
  const livery = new T.Color(paints[paint].color)
  plane.traverse((part) => {
    if (!part.isMesh) return
    const pos = part.geometry.attributes.position
    if (!pip)
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i)
        pos.setZ(i, z + Math.sign(z) * Math.max(0, Math.abs(z) - 0.24) * 0.62)
      }
    part.geometry.computeBoundingSphere()

    const src = part.material
    const mat = new T.MeshStandardNodeMaterial()
    mat.map = src.map
    mat.normalMap = src.normalMap
    mat.normalScale.copy(src.normalScale)
    mat.side = src.side
    mat.roughnessMap = src.roughnessMap
    mat.metalnessMap = src.metalnessMap
    mat.roughness = src.roughness
    mat.metalness = src.metalness
    mat.envMapIntensity = 0.35
    if (paint === 4 && !pip) {
      mat.metalness = 0.72
      mat.roughness = 0.22
      mat.envMapIntensity = 0.95
    }
    mat.positionNode = Fn(() => {
      const p = positionGeometry
      const hub = vec2(axis, 0)
      const q = p.yz.sub(hub)
      const blade = q.mul(prop.cos()).add(vec2(q.y.negate(), q.x).mul(prop.sin())).add(hub)
      return vec3(p.x, select(p.x.greaterThan(propellerStart), blade, p.yz))
    })()
    if (!pip)
      mat.colorNode = Fn(() => {
        const base = texture(src.map).rgb.mul(vec3(1, 0.82, 0.82))
        if (!paint) return base
        const p = positionGeometry
        const body = p.y.lessThan(0.309).or(p.x.lessThan(-0.21)).and(p.x.lessThan(0.31))
        const mask = base.r.sub(base.g.mul(2.3)).smoothstep(0.08, 0.35)
        const gold = mix(
          color(0xffcd22),
          color(0x2a1458),
          p.z.abs().sub(0.38).abs().smoothstep(0.038, 0.044).oneMinus()
        )
        return select(
          body,
          mix(base, (paint === 4 ? gold : color(livery)).mul(base.r).add(base.b.mul(0.45)), mask),
          base
        )
      })()
    part.material = mat
    src.dispose()
  })
  return (time) => {
    prop.value = time * 41
  }
}
