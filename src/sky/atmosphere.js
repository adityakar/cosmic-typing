import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

// One seamless, tileable density field for the sky and the close mist banks.
// Three octaves are baked once, so even on a phone the shader needs few samples.
let fieldData
function bake(n) {
  const field = new Uint8Array(n ** 3),
    noise = new ImprovedNoise()
  let i = 0
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let sum = 0
        for (const k of [4, 8, 16]) {
          const u = (x * k) / n,
            v = (y * k) / n,
            w = (z * k) / n
          let value = 0
          for (let a = 0; a < 2; a++)
            for (let b = 0; b < 2; b++)
              for (let c = 0; c < 2; c++)
                value +=
                  noise.noise(u - a * k, v - b * k, w - c * k) *
                  (a ? x / n : 1 - x / n) *
                  (b ? y / n : 1 - y / n) *
                  (c ? z / n : 1 - z / n)
          sum += (4 * value) / k
        }
        field[i++] = T.MathUtils.clamp(128 + 215 * sum, 0, 255)
      }
  return field
}
function densityTexture() {
  const n = 64
  fieldData ??= bake(n)
  const t = new T.Data3DTexture(fieldData, n, n, n)
  t.format = T.RedFormat
  t.minFilter = t.magFilter = T.LinearFilter
  t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping
  t.needsUpdate = true
  return t
}

const palettes = [
  ['#035ac3', '#8addff', '#547fb8', '#fffbed', '#087dac', '#0bd7c6'],
  ['#7752a7', '#ffbd86', '#b14a65', '#ffe5a7', '#593567', '#fd8760'],
  ['#090a49', '#546dc8', '#352279', '#90cffa', '#113486', '#19c3f7']
]
const vertexShader = `
varying vec3 world;
void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 world=p.xyz;
 gl_Position=projectionMatrix*viewMatrix*p;
}`
const shared = `
varying vec3 world;
uniform float clock;
uniform int level, quality;
uniform vec3 skyTop,horizon,shade,light,deep,shallow,sun;
uniform highp sampler3D volume;
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
float field(vec3 p){return texture(volume,p*.0039+vec3(.0009*clock,0,0)).r;}
vec3 atmosphere(vec3 ray){
 float d=max(0.,dot(ray,sun));
 vec3 color=mix(horizon,skyTop,pow(clamp(ray.y*1.75,0.,1.),.38));
 color+=light*(.23*pow(d,9.)+.72*pow(d,110.)+2.*smoothstep(.9978,.9996,d));
 return color;
}
`
const skyShader =
  shared +
  `
void main(){
 vec3 ray=normalize(world-cameraPosition);
 vec3 color=atmosphere(ray);
 if(level==2 && ray.y>0.){
   vec2 uv=ray.xz/(.28+ray.y);
   float curtain=field(vec3(uv*66.,clock*.9));
   color+=vec3(.025,.55,.44)*pow(max(0.,1.-abs(curtain-.5)*3.),4.)*smoothstep(.0,.29,ray.y);
   color+=step(.9983,hash(floor(uv*240.)))*smoothstep(.02,.4,ray.y);
 }
 // World-anchored cloud slab. March from front to back with early termination.
 if(ray.y>.025){
   float start=max(0.,(68.-cameraPosition.y)/ray.y);
   float total=min(410.,65./ray.y);
   int samples=quality==2?38:quality==1?23:11;
   float ds=total/float(samples);
   float opacity=0.;
   vec3 tint=vec3(0.);
   for(int i=0;i<38;i++){
     if(i>=samples||opacity>.985)break;
     vec3 p=cameraPosition+ray*(start+ds*(float(i)+.4+.32*hash(gl_FragCoord.xy)));
     float shape=abs(p.y-98.)/34.;
     float f=field(p)+.26*field(p*2.35)+.12*field(p*5.2)-.73-shape*.34;
     if(f<=0.)continue;
     float a=(1.-exp(-f*ds*.29))*(1.-opacity);
     float lit=clamp(.61+.32*(p.y-86.)/40.+1.85*(field(p)-field(p+sun*14.)),.08,1.);
     tint+=a*mix(shade,light,lit);
     opacity+=a;
   }
   color=mix(color,color*(1.-opacity)+tint,smoothstep(.025,.17,ray.y));
 }
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}`

const seaShader =
  shared +
  `
uniform sampler2D tDiffuse;
varying vec4 mirror;
void main(){
 vec3 delta=world-cameraPosition;
 vec3 ray=normalize(delta);
 float distanceToEye=length(delta);
 vec3 p=world*.066;
 float t=clock*.4;
 float wave=texture(volume,p+vec3(t*.06,0.,t*.02)).r;
 float ripple=texture(volume,p*3.7-vec3(0.,t*.07,t*.04)).r;
 float foam=texture(volume,p*.32).r;
 vec3 normal=normalize(vec3((wave-.5)*.38,1.,(ripple-.5)*.25));
 vec3 reflected=reflect(ray,normal);
 float fresnel=pow(1.-max(0.,dot(-ray,normal)),3.);
 vec3 water=mix(deep,shallow,.08+.72*foam+.15*ripple);
 vec3 image=atmosphere(reflected);
 if(quality>0){
    vec2 uv=mirror.xy/mirror.w+normal.xz*vec2(.048,.118);
    image=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
 }
 vec3 color=mix(water,image,.2+.64*fresnel);
 color+=light*pow(max(0.,dot(sun,reflected)),370.)*1.7;
 color+=vec3(.48,.68,.7)*smoothstep(.86,.95,.6*wave+.4*ripple);
 gl_FragColor=vec4(mix(color,horizon,smoothstep(115.,440.,distanceToEye)),1.);
 #include <colorspace_fragment>
}`

