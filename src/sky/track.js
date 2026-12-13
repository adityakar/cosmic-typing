import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { LAP } from './race.js'
import { balloon, hoop, mesh } from './effects.js'

const tau = 2 * Math.PI
const up = new T.Vector3(0, 1, 0)
const paint = (color) => new T.MeshStandardMaterial({ color, roughness: 0.72 })
const profiles = [
  [
    [0, 22, 151],
    [-72, 15, 135],
    [-148, 26, 58],
    [-105, 51, -22],
    [-155, 45, -100],
    [-66, 32, -162],
    [12, 15, -126],
    [106, 17, -148],
    [155, 32, -65],
    [103, 51, 0],
    [149, 40, 94],
    [86, 21, 146]
  ],
  [
    [0, 31, 152],
    [-86, 16, 110],
    [-160, 18, 99],
    [-124, 44, 0],
    [-157, 31, -79],
    [-54, 17, -130],
    [47, 30, -92],
    [110, 46, -142],
    [174, 29, -58],
    [122, 16, 0],
    [158, 21, 84],
    [80, 45, 167]
  ],
  [
    [0, 29, 144],
    [-89, 49, 147],
    [-155, 36, 82],
    [-134, 18, 21],
    [-164, 27, -98],
    [-70, 44, -154],
    [0, 50, -90],
    [75, 37, -150],
    [172, 16, -80],
    [113, 27, 0],
    [145, 51, 80],
    [78, 28, 147]
  ]
]
export function coursePath(id) {
  const path = new T.CatmullRomCurve3(
    profiles[id].map((a) => new T.Vector3(...a)),
    true
  )
  path.arcLengthDivisions = 1500
  const phase = (d) => (((d % LAP) + LAP) % LAP) / LAP
  const tangent = (d) => path.getTangentAt(phase(d))
  const at = (d, x = 0, h = 0) => {
    const p = path.getPointAt(phase(d))
    if (x) p.addScaledVector(tangent(d).cross(up).normalize(), x)
    p.y += h
    return p
  }
  const bank = (d) => T.MathUtils.clamp(tangent(d - 6).cross(tangent(d + 10)).y * 1.45, -0.69, 0.69)
  return { at, bank, tangent }
}

// Bake static groups by material. The course has hundreds of small details
// but only a handful of draw calls for trees, rocks, flags and railings.
export function batch(parent, group) {
  group.updateMatrixWorld(true)
  const bins = new Map()
  group.traverse((o) => {
    if (!o.isMesh) return
    const mat = o.material
    if (!bins.has(mat)) bins.set(mat, [])
    bins
      .get(mat)
      .push((o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld))
  })
  for (const [mat, parts] of bins) {
    const geo = mergeGeometries(parts)
    const m = mesh(parent, geo, mat)
    m.castShadow = m.receiveShadow = true
    parts.forEach((p) => p.dispose())
  }
}
function instancer(geometry) {
  const list = []
  return {
    add(p, x, y, z, color, turn = 0, tilt = 0) {
      const matrix = new T.Matrix4().compose(
        p,
        new T.Quaternion().setFromEuler(new T.Euler(tilt, turn, 0)),
        new T.Vector3(x, y, z)
      )
      list.push([matrix, new T.Color(color)])
    },
    build(scene) {
      if (!list.length) return
      const shapes = new T.InstancedMesh(geometry, paint(0xffffff), list.length)
      list.forEach(([m, c], i) => {
        shapes.setMatrixAt(i, m)
        shapes.setColorAt(i, c)
      })
      shapes.receiveShadow = shapes.castShadow = true
      scene.add(shapes)
    }
  }
}

function mountainRange(id, rand) {
  const geo = new T.BufferGeometry(),
    pos = [],
    colors = [],
    idx = []
  const color = new T.Color()
  const steps = 660,
    layers = 28
  const noise = new ImprovedNoise()
  const ridge = (a, k) => noise.noise(Math.cos(a) * k, Math.sin(a) * k, 0.27)
  for (let i = 0; i < steps; i++) {
    const a = (i * tau) / steps
    const top =
      44 + ridge(a, 6) * 38 + ridge(a, 13) * 27 + ridge(a, 38) * 16 + ridge(a, 95) * 7 + (id === 2 ? 47 : 0)
    for (let j = 0; j <= layers; j++) {
      const u = j / layers
      const radius =
        240 + u * 88 + ridge(a, 32) * 15 + noise.noise(Math.cos(a) * 48, Math.sin(a) * 48, u * 6) * 9
      pos.push(Math.cos(a) * radius, u * top - 4 + ridge(a, 80) * 3, Math.sin(a) * radius)
      color.set(
        id === 1
          ? j % 3
            ? 0xb94322
            : 0xd07643
          : u > 0.7 + rand() * 0.15
            ? 0xc3eeff
            : id === 0
              ? 0x3d867b
              : 0x435b91
      )
      color.multiplyScalar(0.7 + 0.5 * ridge(a, 33) + 0.12 * ridge(a, 155))
      colors.push(...color.toArray())
      if (j < layers) {
        const v = i * (layers + 1) + j,
          n = ((i + 1) % steps) * (layers + 1) + j
        idx.push(v, n, v + 1, v + 1, n, n + 1)
      }
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }))
}

