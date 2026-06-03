'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useParticleStore } from '@/stores/particleStore'
import imagePlaneVert from '@/shaders/imagePlaneVert'
import imagePlaneFrag from '@/shaders/imagePlaneFrag'

const WORLD_SCALE = 4.0

export default function ImagePlane() {
  const imageObjectUrl = useParticleStore((s) => s.imageObjectUrl)
  const imageSize = useParticleStore((s) => s.imageSize)
  const gridScatter = useParticleStore((s) => s.gridScatter)
  const maskRadius = useParticleStore((s) => s.maskRadius)
  const maskSoftness = useParticleStore((s) => s.maskSoftness)
  const imageGlow = useParticleStore((s) => s.imageGlow)
  const textureRef = useRef<THREE.Texture | null>(null)

  const materials = useMemo(() => {
    const createMaterial = (backSide: boolean) => new THREE.ShaderMaterial({
      vertexShader: imagePlaneVert,
      fragmentShader: imagePlaneFrag,
      uniforms: {
        uTexture: { value: null },
        uTime: { value: 0 },
        uGridScale: { value: 92 },
        uWaveStrength: { value: 0.19 },
        uGridScatter: { value: 0.54 },
        uMaskRadius: { value: 0.47 },
        uMaskSoftness: { value: 0.12 },
        uImageGlow: { value: 0.82 },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: backSide ? THREE.BackSide : THREE.FrontSide,
      blending: THREE.NormalBlending,
    })

    return {
      front: createMaterial(false),
      back: createMaterial(true),
    }
  }, [])

  useEffect(() => {
    if (!imageObjectUrl) return

    let cancelled = false
    const loader = new THREE.TextureLoader()

    loader.load(
      imageObjectUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose()
          return
        }
        tex.colorSpace = THREE.SRGBColorSpace
        tex.minFilter = THREE.LinearFilter
        tex.magFilter = THREE.LinearFilter
        tex.generateMipmaps = false

        textureRef.current?.dispose()
        textureRef.current = tex
        materials.front.uniforms.uTexture.value = tex
        materials.back.uniforms.uTexture.value = tex
      },
      undefined,
      (err) => {
        if (!cancelled) console.error('[ImagePlane] texture load failed:', err)
      },
    )

    return () => {
      cancelled = true
    }
  }, [imageObjectUrl, materials])

  useEffect(() => () => {
    materials.front.dispose()
    materials.back.dispose()
    textureRef.current?.dispose()
  }, [materials])

  useFrame(({ clock }) => {
    const elapsed = clock.getElapsedTime()
    materials.front.uniforms.uTime.value = elapsed
    materials.back.uniforms.uTime.value = elapsed
    materials.front.uniforms.uGridScatter.value = gridScatter
    materials.back.uniforms.uGridScatter.value = gridScatter
    materials.front.uniforms.uMaskRadius.value = maskRadius
    materials.back.uniforms.uMaskRadius.value = maskRadius
    materials.front.uniforms.uMaskSoftness.value = maskSoftness
    materials.back.uniforms.uMaskSoftness.value = maskSoftness
    materials.front.uniforms.uImageGlow.value = imageGlow
    materials.back.uniforms.uImageGlow.value = imageGlow
  })

  const geometry = useMemo(() => {
    if (!imageSize) return null
    const ar = imageSize.w / imageSize.h
    return new THREE.PlaneGeometry(WORLD_SCALE * ar, WORLD_SCALE, 180, 180)
  }, [imageSize])

  useEffect(() => () => {
    geometry?.dispose()
  }, [geometry])

  if (!geometry || !imageObjectUrl) return null

  return (
    <group position={[0, 0, -0.08]}>
      <mesh
        geometry={geometry}
        material={materials.back}
        renderOrder={-1}
      />
      <mesh
        geometry={geometry}
        material={materials.front}
        renderOrder={0}
      />
    </group>
  )
}
