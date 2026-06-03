const imagePlaneVert = /* glsl */ `
uniform float uTime;
uniform float uWaveStrength;

varying vec2 vUv;
varying float vWave;

void main() {
  vUv = uv;

  vec2 centered = uv - 0.5;
  float r = length(centered);
  float angle = atan(centered.y, centered.x);

  float ring = sin(r * 28.0 - uTime * 2.2);
  float curl = sin(angle * 3.0 + r * 16.0 + uTime * 0.9);
  float field = ring * 0.65 + curl * 0.35;
  float edgeMask = smoothstep(0.18, 0.58, r);
  float wave = field * edgeMask * uWaveStrength;

  vec3 p = position;
  p.z += wave;
  p.xy += normalize(centered + vec2(0.0001)) * wave * 0.10;

  vWave = abs(wave);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`

export default imagePlaneVert