export function atmosphere(scene, id, path, camera) {
  const uniforms = {
    volume: { value: densityTexture() },
    level: { value: id },
    quality: { value: 1 },
    clock: { value: 0 },
    sun: { value: new T.Vector3(-0.72, id === 1 ? 0.21 : 0.54, -0.65).normalize() }
  }
  ;['skyTop', 'horizon', 'shade', 'light', 'deep', 'shallow'].forEach(
    (k, i) => (uniforms[k] = { value: new T.Color(palettes[id][i]) })
  )
  const sky = new T.Mesh(
    new T.SphereGeometry(720, 32, 20),
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: skyShader,
      side: T.BackSide,
      depthWrite: false
    })
  )
  sky.renderOrder = 10
  const sea = new Reflector(new T.PlaneGeometry(2200, 2200), {
    textureWidth: 640,
    textureHeight: 384,
    multisample: 0,
    clipBias: 0.003,
    shader: {
      uniforms: Reflector.ReflectorShader.uniforms,
      vertexShader:
        'uniform mat4 textureMatrix; varying vec4 mirror;' +
        vertexShader.replace('world=p.xyz;', 'world=p.xyz; mirror=textureMatrix*vec4(position,1.);'),
      fragmentShader: seaShader
    }
  })
  Object.assign(sea.material.uniforms, uniforms)
  const reflect = sea.onBeforeRender
  sea.onBeforeRender = function (renderer, scene, camera) {
    if (uniforms.quality.value > 0 && camera.parent?.type !== 'CubeCamera')
      reflect.call(this, renderer, scene, camera)
  }
  sea.rotation.x = -Math.PI / 2
  scene.add(sky, sea)
  const clouds = cloudBanks(scene, path, uniforms)
  return {
    draw(time, quality) {
      uniforms.clock.value = time
      uniforms.quality.value = quality
      clouds(quality, camera)
    },
    dispose() {
      uniforms.volume.value.dispose()
      sea.getRenderTarget().dispose()
    }
  }
}

// Local, ellipsoidal banks sit beside the course. Ray lengths are in scaled
// cloud coordinates and the surface is displaced by the volumetric field.
function cloudBanks(scene, path, weather) {
  const shell = new T.SphereGeometry(1, 22, 16)
  const banks = []
  for (let i = 0; i < 16; i++) {
    const radius = new T.Vector3(32 + (i % 3) * 7, 12 + (i % 5) * 2, 39)
    const center = path.at(i * 60 + 23, (i % 2 ? 1 : -1) * (i % 4 === 0 ? 31 : 51), i % 3 === 0 ? -14 : 21)
    const shader = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      uniforms: { ...weather, center: { value: center }, radius: { value: radius } },
      vertexShader,
      fragmentShader:
        shared +
        `
       uniform vec3 center,radius;
       void main(){
         vec3 dir=normalize((world-cameraPosition)/radius);
         vec3 farPoint=(world-center)/radius;
         float len=min(2.*dot(dir,farPoint),length((world-cameraPosition)/radius));
         float total=0.,illumination=0.;
         int n=quality==2?22:12;
         float stepSize=len/float(n);
         float jitter=hash(gl_FragCoord.xy)*.55;
         for(int i=0;i<22;i++) {
           if(i>=n||total>.98)break;
           vec3 p=farPoint-dir*(len-stepSize*(float(i)+jitter));
           vec3 q=(p*radius+center)*5.;
           float base=field(q);
           float density=base+.22*field(q*2.7)-.15-dot(p,p)*.72;
           float alpha=(1.-total)*(1.-exp(-max(0.,density)*stepSize*8.));
           float l=clamp(.63+.44*p.y+1.4*(base-field(q+sun*17.)),.08,1.);
           illumination+=alpha*l;
           total+=alpha;
         }
         vec3 tint=mix(shade,light,illumination/max(.001,total));
         float range=length(cameraPosition-center);
         float visibility=smoothstep(16.,51.,range)*(1.-smoothstep(125.,205.,range));
         gl_FragColor=vec4(tint,total*visibility*.91);
         #include <colorspace_fragment>
       }`
    })
    const cloud = new T.Mesh(shell, shader)
    cloud.scale.copy(radius)
    cloud.position.copy(center)
    banks.push(cloud)
    scene.add(cloud)
  }
  return (quality, camera) => {
    for (const cloud of banks)
      cloud.visible = quality > 0 && cloud.position.distanceToSquared(camera.position) < 205 * 205
  }
}
