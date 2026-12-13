import * as T from 'three'
import { mesh, star } from './effects.js'

const tau = Math.PI * 2
const clamp = (v) => Math.min(1, Math.max(0, v))
const flat = (color) => new T.MeshBasicMaterial({ color, toneMapped: false })
const colors = {
  gust: 0x7bffeb,
  cyclone: 0xef62ff,
  freeze: 0x83edff,
  rocket: 0xff752f,
  absorb: 0x49efff,
  decoy: 0xffcb27
}

// Keep the center of the shell clear. Its cells illuminate as a wave sweeps
// from nose to tail, then light up together when it absorbs a hit.
function canopy(plane) {
  const uniforms = { clock: { value: 0 }, contact: { value: 0 }, ice: { value: 0 } }
  const glass = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
   varying vec3 viewNormal,viewPos,local;
   void main(){
     vec4 p=modelViewMatrix*vec4(position,1.);
     viewNormal=normalize(normalMatrix*normal);
     viewPos=-p.xyz;
     local=normal;
     gl_Position=projectionMatrix*p;
   }`,
    fragmentShader: `
    uniform float clock,contact,ice;
    varying vec3 viewNormal,viewPos,local;
    float hex(vec2 p){
      vec2 s=vec2(1.,1.73205);
      vec2 a=mod(p,s)-.5*s;
      vec2 b=mod(p+.5*s,s)-.5*s;
      vec2 q=abs(dot(a,a)<dot(b,b)?a:b);
      float edge=max(dot(q,vec2(.5,.866025)),q.x);
      return smoothstep(.46-fwidth(edge),.49,edge);
    }
    void main(){
      float rim=pow(1.-max(0.,dot(normalize(viewNormal),normalize(viewPos))),1.7);
      float sweep=pow(.5+.5*cos(local.x*6.+clock*3.),10.);
      float grid=hex(local.zy*5.6);
      float band=smoothstep(.36,.95,rim);
      float intensity=.12+.66*rim+grid*(.19+.42*sweep)+.13*sweep;
      vec3 blue=mix(vec3(.01,.47,1.),vec3(.15,1.,.95),sweep);
      vec3 c=mix(blue,vec3(.76,.94,1.),ice);
      c+=vec3(.55,.86,1.)*(band+.31*grid+contact);
      gl_FragColor=vec4(c,min(.96,intensity+.33*contact));
    }`
  })
  const bubble = mesh(plane, new T.SphereGeometry(0.745, 48, 32), glass)
  bubble.visible = false
  return (racer, clock, flash) => {
    bubble.visible = !!(racer.shield || racer.freeze || flash > 0)
    if (!bubble.visible) return
    uniforms.clock.value = clock
    uniforms.contact.value = flash
    uniforms.ice.value = racer.freeze ? 1 : 0
    bubble.scale.set(0.9, 0.62, 1).multiplyScalar(1 + flash * 0.12)
  }
}

function thrusters(plane) {
  const jets = new T.Group()
  plane.add(jets)
  jets.visible = false
  const plume = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { clock: { value: 0 }, spectrum: { value: 0 } },
    vertexShader: `
     uniform float clock;
     varying vec2 tex;
     void main(){
       tex=uv;
       vec3 p=position;
       p.xz*=1.+.12*uv.y*sin(25.*uv.x+8.*uv.y+clock*25.);
       p.y+=uv.y*.09*sin(clock*38.+uv.x*12.566);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
    fragmentShader: `
     varying vec2 tex;
     uniform float clock,spectrum;
     void main(){
       float heat=tex.y+.055*sin(tex.x*31.4+tex.y*11.-clock*27.);
       vec3 hot=mix(vec3(1.,1.,.9),vec3(1.,.84,.04),smoothstep(.08,.42,heat));
       hot=mix(hot,vec3(1.,.18,.01),smoothstep(.35,.85,heat));
       vec3 comet=mix(vec3(.78,1.,1.),vec3(.01,.81,1.),smoothstep(.07,.32,heat));
       gl_FragColor=vec4(mix(hot,comet,spectrum),1.-smoothstep(.52,1.,heat));
     }`
  })
  for (const sign of [-1, 1]) {
    const jet = mesh(
      jets,
      new T.CylinderGeometry(0.004, 0.085, 0.74, 20, 12, true),
      plume,
      -0.55,
      -0.065,
      0.185 * sign
    )
    jet.rotation.z = Math.PI / 2
    jet.rotation.y = 0.1 * sign
    const rim = mesh(
      jets,
      new T.TorusGeometry(0.083, 0.015, 8, 24),
      flat(0xffec99),
      -0.19,
      -0.065,
      0.185 * sign
    )
    rim.rotation.y = Math.PI / 2
  }
  return (active, time, comet) => {
    jets.visible = !!active
    plume.uniforms.clock.value = time
    plume.uniforms.spectrum.value = comet ? 1 : 0
  }
}

