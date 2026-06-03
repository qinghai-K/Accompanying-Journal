import * as THREE from 'three'

export function buildUniforms() {
  return {
    uTime:              { value: 0 },
    uParticleSize:      { value: 0.28 },
    uFlowSpeed:         { value: 0.07 },
    uFlowAmplitude:     { value: 0.06 },
    uMouseWorld:        { value: new THREE.Vector3(0, 0, 9999) },
    uMouseRadius:       { value: 0.8 },
    uForceX:            { value: 0.15 },
    uForceY:            { value: 0.15 },
    uForceZ:            { value: 0.10 },
    uGlowIntensity:     { value: 1.8 },
    uContrast:          { value: 1.2 },
    uColorShiftSpeed:   { value: 0.05 },
    // Section
    uSceneState:        { value: 0 },
    uAudioLevel:        { value: 0 },
    uAudioDance:        { value: 0 },
  }
}

export type ParticleUniformsMap = ReturnType<typeof buildUniforms>

export const SCENE_STATE_MAP: Record<string, number> = {
  idle:      0,
  listening: 1,
  thinking:  2,
  speaking:  3,
}
