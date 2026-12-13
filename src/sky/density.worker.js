import { bake } from './density.js'
const bytes = bake(64)
self.postMessage(bytes, [bytes.buffer])
