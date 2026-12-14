import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

test('standalone artwork fits the web image budget including the race loading scene', () => {
  const images = fs
    .readdirSync('public', { recursive: true })
    .filter((f) => /\.(png|webp|jpe?g|svg|ico)$/.test(f))
  assert.ok(images.includes(path.join('static', 'sky', 'grid.webp')))
  const story = images.filter((f) => f.includes('sky/story/'))
  const extra = images.filter((f) => /\/(blaze-front|fox-front4|midnight-card|moon)\.webp$/.test(f))
  const total = (files) => files.reduce((n, f) => n + fs.statSync(path.join('public', f)).size, 0)
  assert.equal(story.length, 7)
  assert.ok(total(story) < 850000)
  assert.ok(total(extra) < 175000)
  assert.ok(images.every((f) => fs.statSync(path.join('public', f)).size < 240000))
  const bytes = images
    .filter((f) => !story.includes(f) && !extra.includes(f))
    .map((f) => fs.statSync(path.join('public', f)).size)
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
      assert.ok(
        (source.byteOffset || 0) + source.byteLength <= g.buffers[source.buffer].byteLength,
        name
      )
    }
  }
  assert.ok(bytes < 8600000, 'total texture bytes ' + bytes)
})

test('shorts stream from the start, one clip at a time, within the optional film budget', () => {
  const folder = 'public/static/sky/story'
  const files = fs.readdirSync(folder).filter((f) => f.endsWith('.mp4'))
  assert.equal(files.length, 7)
  let total = 0
  for (const f of files) {
    const bytes = fs.readFileSync(path.join(folder, f))
    assert.ok(bytes.indexOf('moov') > 0 && bytes.indexOf('moov') < bytes.indexOf('mdat'))
    assert.ok(bytes.length < 3800000)
    total += bytes.length
  }
  assert.ok(total < 18500000)
})
