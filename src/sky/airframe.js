import { uniform, positionGeometry, vec2, vec3, color, texture, select, mix, Fn } from 'three/tsl'
import * as T from 'three/webgpu'
import { paints } from './flight.js'

// Dimensions in fox.glb local units. Use the same set of materials and
// uniforms for the pilot and the two copies in the air show.
export function preparePlane(plane, paint) {
  const prop = uniform(0)
  const livery = new T.Color(paints[paint].color)
  plane.traverse((part) => {
    if (!part.isMesh) return
    const pos = part.geometry.attributes.position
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
    mat.positionNode = Fn(() => {
      const p = positionGeometry
      const hub = vec2(0.204, 0)
      const q = p.yz.sub(hub)
      const blade = q.mul(prop.cos()).add(vec2(q.y.negate(), q.x).mul(prop.sin())).add(hub)
      return vec3(p.x, select(p.x.greaterThan(0.42), blade, p.yz))
    })()
    mat.colorNode = Fn(() => {
      const base = texture(src.map).rgb.mul(vec3(1, 0.82, 0.82))
      if (!paint) return base
      const p = positionGeometry
      const body = p.y.lessThan(0.309).or(p.x.lessThan(-0.21)).and(p.x.lessThan(0.31))
      const mask = base.r.sub(base.g.mul(2.3)).smoothstep(0.08, 0.35)
      return select(body, mix(base, color(livery).mul(base.r).add(base.b.mul(0.45)), mask), base)
    })()
    part.material = mat
    src.dispose()
  })
  return (time) => {
    prop.value = time * 41
  }
}
