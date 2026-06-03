'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { Effects } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { UnrealBloomPass } from 'three-stdlib'
import imagePlaneVert from '@/shaders/imagePlaneVert'
import imagePlaneFrag from '@/shaders/imagePlaneFrag'

const WORLD_SCALE = 4.0

function BloomEffect({ focused }: { focused: boolean }) {
  const pass = useMemo(
    () => new UnrealBloomPass(new THREE.Vector2(1024, 1024), focused ? 1.48 : 0.9, 0.82, 0.06),
    [focused],
  )

  useEffect(() => {
    pass.strength = focused ? 1.48 : 0.9
    pass.radius = focused ? 0.82 : 0.56
    pass.threshold = 0.06
    return () => pass.dispose()
  }, [focused, pass])

  return <primitive object={pass} />
}

function ParticleImage({ src, focused }: { src: string; focused: boolean }) {
  const textureRef = useRef<THREE.Texture | null>(null)
  const group = useRef<THREE.Group>(null)
  const [imageSize, setImageSize] = useState<{ w: number; h: number } | null>(null)

  const materials = useMemo(() => {
    const createMaterial = (backSide: boolean) => new THREE.ShaderMaterial({
      vertexShader: imagePlaneVert,
      fragmentShader: imagePlaneFrag,
      uniforms: {
        uTexture: { value: null },
        uTime: { value: 0 },
        uGridScale: { value: 92 },
        uWaveStrength: { value: 0.19 },
        uGridScatter: { value: focused ? 0.82 : 0.62 },
        uMaskRadius: { value: 0.47 },
        uMaskSoftness: { value: 0.12 },
        uImageGlow: { value: focused ? 1.08 : 0.64 },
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
  }, [focused])

  useEffect(() => {
    let cancelled = false
    const loader = new THREE.TextureLoader()
    loader.load(src, (tex) => {
      if (cancelled) {
        tex.dispose()
        return
      }
      tex.colorSpace = THREE.SRGBColorSpace
      tex.minFilter = THREE.LinearFilter
      tex.magFilter = THREE.LinearFilter
      tex.generateMipmaps = true
      textureRef.current?.dispose()
      textureRef.current = tex
      materials.front.uniforms.uTexture.value = tex
      materials.back.uniforms.uTexture.value = tex
      const img = tex.image as HTMLImageElement | ImageBitmap
      setImageSize({ w: img.width, h: img.height })
    })

    return () => {
      cancelled = true
    }
  }, [materials, src])

  useEffect(() => () => {
    materials.front.dispose()
    materials.back.dispose()
    textureRef.current?.dispose()
  }, [materials])

  useFrame(({ clock }) => {
    const elapsed = clock.getElapsedTime()
    materials.front.uniforms.uTime.value = elapsed
    materials.back.uniforms.uTime.value = elapsed
    materials.front.uniforms.uGridScatter.value = focused ? 0.58 : 0.48
    materials.back.uniforms.uGridScatter.value = focused ? 0.58 : 0.48
    materials.front.uniforms.uImageGlow.value = focused ? 1.08 : 0.64
    materials.back.uniforms.uImageGlow.value = focused ? 1.08 : 0.64

    if (group.current) {
      group.current.rotation.y = Math.sin(elapsed * 0.28) * (focused ? 0.13 : 0.07)
      group.current.rotation.x = Math.sin(elapsed * 0.22) * (focused ? 0.045 : 0.028)
      group.current.rotation.z = Math.sin(elapsed * 0.16) * 0.018
    }
  })

  const geometry = useMemo(() => {
    if (!imageSize) return null
    const ar = imageSize.w / imageSize.h
    const maxW = 4.8
    const maxH = 3.8
    const width = ar >= maxW / maxH ? maxW : maxH * ar
    const height = ar >= maxW / maxH ? maxW / ar : maxH
    return new THREE.PlaneGeometry(width, height, 180, 180)
  }, [imageSize])

  useEffect(() => () => {
    geometry?.dispose()
  }, [geometry])

  if (!geometry) return null

  return (
    <group ref={group} position={[0, 0, 0]} scale={focused ? 1.12 : 0.96}>
      <mesh geometry={geometry} material={materials.back} renderOrder={-1} />
      <mesh geometry={geometry} material={materials.front} renderOrder={0} />
    </group>
  )
}

interface Props {
  src?: string
  focused?: boolean
  className?: string
  targetCount?: number
  intensity?: number
}

export default function MemoryParticleCanvas({ src, focused = true, className, intensity = 1 }: Props) {
  if (!src) return null

  return (
    <Canvas
      className={className}
      dpr={[1, 1.35]}
      camera={{ position: [0, 0, 4.7], fov: 58, near: 0.1, far: 100 }}
      gl={{ antialias: false, alpha: true, powerPreference: 'default' }}
      style={{ opacity: intensity }}
    >
      <ParticleImage src={src} focused={focused} />
      <Effects disableGamma>
        <BloomEffect focused={focused} />
      </Effects>
    </Canvas>
  )
}
