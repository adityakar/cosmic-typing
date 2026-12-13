import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import { RenderPipeline } from 'three/webgpu'
import { pass, vec4, mix, float, mrt, output, normalView, metalness } from 'three/tsl'
import { ssgi } from 'three/addons/tsl/display/SSGINode.js'
import { ssr } from 'three/addons/tsl/display/SSRNode.js'

// Use the same depth and normal buffers for both effects. The planar water
// pass still supplies off-screen geometry and reflections of the fuselage.
export function lighting(renderer, scene, camera) {
  const pipeline = new RenderPipeline(renderer)
  const beauty = pass(scene, camera, { samples: 0 })
  beauty.setMRT(mrt({ output, normal: vec4(normalView, metalness) }))
  const rgb = beauty.getTextureNode('output')
  const normal = beauty.getTextureNode('normal')
  const depth = beauty.getTextureNode('depth')
  const gi = ssgi(rgb, depth, normal, camera)
  gi.useTemporalFiltering = false
  gi.resolutionScale = 0.55
  gi.sliceCount.value = 2
  gi.stepCount.value = 6
  gi.radius.value = 5
  gi.giIntensity.value = 3
  gi.aoIntensity.value = 0.65
  const bounce = gi.getGINode()
  const ao = gi.getAONode().r
  const spec = ssr(rgb, depth, normal, { camera, metalnessNode: normal.a, roughnessNode: float(0.17) })
  spec.resolutionScale = 0.5
  spec.maxDistance.value = 16
  spec.quality.value = 0.32
  spec.thickness.value = 0.25
  spec.intensity.value = 0.38
  const lit = rgb.rgb
    .mul(mix(float(1), ao, 0.46))
    .add(bounce.rgb.mul(0.48))
    .add(spec.rgb.mul(normal.a))
  pipeline.outputNode = fxaa(vec4(lit, 1))
  return {
    render: () => pipeline.render(),
    dispose() {
      pipeline.dispose()
      spec.dispose()
      gi.dispose()
      beauty.dispose()
    }
  }
}
