const particleFrag = /* glsl */ `
uniform float uTime;
uniform float uColorShiftSpeed;
uniform float uGlowIntensity;

varying vec3  vColor;
varying float vAlpha;
varying float vGlow;
varying float vLayer;

vec3 boostSat(vec3 col, float factor) {
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(luma), col, factor);
}

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float dist = length(uv);
  if (dist > 0.5) discard;

  float core = exp(-dist * dist / (2.0 * 0.105 * 0.105));
  float halo = exp(-dist * dist / (2.0 * 0.34 * 0.34));
  float mist = exp(-dist * dist / (2.0 * 0.52 * 0.52));
  float coreMix = core * 0.92 + halo * 0.08;
  float wispMix = core * 0.18 + halo * 0.44 + mist * 0.38;
  float lum = mix(coreMix, wispMix, smoothstep(0.28, 1.0, vLayer));
  lum *= uGlowIntensity * (1.0 + vGlow * 0.45);
  lum = clamp(lum, 0.0, 1.0);
  if (lum < 0.004) discard;

  vec3 col = vColor;
  col = boostSat(col, mix(1.18, 1.55, vLayer));
  col = pow(col, vec3(mix(0.78, 0.62, vLayer)));

  float shift = sin(uTime * uColorShiftSpeed) * 0.012;
  col.b = clamp(col.b + shift, 0.0, 1.0);

  float centerWhite = exp(-dist * dist / (2.0 * 0.07 * 0.07));
  col = mix(col, col * 1.55, centerWhite * mix(0.18, 0.34, vLayer));

  gl_FragColor = vec4(col, lum * vAlpha);
}
`

export default particleFrag
