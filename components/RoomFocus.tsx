"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { DepthTexture, HalfFloatType, PerspectiveCamera, ShaderMaterial, Vector2, WebGLRenderTarget } from "three";

const vertexShader = `
  varying vec2 screenUv;
  void main() {
    screenUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = `
  #include <packing>
  uniform sampler2D roomColor;
  uniform sampler2D roomDepth;
  uniform vec2 pixel;
  uniform float nearPlane;
  uniform float farPlane;
  uniform float focusDistance;
  varying vec2 screenUv;

  float depthAt(vec2 point) {
    return -perspectiveDepthToViewZ(texture2D(roomDepth, point).x, nearPlane, farPlane);
  }

  void main() {
    float depth = depthAt(screenUv);
    float blur = clamp(abs(depth - focusDistance) / max(depth, 0.4) * 2.2 - 0.6, 0.0, 3.2);
    vec3 center = texture2D(roomColor, screenUv).rgb;
    vec3 color = center;
    float weight = 1.0;
    float occlusion = 0.0;

    for (int i = 0; i < 6; i++) {
      float angle = float(i) * 1.04719755;
      vec2 axis = vec2(cos(angle), sin(angle)) * pixel;
      vec2 sampleUv = screenUv + axis * max(blur, 1.0);
      float neighbor = depthAt(sampleUv);
      float difference = depth - neighbor;
      float edge = 1.0 - smoothstep(0.1, 0.8, difference);
      float mixWeight = min(blur, 1.0) * edge;
      color += texture2D(roomColor, sampleUv).rgb * mixWeight;
      weight += mixWeight;

      float contact = depth - depthAt(screenUv + axis * 3.0);
      occlusion += smoothstep(0.025, 0.13, contact) * (1.0 - smoothstep(0.17, 0.34, contact));
    }

    gl_FragColor = vec4(color / weight * (1.0 - 0.105 * occlusion / 6.0), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createPass() {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthTexture: new DepthTexture(1, 1) });
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      roomColor: { value: target.texture },
      roomDepth: { value: target.depthTexture },
      pixel: { value: new Vector2() },
      nearPlane: { value: .08 },
      farPlane: { value: 65 },
      focusDistance: { value: 3.5 },
    },
  });
  return { target, material, quad: new FullScreenQuad(material), size: new Vector2() };
}

export function RoomFocus() {
  const pass = useRef<ReturnType<typeof createPass> | null>(null);
  const { gl, invalidate } = useThree();
  useEffect(() => {
    if (!gl.extensions.has("EXT_color_buffer_float")) return;
    const effect = createPass();
    pass.current = effect;
    invalidate();
    return () => {
      pass.current = null;
      effect.target.dispose();
      effect.material.dispose();
      effect.quad.dispose();
    };
  }, [gl, invalidate]);

  useFrame(({ camera, scene, viewport }) => {
    const effect = pass.current;
    if (!effect || viewport.dpr < .95 || !(camera instanceof PerspectiveCamera)) {
      gl.render(scene, camera);
      return;
    }

    const { target, material, quad, size } = effect;
    gl.getDrawingBufferSize(size);
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
    material.uniforms.pixel.value.set(1 / size.x, 1 / size.y);
    material.uniforms.nearPlane.value = camera.near;
    material.uniforms.farPlane.value = camera.far;
    material.uniforms.focusDistance.value = camera.position.z + 3.25;
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    quad.render(gl);
  }, 1);
  return null;
}
