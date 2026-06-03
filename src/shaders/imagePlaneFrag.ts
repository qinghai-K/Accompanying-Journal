const imagePlaneFrag = /* glsl */ `
uniform sampler2D uTexture;
uniform float uTime;
uniform float uGridScale;
uniform float uGridScatter;
uniform float uMaskRadius;
uniform float uMaskSoftness;
uniform float uImageGlow;
uniform float uOpacity;

varying vec2 vUv;
varying float vWave;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 17.5);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float nebulaDot(vec2 uv, float scale, float seed, float scatter, vec2 driftDir) {
  vec2 p = uv * scale;
  vec2 id = floor(p);
  vec2 f = fract(p);
  float h = hash21(id + seed);
  vec2 center = vec2(
    hash21(id + seed + 11.3),
    hash21(id + seed + 47.9)
  );
  center += driftDir * scatter * (0.10 + h * 0.18);
  float d = length(f - center);
  float size = mix(0.010, 0.105, h * h);
  float core = exp(-(d * d) / max(0.0002, size * size));
  float halo = exp(-(d * d) / max(0.0002, size * size * 8.0));
  float keep = smoothstep(0.20, 0.92, h + noise2D(id * 0.21 + seed + uTime * 0.08) * 0.36);
  return (core * 0.92 + halo * 0.26) * keep;
}

void main() {
  vec4 texColor = texture2D(uTexture, vUv);
  if (texColor.a < 0.04) discard;

  vec2 texel = vec2(1.0 / 512.0);
  float lum = luma(texColor.rgb);
  float lumR = luma(texture2D(uTexture, vUv + vec2(texel.x, 0.0)).rgb);
  float lumL = luma(texture2D(uTexture, vUv - vec2(texel.x, 0.0)).rgb);
  float lumU = luma(texture2D(uTexture, vUv + vec2(0.0, texel.y)).rgb);
  float lumD = luma(texture2D(uTexture, vUv - vec2(0.0, texel.y)).rgb);
  float edge = clamp(abs(lumR - lumL) + abs(lumU - lumD), 0.0, 1.0);

  vec2 centered = vUv - 0.5;
  float subjectDist = length(vec2(centered.x / 1.18, centered.y / 1.04));
  float subjectMask = 1.0 - smoothstep(uMaskRadius, uMaskRadius + uMaskSoftness * 0.22, subjectDist);
  float rimInner = smoothstep(uMaskRadius - uMaskSoftness * 0.18, uMaskRadius, subjectDist);
  float rimOuter = 1.0 - smoothstep(uMaskRadius, uMaskRadius + uMaskSoftness * 0.34, subjectDist);
  float maskRim = rimInner * rimOuter;
  float outsideMask = 1.0 - subjectMask;
  float imageEdge = smoothstep(0.09, 0.32, edge);

  float borderFade = smoothstep(0.50, 0.47, max(abs(centered.x), abs(centered.y)));
  float edgeOnly = clamp(maskRim * 0.46 + imageEdge * outsideMask * 0.22 + (1.0 - borderFade) * 0.06, 0.0, 1.0);
  float dissolveZone = edgeOnly;
  float scatter = uGridScatter * dissolveZone;

  vec2 radial = normalize(centered + vec2(0.0001));
  vec2 curl = vec2(-radial.y, radial.x);
  float field = noise2D(vUv * 9.0 + vec2(uTime * 0.05, -uTime * 0.04));
  vec2 driftDir = normalize(radial * (0.70 + field * 0.55) + curl * sin(uTime * 0.35 + field * 6.2831) * 0.42);
  float drift = scatter * (0.008 + field * 0.030);
  vec2 particleUv = vUv - driftDir * drift;
  vec4 particleColor = texture2D(uTexture, particleUv);

  float fine = nebulaDot(vUv + driftDir * 0.010, uGridScale * 1.58, 3.0, scatter, driftDir);
  float mid = nebulaDot(vUv - driftDir * 0.018, uGridScale * 0.82, 19.0, scatter, driftDir);
  float mist = noise2D(vUv * 42.0 + driftDir * 2.2 + uTime * 0.08);
  float starDust = clamp(fine * 0.95 + mid * 0.78 + smoothstep(0.74, 1.0, mist) * 0.20, 0.0, 1.0);
  starDust *= smoothstep(0.06, 0.86, scatter);

  float brokenImage = mix(1.0, max(0.64, starDust), scatter * 0.72);
  float fadeOutside = mix(1.0, 0.66 + starDust * 0.30, edgeOnly * uGridScatter);
  float alpha = texColor.a * brokenImage * fadeOutside;
  alpha *= mix(borderFade, 1.0, subjectMask + maskRim * 0.94);

  vec3 original = texColor.rgb;
  vec3 particleCol = particleColor.rgb * (0.92 + starDust * 0.55);
  vec3 col = mix(original, particleCol, scatter);
  col = mix(col * 0.88, col, subjectMask + maskRim * 0.78 + starDust * 0.28);

  float rimGlow = edgeOnly * (0.30 + starDust * 1.15);
  float waveGlow = smoothstep(0.015, 0.12, vWave);
  col += original * uImageGlow * (0.12 + lum * 0.24);
  col += vec3(0.48, 0.76, 1.16) * uImageGlow * (rimGlow * 0.36 + imageEdge * outsideMask * 0.08 + waveGlow * 0.10);

  alpha *= uOpacity;
  if (alpha < 0.018) discard;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, texColor.a));
}
`

export default imagePlaneFrag
