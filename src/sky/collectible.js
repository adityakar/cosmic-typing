import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mesh } from './effects.js'

export function pickup(scene) {
  const face = document.createElement('canvas')
  face.width = face.height = 192
  const c = face.getContext('2d')
  const gradient = c.createLinearGradient(0, 0, 0, 192)
  gradient.addColorStop(0, '#38ebff')
  gradient.addColorStop(0.46, '#008eef')
  gradient.addColorStop(1, '#663af8')
  c.fillStyle = gradient
  c.fillRect(0, 0, 192, 192)
  c.strokeStyle = '#ffeb72'
  c.lineWidth = 12
  c.strokeRect(10, 10, 172, 172)
  c.font = '700 148px Fredoka, sans-serif'
  c.textAlign = 'center'
  c.fillStyle = '#182477'
  c.fillText('?', 96, 158)
  c.fillStyle = '#fffbcb'
  c.fillText('?', 96, 148)
  const map = new T.CanvasTexture(face)
  map.colorSpace = T.SRGBColorSpace
  const cube = mesh(scene, new RoundedBoxGeometry(1, 1, 1, 3, 0.095), new T.MeshBasicMaterial({ map }))
  const ring = mesh(
    scene,
    new T.TorusGeometry(1, 0.046, 8, 54),
    new T.MeshBasicMaterial({ color: 0xffea5b })
  )
  return (r, d, path, camera, time, motion) => {
    cube.visible = ring.visible = r.pickupAhead
    if (!cube.visible) return
    const t = 1 - r.glide / (r.chasing ? 2.6 : r.glideLength)
    const ahead = motion ? 28 * (1 - t) : 9
    cube.position.copy(path.at(d + ahead, 0, 1.2 + (motion ? 0.22 * Math.sin(time * 5) : 0)))
    cube.scale.setScalar(1.45 + 1.45 * (1 - t))
    cube.lookAt(camera.position)
    cube.rotateY(motion ? Math.sin(t * 7) * 0.56 : 0)
    cube.rotateZ(motion ? Math.sin(t * 5) * 0.24 : 0)
    ring.position.copy(cube.position)
    ring.lookAt(camera.position)
    ring.scale.setScalar(cube.scale.x * 0.93)
  }
}
