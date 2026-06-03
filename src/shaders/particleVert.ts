// Section
// Section

const particleVert = /* glsl */ `
attribute vec3  aOriginalPosition;
attribute float aRandom;
attribute float aSize;
attribute float aEdge;
attribute float aLayer;
attribute vec3  aColor;

uniform float uTime;
uniform float uParticleSize;
uniform float uFlowSpeed;
uniform float uFlowAmplitude;
uniform vec3  uMouseWorld;
uniform float uMouseRadius;
uniform float uForceX;
uniform float uForceY;
uniform float uForceZ;
uniform float uContrast;
uniform float uColorShiftSpeed;
uniform float uSceneState;
uniform float uAudioLevel;
uniform float uAudioDance;

varying vec3  vColor;
varying float vAlpha;
varying float vGlow;
varying float vLayer;

// Section
vec3 mod289v3(vec3 x) { return x - floor(x*(1./289.))*289.; }
vec4 mod289v4(vec4 x) { return x - floor(x*(1./289.))*289.; }
vec4 permute(vec4 x)  { return mod289v4(((x*34.)+1.)*x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314*r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1./6., 1./3.);
  const vec4 D = vec4(0., 0.5, 1., 2.);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g  = step(x0.yzx, x0.xyz);
  vec3 l  = 1. - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289v3(i);
  vec4 p = permute(
    permute(
      permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0)
    )
    + i.x + vec4(0.0, i1.x, i2.x, 1.0)
  );
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j  = p - 49. * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7. * x_);
  vec4 x  = x_*ns.x + ns.yyyy;
  vec4 y  = y_*ns.x + ns.yyyy;
  vec4 h  = 1. - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.+1.;
  vec4 s1 = floor(b1)*2.+1.;
  vec4 sh = -step(h, vec4(0.));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)), 0.);
  m = m*m;
  return 42. * dot(m*m, vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}

void main() {
  vColor = clamp(aColor * uContrast, 0.0, 1.0);
  vLayer = aLayer;

  vec3 pos = aOriginalPosition;

  // Section
  float t = uTime * uFlowSpeed;
  vec3 nc = aOriginalPosition * 0.8 + vec3(t, t * 0.7, t * 0.4 + aRandom);
  float nx = snoise(nc);
  float ny = snoise(nc + vec3(3.1, 1.7, 2.3));
  float nz = snoise(nc + vec3(7.4, 4.2, 1.1));

  vec2 radial = normalize(aOriginalPosition.xy + vec2(0.0001));
  vec2 tangent = vec2(-radial.y, radial.x);
  float streamer = smoothstep(0.35, 1.0, aLayer);
  float edgeLift = smoothstep(0.15, 0.85, aEdge);
  float ribbon = pow(max(0.0, snoise(vec3(aRandom * 4.0, uTime * 0.08, aLayer * 2.0)) * 0.5 + 0.5), 2.0);

  pos.xy += vec2(nx, ny) * uFlowAmplitude * (1.0 + streamer * 2.8 + edgeLift * 1.2);
  pos.xy += tangent * ribbon * streamer * (0.18 + uAudioDance * 0.22);
  pos.xy += radial * streamer * (0.10 + ribbon * 0.34);
  pos.z += nz * (0.12 + aLayer * 1.05) + ribbon * streamer * 0.42;

  // Section
  float stateAmp = 1.0
    + step(1.0, uSceneState) * 0.5
    + step(2.0, uSceneState) * 0.5
    + uAudioDance * 1.2;
  pos.xy += vec2(nx, ny) * uFlowAmplitude * (stateAmp - 1.0) * (1.0 + aLayer);

  if (uSceneState >= 2.9) {
    float wave = sin(aRandom * 6.2831 + uTime * 8.0) * uAudioLevel * 0.08;
    pos += aOriginalPosition * wave;
  }

  // Section
  if (uMouseWorld.z < 999.0) {
    vec3  toMouse = pos - uMouseWorld;
    float dist    = length(toMouse.xy);
    float falloff = exp(-dist * dist / (uMouseRadius * uMouseRadius));
    if (dist > 0.001) {
      vec2 dir2D = normalize(toMouse.xy);
      pos.x += dir2D.x * falloff * uForceX;
      pos.y += dir2D.y * falloff * uForceY;
      pos.z += falloff * uForceZ;
    }
  }

  // Section
  vec4  mvPos   = modelViewMatrix * vec4(pos, 1.0);
  float camDist = max(-mvPos.z, 0.1);
  float depthPS = 5.0 / camDist;
  float layerSize = mix(0.82, 1.55, aLayer);
  gl_PointSize  = clamp(aSize * uParticleSize * 6.2 * depthPS * layerSize, 0.35, 28.0);

  // Section
  vGlow  = clamp(aLayer * 0.65 + edgeLift * 0.25 + uAudioLevel * step(2.9, uSceneState) * 0.5, 0.0, 1.0);
  vAlpha = clamp(0.34 + aRandom * 0.10 + aLayer * 0.16 + edgeLift * 0.18, 0.24, 0.78);

  gl_Position = projectionMatrix * mvPos;
}
`

export default particleVert