// One bounded buffer per scene. GPU-facing quads draw soft smoke, sparks,
// and four-point glints, including on devices with small GL point-size limits.
function motes(scene) {
  const count = 520
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  const centers = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  const styles = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  const colors = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  geo.setAttribute('centerPos', centers)
  geo.setAttribute('style', styles)
  geo.setAttribute('tint', colors)
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    vertexShader: `
     attribute vec3 centerPos,tint,style;
     varying vec3 rgb;
     varying vec2 tex;
     varying float alpha,kind;
     void main(){
       vec4 p=viewMatrix*vec4(centerPos,1.);
       p.xy+=position.xy*style.x;
       gl_Position=projectionMatrix*p;
       tex=uv*2.-1.;
       alpha=style.y;
       kind=style.z;
       rgb=tint;
     }`,
    fragmentShader: `
     varying vec3 rgb; varying vec2 tex; varying float alpha,kind;
     void main(){
       float r=length(tex);
       vec2 q=abs(tex);
       float sparkle=1.-smoothstep(.05,.14,q.x*q.y+.1*r);
       float glow=1.-smoothstep(.0,1.,r);
       float strength=kind<.5?glow:kind<1.5?glow*glow:sparkle;
       gl_FragColor=vec4(mix(rgb,vec3(1.),.55*glow*glow),strength*alpha);
     }`
  })
  const pool = mesh(scene, geo, material)
  pool.frustumCulled = false
  let n = 0
  const color = new T.Color()
  return {
    add(p, size, tint, opacity = 1, type = 1) {
      if (n >= count || opacity <= 0) return
      centers.setXYZ(n, p.x, p.y, p.z)
      color.set(tint).convertLinearToSRGB()
      colors.setXYZ(n, color.r, color.g, color.b)
      styles.setXYZ(n, size, opacity, type)
      n++
    },
    flush() {
      pool.visible = n > 0
      geo.instanceCount = n
      centers.needsUpdate = styles.needsUpdate = colors.needsUpdate = true
      n = 0
    }
  }
}

function firework(scene) {
  const sprite = new T.Group()

  const red = new T.MeshStandardMaterial({ color: 0xff1536, emissive: 0x5a1117, roughness: 0.26 })
  const body = mesh(sprite, new T.SphereGeometry(0.42, 20, 16), flat(0xfff8cf))
  body.scale.y = 1.7
  const cap = mesh(sprite, new T.SphereGeometry(0.43, 20, 12, 0, tau, 0, Math.PI / 2), red, 0, 0.17)
  cap.scale.y = 1.58
  for (const side of [-1, 1]) {
    const fin = mesh(sprite, new T.SphereGeometry(0.21, 12, 8), red, side * 0.44, -0.4)
    fin.scale.y = 2.2
    fin.rotation.z = side * 0.61
  }
  const gem = star()
  gem.scale.set(0.29, 0.29, 0.32)
  gem.position.set(0, -0.1, 0.41)
  sprite.add(gem)
  const flare = mesh(sprite, new T.ConeGeometry(0.23, 0.86, 14), flat(0xff8b00), 0, -0.91)
  flare.rotation.z = Math.PI
  const core = mesh(sprite, new T.ConeGeometry(0.125, 0.61, 12), flat(0xffff88), 0, -0.82, 0.12)
  core.rotation.z = Math.PI
  scene.add(sprite)
  sprite.visible = false
  return sprite
}

