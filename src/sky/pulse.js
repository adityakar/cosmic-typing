// The menu is live beneath the aperture. Only the moving rim samples the
// sunrise artwork. No capture of the DOM or persistent animation loop.
const fragment = `#version 300 es
precision highp float;
uniform sampler2D sky;
uniform vec2 size, origin;
uniform vec4 crop;
uniform float radius, band;
out vec4 pixel;
void main(){
  vec2 pos = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 delta = pos - origin;
  float d = length(delta);
  float t = (d-radius)/band;
  if(abs(t)>1.) discard;
  vec2 dir = delta / max(1.,d);
  float lens = 1. - smoothstep(0.,1.,abs(t));
  float crest = exp(-100.*t*t);
  vec2 uv = (pos - crop.xy - dir*band*lens*(0.29+0.62*t))/crop.zw;
  vec2 prism = dir*band*lens*0.056/crop.zw;
  vec3 c = vec3(texture(sky,uv+prism).r,texture(sky,uv).g,texture(sky,uv-prism).b);
  c += lens * mix(vec3(.36,.13,.30),vec3(.04,.36,.56),smoothstep(-.58,.58,t));
  c += crest * vec3(.54,.58,.58);
  pixel = vec4(c, lens * smoothstep(-1.,-.18,t));
}`

function refraction(canvas, photo) {
  if (!photo.naturalWidth || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2) return
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: false,
    depth: false,
    antialias: false
  })
  if (!gl) return
  const program = gl.createProgram()
  function shader(type, src) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(program, s)
    gl.deleteShader(s)
  }
  shader(
    gl.VERTEX_SHADER,
    `#version 300 es
    void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`
  )
  shader(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  const loc = (name) => gl.getUniformLocation(program, name)
  const radius = loc('radius')
  const image = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, image)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo)
  let ratio
  return {
    resize(w, h, x, y, band) {
      ratio = Math.min(devicePixelRatio, Math.sqrt(1400000 / (w * h)))
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(loc('size'), canvas.width, canvas.height)
      gl.uniform2f(loc('origin'), x * ratio, y * ratio)
      gl.uniform1f(loc('band'), band * ratio)
      const box = photo.getBoundingClientRect()
      const scale = Math.max(box.width / photo.naturalWidth, box.height / photo.naturalHeight)
      const width = photo.naturalWidth * scale,
        height = photo.naturalHeight * scale
      const [u, v] = getComputedStyle(photo)
        .objectPosition.split(' ')
        .map((s) => parseFloat(s) / 100)
      gl.uniform4f(
        loc('crop'),
        (box.x + (box.width - width) * u) * ratio,
        (box.y + (box.height - height) * v) * ratio,
        width * ratio,
        height * ratio
      )
    },
    dispose() {
      gl.deleteTexture(image)
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
    draw(r) {
      gl.uniform1f(radius, r * ratio)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }
}

export function pulse(stage, lens, finish) {
  const canvas = document.createElement('canvas')
  canvas.id = 'wavefront'
  let optics,
    extent,
    band,
    frame,
    timer,
    ended = false
  const fade = stage.style
  function resize() {
    const { width: w, height: h } = stage.getBoundingClientRect()
    const rect = lens.getBoundingClientRect()
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2
    band = Math.min(w, h) * 0.22
    extent = Math.hypot(Math.max(w - x, x), Math.max(h - y, y)) + band
    fade.setProperty('--center', x + 'px ' + y + 'px')
    optics?.resize(w, h, x, y, band)
  }
  function done() {
    if (ended) return
    ended = true
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    window.removeEventListener('resize', resize)
    canvas.remove()
    optics?.dispose()
    finish()
  }
  timer = setTimeout(done, 1280)
  try {
    optics = refraction(canvas, stage.querySelector('#sunrise'))
    if (optics) document.body.append(canvas)
  } catch {
    optics = null
  }
  resize()
  window.addEventListener('resize', resize)
  stage.classList.add('revealing')
  const start = performance.now()
  function draw(now) {
    const t = Math.max(0, (now - start) / 940)
    if (t >= 1) return done()
    const r = extent * (1 - Math.pow(1 - t, 1.55))
    fade.setProperty('--radius', r + 'px')
    optics?.draw(r)
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
}