export function buildCourse(scene, track, id, land, scenery) {
  let seed = 453 + id
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const { at, tangent } = track
  const crown = instancer(new T.IcosahedronGeometry(1, 1))
  const trunk = instancer(new T.CylinderGeometry(0.9, 1, 1, 8))
  const box = instancer(new T.BoxGeometry(1, 1, 1))
  const color = [0x916542, 0xa33d26, 0x485880][id]
  const grass = [0xffaf44, 0xffc97d, 0xb2eaff][id]
  scene.add(mountainRange(id, rand))
  const stacks = []
  const forms = scenery.map((obj) => {
    const bounds = new T.Box3().setFromObject(obj)
    const size = bounds.getSize(new T.Vector3())
    return { obj, height: size.y, width: Math.max(size.x, size.z) }
  })
  // Bound the nearest surface of each rock to keep the route clear on bends.
  const samples = Array.from({ length: 160 }, (_, i) => at((i * LAP) / 160))
  for (let i = 0; i < 49; i++) {
    const sign = i % 2 ? 1 : -1
    const near = i % 3 === 0
    const d = (i * LAP) / 49
    const { obj, width, height } = forms[i % forms.length]
    const p = at(d, sign * (near ? 32 + rand() * 10 : 53 + rand() * 34))
    const clearance = Math.min(...samples.map((q) => Math.hypot(q.x - p.x, q.z - p.z)))
    const radius = Math.min(clearance - 14, near ? 18 : 29 + rand() * 9)
    if (radius < 6) continue
    const h = Math.max(13, p.y * (near ? 0.64 : 0.96) + rand() * (near ? 18 : 44))
    const stack = obj.clone()
    stack.rotation.y = i * 2.677
    const extent = Math.min((1.8 * radius) / width, (1.7 * h) / height)
    stack.scale.set(extent, (h + 4) / height, extent)
    stack.position.copy(p)
    stack.position.y = h * 0.5 - 3
    // Keep a high-detail coastline without paying for far shadow casters.
    stack.traverse((o) => {
      if (o.isMesh) o.castShadow = near
    })
    scene.add(stack)
    stacks.push(stack)
  }
  // Place landmarks and waterfalls in fixed locations that can be revisited.
  const falls = []
  const torrent = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { now: { value: 0 } },
    vertexShader: `
     varying vec2 tex;
     uniform float now;
     void main(){
       tex=uv;
       vec3 p=position;
       p.xz*=1.+.09*sin(uv.x*44.+uv.y*5.+now*3.)+.12*sin(uv.y*17.+now*9.);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
    fragmentShader: `
     varying vec2 tex;
     uniform float now;
     void main(){
       float lines=sin(tex.s*112.+tex.t*2.)*sin(tex.s*43.+tex.t*6.+now*5.);
       float ripples=sin(tex.s*81.+tex.t*22.+now*14.);
       float spray=abs(lines)+.2*ripples+pow(1.-tex.t,3.);
       gl_FragColor=vec4(mix(vec3(.19,.73,.93),vec3(1.),smoothstep(.05,.96,spray)),.57+.37*abs(lines));
     }`
  })
  for (let i = 0; i < 10; i++) {
    const d = 26 + i * 96,
      side = i % 2 === 0 ? 1 : -1
    const obj = land.clone()
    const size = 20 + rand() * 12
    obj.position.copy(at(d, side * (size * 0.61 + 7), i % 3 === 0 ? 4 : -5))
    obj.rotation.y = Math.atan2(tangent(d).x, tangent(d).z) + i * 0.51
    obj.scale.setScalar(size)
    scene.add(obj)
    if (id === 0 && i % 2 === 0) {
      const p = at(d, side * (size * 0.61 + 7 - size * 0.39), -1)
      const stream = mesh(scene, new T.CylinderGeometry(1.6, 2.6, p.y, 10), torrent, p.x, p.y / 2, p.z)
      falls.push(stream)
      for (let n = 0; n < 10; n++) {
        const q = new T.Vector3(p.x + rand() * 6 - 3, rand() * 2, p.z + rand() * 6 - 3)
        crown.add(q, 2, 1.5, 2, 0xe5ffff)
      }
    }
  }
  // Sky bridges cross the route. The plane always has clearance below the span.
  for (const d of [127, 510, 818]) {
    const v = tangent(d)
    const turn = Math.atan2(-v.x, -v.z)
    const base = at(d)
    const span = at(d, 0, 13)
    box.add(span, 61, 2.2, 6, color, turn)
    for (let i = -10; i <= 10; i++)
      box.add(at(d, i * 2.95, 12.7), 2.88, 1.16, 6.5, i % 2 ? 0xf84526 : 0xf2efcc, turn)
    box.add(at(d, 0, 14.3), 62, 0.7, 6.4, grass, turn)
    for (const side of [-1, 1]) {
      const p = at(d, side * 18)
      p.y = (base.y + 13) / 2
      box.add(p, 6.5, base.y + 13, 6, color, turn)
      for (let j = 0; j < base.y + 13; j += 3) {
        const q = p.clone()
        q.y = j
        box.add(q, 6.98, 0.34, 6.5, 0x572e28, turn)
      }
      for (let edge of [-1, 1]) {
        const q = at(d, side * (18 + edge * 2.6))
        q.y = p.y
        box.add(q, 0.6, base.y + 13, 6.6, grass, turn)
      }
      for (let j = 0; j < 5; j++) {
        box.add(at(d, side * (11 + j), 10 + j * 0.6), 1.4, 1.5, 6, color, turn)
      }
    }
    for (let j = -8; j <= 8; j++) {
      box.add(at(d, j * 3, 16), 0.4, 3, 0.4, 0x52332a, turn)
    }
    box.add(at(d, 0, 17), 51, 0.32, 0.35, 0x52332a, turn)
  }
  const arch = new T.Group()
  batch(arch, hoop())
  const rings = []
  for (let i = 0; i < 24; i++) {
    const d = (LAP * i) / 24
    const ring = arch.clone()
    ring.position.copy(at(d))
    ring.lookAt(at(d + 1))
    ring.scale.setScalar(i % 6 === 0 ? 10.5 : 8.4)
    rings.push(ring)
    scene.add(ring)
    for (const side of [-1, 1]) {
      const p = at(d, side * 10)
      trunk.add(p, 0.19, 17, 0.19, 0xfffbda)
      p.y += 6
      trunk.add(p, 0.3, 4, 0.3, i % 6 ? 0xff4214 : 0x00f6ed)
      for (let band = 0; band < 3; band++) {
        const stripe = p.clone()
        stripe.y -= 3 + band * 2.35
        trunk.add(stripe, 0.23, 1.25, 0.23, i % 6 ? 0xf93814 : 0x0ab2e6)
      }
    }
  }
  // High contrast chequered start / finish gantry.
  const turn = Math.atan2(-tangent(0).x, -tangent(0).z)
  for (let j = -10; j <= 10; j++)
    for (let y = 0; y < 3; y++)
      box.add(at(0, j, 10 + y), 1, 0.99, 0.8, (j + y) % 2 ? 0xffffff : 0x142348, turn)
  const airships = []
  const hotAir = new T.Group()
  batch(hotAir, balloon())
  for (let i = 0; i < 8; i++) {
    const b = hotAir.clone()
    b.position.copy(at(i * 120 + 77, (i % 2 ? -1 : 1) * (17 + rand() * 24), 16 + rand() * 19))
    b.scale.setScalar(4 + rand() * 4)
    airships.push([b, b.position.y])
    scene.add(b)
  }
  for (const pool of [trunk, crown, box]) pool.build(scene)
  return (t, distance, quality) => {
    const eye = at(distance)
    for (const obj of stacks) obj.visible = obj.position.distanceToSquared(eye) < (quality ? 102400 : 72900)
    for (let i = 0; i < rings.length; i++) {
      const ahead = (i * 40 - distance + LAP * 3) % LAP
      rings[i].visible = ahead < 185 || ahead > LAP - 5
    }
    airships.forEach(([o, y], i) => {
      o.position.y = y + Math.sin(t * 0.56 + i) * 2
    })
    torrent.uniforms.now.value = t
    falls.forEach((o, i) => {
      o.scale.x = 1 + Math.sin(t * 4 + i) * 0.09
    })
  }
}

// Project the actual lap onto the XZ plane for the small navigation instrument.
export function routeMap(root, path, race) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.id = 'map'
  svg.setAttribute('viewBox', '-202 -202 404 404')
  svg.setAttribute('aria-hidden', 'true')
  const points = Array.from({ length: 128 }, (_, i) => path.at((LAP * i) / 128))
    .map((p) => p.x + ',' + p.z)
    .join(' ')
  const dots = ['#1fa9ff', '#ad62ff', '#ff4422']
  svg.innerHTML =
    '<polygon points="' +
    points +
    '" stroke="#081c48" stroke-width="27" fill="#05286380"/>' +
    '<polygon points="' +
    points +
    '" stroke="#d3f7ff" stroke-width="13" fill="none"/>' +
    '<path d="M0 131v40" stroke="#ffdc23" stroke-width="13"/>' +
    dots
      .map(
        (color, i) =>
          '<circle fill="' + color + '" stroke="#fff" stroke-width="5" r="' + (i === 2 ? 22 : 16) + '"/>'
      )
      .join('')
  root.append(svg)
  const markers = svg.querySelectorAll('circle')
  return () => {
    if (!svg.clientWidth) return
    ;[...race.rivals, race].forEach((r, i) => {
      const p = path.at(r.distance)
      markers[i].setAttribute('cx', p.x)
      markers[i].setAttribute('cy', p.z)
    })
  }
}
