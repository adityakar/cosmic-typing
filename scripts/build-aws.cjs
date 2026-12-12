#!/usr/bin/env node

/**
 * Build script for AWS S3 + CloudFront deployment
 *
 * This script creates a static-only build without Cloudflare Workers,
 * suitable for deploying to AWS S3 with CloudFront CDN.
 *
 * The Cloudflare build uses Hono + Vite to create a Worker bundle,
 * but for AWS we need pure static files served directly.
 */

const fs = require('fs')
const path = require('path')

const distDir = path.join(__dirname, '..', 'dist-aws')
const publicDir = path.join(__dirname, '..', 'public')

console.log('Building for AWS S3 + CloudFront...\n')

// Clean dist-aws directory
if (fs.existsSync(distDir)) {
  fs.rmSync(distDir, { recursive: true })
}
fs.mkdirSync(distDir, { recursive: true })

// Share both game pages and the client bundle with the Cloudflare build.
fs.cpSync(path.join(__dirname, '..', 'dist', 'static'), path.join(distDir, 'static'), { recursive: true })
for (const name of fs.readdirSync(publicDir)) {
  if (name !== 'static')
    fs.cpSync(path.join(publicDir, name), path.join(distDir, name), { recursive: true })
}
fs.mkdirSync(path.join(distDir, 'classic'))
fs.copyFileSync(path.join(__dirname, '../src/classic.html'), path.join(distDir, 'classic/index.html'))
fs.copyFileSync(path.join(__dirname, '../src/sky.html'), path.join(distDir, 'index.html'))

// Create a simple 404.html that redirects to index (for SPA-like behavior)
const notFoundHtml = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta http-equiv="refresh" content="0;url=/">
    <title>Redirecting...</title>
</head>
<body>
    <p>Redirecting to <a href="/">Cosmic Typing</a>...</p>
</body>
</html>`

fs.writeFileSync(path.join(distDir, '404.html'), notFoundHtml)
console.log('  Created: 404.html')

// Calculate total size
function getDirSize(dir) {
  let size = 0
  const files = fs.readdirSync(dir)
  for (const file of files) {
    const filePath = path.join(dir, file)
    const stat = fs.statSync(filePath)
    if (stat.isDirectory()) {
      size += getDirSize(filePath)
    } else {
      size += stat.size
    }
  }
  return size
}

const totalSize = getDirSize(distDir)
const sizeKB = (totalSize / 1024).toFixed(2)
const sizeMB = (totalSize / 1024 / 1024).toFixed(2)

console.log('\n✅ AWS build complete!')
console.log(`   Output: dist-aws/`)
console.log(`   Size: ${sizeKB} KB (${sizeMB} MB)`)
console.log('\nTo deploy to S3:')
console.log('   aws s3 sync dist-aws/ s3://YOUR_BUCKET_NAME --delete')