export function powerEffects(scene, camera, race, plane, others, motion) {
  const puffs = motes(scene)
  const bodies = [plane, ...others.map((r) => r.obj)]
  const units = race.racers.map((r, i) => ({
    state: r,
    obj: bodies[i],
    cover: canopy(bodies[i]),
    jets: thrusters(bodies[i]),
    spark: firework(scene),
    flash: -10,
    flare: -10,
    hit: -10,
    color: colors.rocket,
    shot: null,
    trail: [],
    smoke: [[], []]
  }))
  const byKey = (key) => units.find((u) => u.state.key === key)
  const v = new T.Vector3()
  let now = 0
  function react(name, data) {
    if (name === 'flares') byKey(data).flare = now
    if (!['impact', 'absorb', 'decoy'].includes(name)) return
    const u = byKey(data.target)
    u.hit = now
    u.color = colors[name] ?? colors[data.kind]
    if (name === 'absorb') u.flash = now
    if (name === 'decoy') u.flare = now
  }
  function plume(u) {
    const { obj, state } = u
    const comet = state.shield > 0
    u.jets(state.boost, motion ? now : 0, comet)
    if (!obj.visible || !motion) return
    obj.updateMatrixWorld()
    for (let k = 0; k < 2; k++) {
      const line = u.smoke[k]
      if (state.boost) {
        v.set(-0.57, -0.065, (k ? 1 : -1) * 0.21).applyMatrix4(obj.matrixWorld)
        puffs.add(v, 1.9, comet ? 0x15e8ff : 0xff7005, 0.86)
        if (!line.length || now - line[0].born > 0.016)
          line.unshift({ born: now, p: v.clone(), phase: now * 23 + k })
      }
      while (line.length && now - line.at(-1).born > 0.47) line.pop()
      line.forEach(({ born, p, phase }) => {
        const age = (now - born) / 0.47
        v.copy(p)
        v.y += age * (0.33 + 0.19 * Math.sin(phase))
        v.x += age * 0.35 * Math.cos(phase)
        puffs.add(
          v,
          0.39 + age * 1.53,
          age < 0.09 ? (comet ? 0x72ffff : 0xffd650) : 0xe3edf5,
          (1 - age) ** 1.7 * 0.83,
          0
        )
      })
    }
  }
  function launch(u) {
    const shot = race.shots.find((s) => s.target === u.state.key)
    u.spark.visible = !!shot
    if (!u.spark.visible) {
      u.trail.length = 0
      return
    }
    if (!motion) {
      u.spark.position.set(0, 1.85, 0).applyQuaternion(camera.quaternion).add(u.obj.position)
      u.spark.quaternion.copy(camera.quaternion)
      u.spark.scale.setScalar(0.64)
      return
    }
    const progress = clamp(1 - shot.left / shot.duration)
    const from = byKey(shot.source).obj.position
    const to = u.obj.position
    const arc = Math.sin(progress * Math.PI)
    v.lerpVectors(from, to, progress)
    // Swing the star into the chase camera for the final warning.
    if (u.state === race) {
      const side = byKey(shot.source).state.lane < 0 ? -1 : 1
      v.set(side * (1 - progress) * Math.min(6, camera.aspect * 3), 1.6 * arc, 2.7 * (1 - progress))
        .applyQuaternion(camera.quaternion)
        .add(to)
    } else {
      v.add(
        new T.Vector3(
          (u.state.lane > 0 ? 1 : -1) * arc * Math.min(3.8, camera.aspect * 3),
          1.7 * arc,
          0
        ).applyQuaternion(camera.quaternion)
      )
    }
    u.spark.position.copy(v)
    u.spark.quaternion.copy(camera.quaternion)
    const direction = u.state === race ? Math.sign(byKey(shot.source).state.lane) : Math.sign(u.state.lane)
    u.spark.rotateZ(direction * (progress * 1.9 - 1.05))
    u.spark.scale.setScalar((0.82 + 0.22 * arc) * Math.min(1, camera.aspect * 1.5))
    puffs.add(v, 2.9, 0xff661d, 0.58)
    if (u.shot !== shot) {
      u.trail.length = 0
      u.shot = shot
    }
    if (!u.trail.length || now - u.trail[0].born > 0.012) u.trail.unshift({ p: v.clone(), born: now })
    while (u.trail.length && now - u.trail.at(-1).born > 0.44) u.trail.pop()
    for (const { born, p } of u.trail) {
      const t = (now - born) / 0.44
      puffs.add(p, 1.1 * (1 - t) + 0.22, t < 0.4 ? 0xffed48 : 0xff5624, 1 - t, t > 0.6 ? 2 : 0)
    }
  }
  function splash(u) {
    if (!u.obj.visible) return
    if (!motion) {
      if (now - u.hit < 0.65 || now - u.flare < 0.7) {
        for (const sign of [-1, 1])
          puffs.add(
            v
              .set(sign * 1.6, 1.2, 0)
              .applyQuaternion(camera.quaternion)
              .add(u.obj.position),
            1.35,
            u.color,
            1,
            2
          )
      }
      return
    }
    const age = (now - u.hit) / 0.88
    if (age < 1) {
      const radius = 1 + 4.8 * age
      for (let i = 0; i < 32; i++) {
        const a = (tau * i) / 32
        const r = radius * (0.76 + 0.16 * Math.cos(i * 13))
        v.set(Math.cos(a) * r, Math.sin(a) * r - age * age * 1.45, 0.3 + Math.sin(i * 7) * age)
          .applyQuaternion(camera.quaternion)
          .add(u.obj.position)
        puffs.add(v, (1 - age) * 1.3 + 0.23, i % 4 ? u.color : 0xfff3a1, 1 - age, i % 3 ? 2 : 1)
      }
    }
    const t = (now - u.flare) / 1.44
    if (t < 1) {
      for (const dir of [-1, 1])
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 10; j++) {
            const a = Math.max(0, t - j * 0.027)
            v.set(dir * (1 + a * (4 + i * 0.91)), 0.3 + (2.9 - i * 2.6) * a - a * a, 1 + 1.8 * a)
              .applyQuaternion(camera.quaternion)
              .add(u.obj.position)
            puffs.add(
              v,
              j ? 0.57 : 1.78,
              j ? 0xff5c22 : 0xffec80,
              (1 - t * t) * (1 - j * 0.08),
              j > 5 ? 2 : 0
            )
          }
        }
    }
  }
  return {
    react,
    draw(time) {
      now = time
      for (const u of units) {
        u.cover(u.state, motion ? time : 0, motion ? clamp(1 - (time - u.flash) * 2.35) : 0)
        plume(u)
        launch(u)
        splash(u)
      }
      puffs.flush()
    }
  }
}
