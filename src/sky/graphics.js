import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { preparePlane } from './airframe.js'

export function release(scene) {
  const resources = new Set()
  scene.traverse((o) => {
    if (o.isInstancedMesh) resources.add(o)
    if (o.shadow) resources.add(o.shadow)
    if (o.geometry) resources.add(o.geometry)
    if (!o.material) return
    for (const mat of [o.material].flat()) {
      resources.add(mat)
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value)
    }
  })
  for (const item of resources) item.dispose()
}
export async function loadAsset(request) {
  try {
    return await request()
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    await new Promise((resolve) => setTimeout(resolve, 250))
    return request()
  }
}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export async function model(name) {
  const bytes = await loadAsset(async () => {
    const response = await fetch('/static/sky/' + name + '.glb')
    if (!response.ok) throw new Error('Could not load ' + name + ' (' + response.status + ')')
    return response.arrayBuffer()
  })
  const { scene } = await loader.parseAsync(bytes, '/static/sky/')
  const group = new T.Group()
  const center = new T.Box3().setFromObject(scene).getCenter(new T.Vector3())
  scene.position.sub(center)
  scene.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true
  })
  group.add(scene)
  return group
}

export async function aircraft(key, paint = 0) {
  const obj = await model(key)
  if (key === 'blaze') {
    const hot = new T.MeshBasicMaterial({ color: new T.Color(2.6, 0.56, 0.06) })
    const core = new T.MeshBasicMaterial({ color: new T.Color(2.8, 1.9, 0.46) })
    const ring = new T.TorusGeometry(0.036, 0.007, 6, 24)
    const center = new T.SphereGeometry(0.021, 12, 8)
    for (const sign of [-1, 1]) {
      const edge = new T.Mesh(ring, hot)
      edge.position.set(-0.035, -0.015, sign * 0.189)
      edge.rotation.y = Math.PI / 2
      edge.add(new T.Mesh(center, core))
      obj.add(edge)
    }
  }
  const spin = key === 'luna' || key === 'blaze' ? null : preparePlane(obj, paint, key)
  return { obj, spin }
}

// Reflect the actual light and geometry surrounding the start line or hangar.
export function environment(renderer, scene, position, quality) {
  const target = new T.CubeRenderTarget(quality > 1 ? 256 : 128, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter
  })
  const camera = new T.CubeCamera(0.5, 900, target)
  camera.position.copy(position)
  camera.update(renderer, scene)
  scene.environment = target.texture
  return target
}

// Auto can turn off the full screen passes for the rest of this race without
// sacrificing shadows or the planar mirror. Raise detail only after 4 good windows.
export function adjustQuality(state, fps) {
  state.good = fps > 57 ? state.good + 1 : 0
  if (fps < 42) {
    if (state.post) state.post = false
    else state.quality = Math.max(0, state.quality - 1)
  }
  if (state.good >= 4 && state.quality < 2) {
    state.quality++
    state.good = 0
  }
}

export async function viewport(root, scene, camera, setting, onLost) {
  const auto = setting === 'auto'
  let quality = auto ? 1 : ['low', 'high', 'ultra'].indexOf(setting)
  if (quality < 0) quality = 1
  const renderer = new T.WebGPURenderer({
    forceWebGL: new URLSearchParams(location.search).has('webgl'),
    antialias: quality !== 0,
    alpha: false,
    powerPreference: 'high-performance'
  })
  await renderer.init()
  const canvas = renderer.domElement
  canvas.dataset.renderer = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'
  renderer.onDeviceLost = () => onLost()
  canvas.setAttribute('aria-hidden', 'true')
  canvas.addEventListener('webglcontextlost', onLost, { once: true })
  let sampleTime = 0,
    frames = 0,
    repaint
  const state = { quality, post: false, good: 0 }
  const resize = () => {
    const w = root.clientWidth,
      h = root.clientHeight
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const ratio = Math.min(devicePixelRatio, Math.sqrt([850000, 1900000, 4100000][quality] / (w * h)))
    renderer.setDrawingBufferSize(w, h, ratio)
    renderer.shadowMap.enabled = quality > 0
    renderer.shadowMap.type = T.PCFShadowMap
    if (canvas.isConnected) repaint?.()
  }
  function measure(dt) {
    if (!auto || dt <= 0) return
    sampleTime += Math.min(0.25, dt)
    frames++
    if (sampleTime < 2.4) return
    const fps = frames / sampleTime
    const before = quality
    adjustQuality(state, fps)
    quality = state.quality
    if (quality !== before) resize()
    frames = sampleTime = 0
  }
  const observer = new ResizeObserver(resize)
  resize()
  observer.observe(root)
  root.prepend(canvas)
  return {
    renderer,
    state,
    onResize(fn) {
      repaint = fn
    },
    get quality() {
      return quality
    },
    measure,
    dispose() {
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.remove()
      release(scene)
      renderer.dispose()
      renderer.onDeviceLost = () => {}
    }
  }
}
