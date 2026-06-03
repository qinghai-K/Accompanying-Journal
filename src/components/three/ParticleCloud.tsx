'use client'

import { useRef, useMemo, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useParticleStore } from '@/stores/particleStore'
import { buildUniforms, SCENE_STATE_MAP } from '@/lib/three/uniforms'
import particleVert from '@/shaders/particleVert'
import particleFrag from '@/shaders/particleFrag'

const _raycaster  = new THREE.Raycaster()
const _plane      = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
const _mouseNDC   = new THREE.Vector2()
const _worldPoint = new THREE.Vector3()

export default function ParticleCloud() {
  const particleData = useParticleStore((s) => s.particleData)
  const store        = useParticleStore()
  const uniforms     = useRef(buildUniforms())
  const { gl, camera } = useThree()

  // Section
  const geometry = useMemo(() => {
    if (!particleData) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position',          new THREE.BufferAttribute(particleData.positions.slice(), 3))
    geo.setAttribute('aOriginalPosition', new THREE.BufferAttribute(particleData.positions.slice(), 3))
    geo.setAttribute('aColor',            new THREE.BufferAttribute(particleData.colors,  3))
    geo.setAttribute('aRandom',           new THREE.BufferAttribute(particleData.randoms, 1))
    geo.setAttribute('aSize',             new THREE.BufferAttribute(particleData.sizes,   1))
    geo.setAttribute('aEdge',             new THREE.BufferAttribute(particleData.edges,   1))
    geo.setAttribute('aLayer',            new THREE.BufferAttribute(particleData.layers,  1))
    return geo
  }, [particleData])

  // Section
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader:   particleVert,
    fragmentShader: particleFrag,
    uniforms:       uniforms.current,
    transparent:    true,
    depthWrite:     false,
    blending:       THREE.AdditiveBlending,
  }), [])

  // Section
  useFrame(({ clock }) => {
    const u = uniforms.current
    u.uTime.value            = clock.getElapsedTime()
    u.uParticleSize.value    = store.particleSize
    u.uFlowSpeed.value       = store.flowSpeed
    u.uFlowAmplitude.value   = store.flowAmplitude
    u.uMouseRadius.value     = store.mouseRadius
    u.uForceX.value          = store.forceX
    u.uForceY.value          = store.forceY
    u.uForceZ.value          = store.forceZ
    u.uGlowIntensity.value   = store.glowIntensity
    u.uContrast.value        = store.contrast
    u.uColorShiftSpeed.value = store.colorShiftSpeed

    const targetState = SCENE_STATE_MAP[store.sceneState] ?? 0
    u.uSceneState.value += (targetState - u.uSceneState.value) * 0.08
    u.uAudioLevel.value += (store.audioLevel - u.uAudioLevel.value) * 0.15
    u.uAudioDance.value += (store.audioDance - u.uAudioDance.value) * 0.1
  })

  // Section
  useEffect(() => {
    const canvas = gl.domElement
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      _mouseNDC.set(
        ((e.clientX - r.left) / r.width)  * 2 - 1,
       -((e.clientY - r.top)  / r.height) * 2 + 1
      )
      _raycaster.setFromCamera(_mouseNDC, camera)
      if (_raycaster.ray.intersectPlane(_plane, _worldPoint)) {
        uniforms.current.uMouseWorld.value.copy(_worldPoint)
      }
    }
    const onLeave = () => uniforms.current.uMouseWorld.value.set(0, 0, 9999)
    canvas.addEventListener('pointermove',  onMove)
    canvas.addEventListener('pointerleave', onLeave)
    return () => {
      canvas.removeEventListener('pointermove',  onMove)
      canvas.removeEventListener('pointerleave', onLeave)
    }
  }, [gl, camera])

  // Section
  useEffect(() => () => { geometry?.dispose(); material.dispose() }, [geometry, material])

  if (!geometry) return null
  return <points geometry={geometry} material={material} renderOrder={1} />
}
