import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

test('standalone artwork fits the web image budget including the race loading scene', () => {
  const images = fs
    .readdirSync('public', { recursive: true })
    .filter((f) => /\.(png|webp|jpe?g|svg|ico)$/.test(f))
  assert.ok(images.includes(path.join('static', 'sky', 'grid.webp')))
  const bytes = images.map((f) => fs.statSync(path.join('public', f)).size)
  assert.ok(Math.max(...bytes) < 240000)
  assert.ok(bytes.reduce((a, b) => a + b, 0) < 1100000)
})

test('model textures and compressed mesh streams fit in their buffers and transfer budget', () => {
  const dir = 'public/static/sky'
  let bytes = 0
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.glb'))) {
    const b = fs.readFileSync(path.join(dir, name))
    assert.equal(b.readUInt32LE(8), b.length, name)
    const end = 20 + b.readUInt32LE(12)
    const g = JSON.parse(b.subarray(20, end))
    const bin = b.subarray(end + 8)
    assert.equal(b.readUInt32LE(end), bin.length)
    for (const img of g.images) {
      const view = g.bufferViews[img.bufferView]
      assert.equal(bin.readUInt16BE(view.byteOffset), 0xffd8)
      assert.equal(bin.readUInt16BE(view.byteOffset + view.byteLength - 2), 0xffd9)
      bytes += view.byteLength
    }
    for (const view of g.bufferViews) {
      const source = view.extensions?.EXT_meshopt_compression ?? view
      assert.ok((source.byteOffset || 0) + source.byteLength <= g.buffers[source.buffer].byteLength, name)
    }
  }
  assert.ok(bytes < 8600000, 'total texture bytes ' + bytes)
})
