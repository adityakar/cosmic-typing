import * as T from 'three'
import { paints } from './flight.js'

// Dimensions in fox.glb local units. Use the same set of materials and
// uniforms for the pilot and the two copies in the air show.
export function preparePlane(plane, paint) {
  const prop = { value: 0 }
  const color = new T.Color(paints[paint].color)
  plane.traverse((part) => {
    if (!part.isMesh) return
    const pos = part.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i)
      pos.setZ(i, z + Math.sign(z) * Math.max(0, Math.abs(z) - 0.24) * 0.62)
    }
    part.geometry.computeBoundingSphere()
    const material = part.material
    material.color.setRGB(1, 0.82, 0.82)
    material.envMapIntensity = 0.35
    material.onBeforeCompile = (shader) => {
      shader.uniforms.prop = prop
      shader.uniforms.paint = { value: color }
      shader.vertexShader =
        'uniform float prop; varying vec3 localPos;\n' +
        shader.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            `
          #include <beginnormal_vertex>
          mat2 spin=mat2(cos(prop), sin(prop), -sin(prop), cos(prop));
          if(position.x>.42) objectNormal.yz=spin*objectNormal.yz;
        `
          )
          .replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          localPos=position;
          vec2 hub=vec2(.204,0.);
          if(position.x>.42) transformed.yz=hub+spin*(position.yz-hub);
        `
          )
      if (!paint) return
      shader.fragmentShader =
        'uniform vec3 paint; varying vec3 localPos;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          vec3 base=diffuseColor.rgb;
          float mask=smoothstep(.08,.35,base.r-base.g*2.3);
          // Preserve the pilot above the cockpit and the brass nose.
          if((localPos.y<.309 || localPos.x<-.21) && localPos.x<.31){
            diffuseColor.rgb=mix(base,paint*base.r+vec3(base.b*.45),mask);
          }
        `
        )
    }
  })
  return (time) => {
    prop.value = time * 41
  }
}
