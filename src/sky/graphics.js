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

// Render once behind the briefing with the real camera, shadow, mirror and
// post targets. The start-line frustum misses much of the opening orbit.
// This must not advance race state, effects, the replay tape or quality samples.
export function warmScene(scene, render) {
  const hidden = [],
    culled = []
  scene.traverse((obj) => {
    if (!obj.visible) {
      hidden.push(obj)
      obj.visible = true
    }
    if (obj.geometry && obj.frustumCulled) {
      culled.push(obj)
      obj.frustumCulled = false
    }
  })
  try {
    render()
  } finally {
    for (const obj of hidden) obj.visible = false
    for (const obj of culled) obj.frustumCulled = true
  }
}

// Don't let one busy camera turn change pipelines. If supersampling fails,
// keep the screen-space lighting and don't repeat that resize this race.
export function adjustQuality(state, fps) {
  state.good = fps > 57 ? state.good + 1 : 0
  // On a warm phone, try smaller buffers before disabling the mirror
  // and shadows. Switching off shadows changes the shaders for the scene.
  const pixels = Math.min(state.pixels ?? standardPixels, state.trim || standardPixels)
  const canTrim = state.touch && state.quality === 1 && pixels > 850000
  let threshold = state.touch ? 29 : 42
  if (state.quality === 2) threshold = state.touch ? 55 : 51
  else if (canTrim) threshold = state.trim ? 47 : 53
  state.slow = fps < threshold ? (state.slow ?? 0) + 1 : 0
  if (state.slow >= 2 && state.quality > 0) {
    state.slow = 0
    state.reduced = true
    if (state.quality === 2) state.quality = state.ceiling = 1
    else if (state.post) state.post = false
    else if (canTrim) {
      state.trim = pixels > 1350000 ? 1350000 : 850000
      state.ceiling = 1
    } else {
      state.quality = 0
      state.ceiling = 0
    }
  }
  // Give phones a stretch of actual flight before raising detail.
  if (state.good >= (state.touch ? 6 : 4) && state.quality < state.ceiling) {
    state.quality++
    state.good = 0
  }
}

// Browsers suspend animation frames in a background tab. Never keep a
// cancelled world alive waiting for the player to come back.
export function nextPaint(signal, host = window) {
  if (signal.aborted || host.document?.hidden) return Promise.resolve(false)
  return new Promise((resolve) => {
    const raf = host.requestAnimationFrame(() => finish(true))
    const timer = setTimeout(cancel, 250)
    function cancel() {
      finish(false)
    }
    function finish(painted) {
      host.cancelAnimationFrame(raf)
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      resolve(painted)
    }
    signal.addEventListener('abort', cancel, { once: true })
  })
}

const standardPixels = 1900000
const maxPixels = 4100000
// Use the median to ignore one compilation spike. Leave room in a 60 Hz
// frame for the browser, controls, and the busier sections of the course.
export function autoPixels(samples, tested) {
  if (samples.length !== 3) return Math.min(standardPixels, tested)
  const median = [...samples].sort((a, b) => a - b)[1]
  return Math.min(tested, Math.max(standardPixels, Math.floor((tested * 13) / median)))
}

// Null selects the standard tier. Verify an intermediate buffer once:
// CPU work and shadow costs do not fall in proportion to the pixel count.
export async function preflightBudget(tested, sample) {
  let times = await sample()
  const target = autoPixels(times, tested)
  if (target < tested) {
    if (target <= standardPixels) return null
    times = await sample(target)
  }
  return times.length === 3 && times.filter((ms) => ms <= 16).length >= 2 ? target : null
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
  const state = {
    quality,
    post: false,
    good: 0,
    slow: 0,
    ceiling: 2,
    touch: matchMedia('(pointer:coarse)').matches,
    trim: 0,
    reduced: false
  }
  let previousSize,
    pixelLimit = maxPixels
  const resize = (redraw = true) => {
    const w = root.clientWidth,
      h = root.clientHeight
    if (!w || !h) return
    const size = [w, h, devicePixelRatio, quality, pixelLimit, state.trim].join('/')
    if (previousSize === size) return
    previousSize = size
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const ratio = Math.min(
      devicePixelRatio,
      Math.sqrt([850000, state.trim || standardPixels, pixelLimit][quality] / (w * h))
    )
    renderer.setDrawingBufferSize(w, h, ratio)
    state.pixels = canvas.width * canvas.height
    renderer.shadowMap.enabled = quality > 0
    renderer.shadowMap.type = T.PCFShadowMap
    if (redraw && canvas.isConnected) repaint?.()
  }
  function measure(dt) {
    if (!auto || dt <= 0) return
    sampleTime += Math.min(0.25, dt)
    frames++
    if (sampleTime < 2.4) return
    const fps = frames / sampleTime
    const before = quality,
      trimmed = state.trim
    adjustQuality(state, fps)
    quality = state.quality
    if (quality !== before || trimmed !== state.trim) resize(false)
    frames = sampleTime = 0
  }
  const observer = new ResizeObserver(() => resize())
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
    // A Three.js PassNode and the water mirror update once per browser
    // frame. Rendering repeatedly in one tick would only time the final quad.
    async prepare(render, signal) {
      const queue = renderer.backend.device?.queue
      const trial = auto && state.post
      if (trial) {
        state.quality = quality = 2
        resize()
      }
      const tested = canvas.width * canvas.height
      render(true)
      if (!queue) return
      await queue.onSubmittedWorkDone()
      if (!trial || signal.aborted) return
      const target = await preflightBudget(tested, async (limit) => {
        if (limit) {
          pixelLimit = limit
          resize()
        }
        const samples = []
        for (let i = 0; i < 3; i++) {
          if (!(await nextPaint(signal))) break
          const start = performance.now()
          render(false)
          await queue.onSubmittedWorkDone()
          samples.push(performance.now() - start)
        }
        return samples
      })
      if (signal.aborted) return
      if (!target) {
        state.ceiling = state.quality = quality = 1
        resize()
      } else {
        // A later fullscreen request should not jump to an untested resolution.
        pixelLimit = Math.max(standardPixels, target)
      }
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
