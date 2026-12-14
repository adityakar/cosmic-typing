import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { AudioTrack } from '../src/sky/sound.js'

// Check the shipped Tripo mesh in the coordinates used for lift-off,
// rather than just the bounds of the thumbnail.
test('Blue Bolt has matched wing sections, a separate tail and centred pilot', async () => {
  const b = fs.readFileSync('public/static/sky/pip.glb')
  const end = 20 + b.readUInt32LE(12)
  const g = JSON.parse(b.toString('utf8', 20, end))
  const positions = g.accessors[g.meshes[0].primitives[0].attributes.POSITION]
  const x = g.bufferViews[positions.bufferView].extensions.EXT_meshopt_compression
  await MeshoptDecoder.ready
  const data = new Uint8Array(x.count * x.byteStride)
  MeshoptDecoder.decodeGltfBuffer(
    data,
    x.count,
    x.byteStride,
    b.subarray(end + 8 + x.byteOffset, end + 8 + x.byteOffset + x.byteLength),
    x.mode,
    x.filter
  )
  const points = new Float32Array(data.buffer)
  const bins = Array.from({ length: 12 }, () => [Infinity, -Infinity])
  let port = 0,
    starboard = 0
  for (let j = 0; j < points.length; j += 3) {
    const [nose, up, z] = points.subarray(j, j + 3)
    if (up > 0.63) assert.ok(Math.abs(z) < 0.21)
    if (nose < -0.36 && Math.abs(z) > 0.18) z < 0 ? port++ : starboard++
    if (nose < -0.24 && nose > -0.3) assert.ok(Math.abs(z) < 0.14)
    const i = Math.floor(Math.abs(z) * 20)
    if (i >= bins.length || nose < -0.17 || up > 0.38 || up < 0.2) continue
    bins[i][0] = Math.min(z, bins[i][0])
    bins[i][1] = Math.max(z, bins[i][1])
  }
  assert.ok(port > 10 && starboard > 10)
  for (const [left, right] of bins) {
    assert.ok(left < 0 && right > 0 && Math.abs(left + right) < 0.015)
  }
  assert.ok(Math.abs(positions.min[1]) < 0.002 && Math.abs(positions.max[1] * 2.05 - 1.66) < 0.005)
})

test('replays only resume the selected score, honour mute and leave dialogue playing', () => {
  const a = new AudioTrack()
  const played = []
  a.play = (track, loop) => {
    played.push([track, loop])
    a.clips[track] = {
      paused: false,
      pause() {
        this.paused = true
      }
    }
  }
  a.enabled = true
  a.prefs = { music: 0.75 }
  a.reprise('aurora')
  a.reprise('aurora')
  assert.deepEqual(played, [['aurora', true]])
  a.endReprise()
  assert.equal(a.track, '')
  a.enabled = false
  a.reprise('sunset')
  assert.equal(played.length, 1)
  a.enabled = true
  a.prefs.music = 0
  a.reprise('soar')
  assert.equal(played.length, 1)
})
