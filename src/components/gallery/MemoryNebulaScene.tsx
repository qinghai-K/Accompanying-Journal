'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { Effects } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { UnrealBloomPass } from 'three-stdlib'
import imagePlaneVert from '@/shaders/imagePlaneVert'
import imagePlaneFrag from '@/shaders/imagePlaneFrag'
import type { MemoryNote } from '@/stores/sessionStore'

interface MemoryItem {
  note: MemoryNote
  src: string
}

function isTinyImageSource(src: string) {
  return src.startsWith('data:image') && src.length < 120_000
}

function BloomEffect() {
  const pass = useMemo(
    () => new UnrealBloomPass(new THREE.Vector2(1024, 1024), 1.38, 0.74, 0.06),
    [],
  )

  useEffect(() => () => pass.dispose(), [pass])

  return <primitive object={pass} />
}

function makeMaterial(backSide: boolean) {
  return new THREE.ShaderMaterial({
    vertexShader: imagePlaneVert,
    fragmentShader: imagePlaneFrag,
    uniforms: {
      uTexture: { value: null },
      uTime: { value: 0 },
      uGridScale: { value: 112 },
      uWaveStrength: { value: 0.14 },
      uGridScatter: { value: 0.66 },
      uMaskRadius: { value: 0.47 },
      uMaskSoftness: { value: 0.12 },
      uImageGlow: { value: 1.06 },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: backSide ? THREE.BackSide : THREE.FrontSide,
    blending: THREE.NormalBlending,
  })
}

function MemoryNebula({
  item,
  index,
  current,
  onOpen,
}: {
  item: MemoryItem
  index: number
  current: number
  onOpen: () => void
}) {
  const group = useRef<THREE.Group>(null)
  const front = useMemo(() => makeMaterial(false), [])
  const back = useMemo(() => makeMaterial(true), [])
  const textureRef = useRef<THREE.Texture | null>(null)
  const [geometry, setGeometry] = useState<THREE.PlaneGeometry | null>(null)
  const lowRes = isTinyImageSource(item.src)

  useEffect(() => {
    let cancelled = false
    const loader = new THREE.TextureLoader()
    loader.load(item.src, (tex) => {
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
      front.uniforms.uTexture.value = tex
      back.uniforms.uTexture.value = tex

      const img = tex.image as HTMLImageElement | ImageBitmap
      const ar = img.width / img.height
      const maxW = lowRes ? 3.55 : 5.35
      const maxH = lowRes ? 2.72 : 4.05
      const width = ar >= maxW / maxH ? maxW : maxH * ar
      const height = ar >= maxW / maxH ? maxW / ar : maxH
      setGeometry((prev) => {
        prev?.dispose()
        return new THREE.PlaneGeometry(width, height, 180, 180)
      })
    })
    return () => {
      cancelled = true
    }
  }, [back, front, item.src])

  useEffect(() => () => {
    front.dispose()
    back.dispose()
    textureRef.current?.dispose()
    setGeometry((prev) => {
      prev?.dispose()
      return null
    })
  }, [back, front])

  useFrame(({ clock }, delta) => {
    const elapsed = clock.getElapsedTime()
    const offset = index - current
    const active = offset === 0
      const targetOpacity = active ? 1 : Math.abs(offset) === 1 ? 0.22 : 0

    for (const material of [front, back]) {
      material.uniforms.uTime.value = elapsed
      material.uniforms.uOpacity.value += (targetOpacity - material.uniforms.uOpacity.value) * 0.12
      material.uniforms.uGridScatter.value = lowRes ? 0.48 : active ? 0.62 : 0.54
      material.uniforms.uImageGlow.value = lowRes ? 0.72 : active ? 1.08 : 0.52
    }

    if (!group.current) return
    const target = new THREE.Vector3(offset * 5.7, active ? 0 : -0.16, active ? 0 : -2.65)
    group.current.position.lerp(target, Math.min(1, delta * 4.4))
    const activeScale = lowRes ? 1.08 : 1.25
    const idleScale = 0.66
    group.current.scale.lerp(new THREE.Vector3(active ? activeScale : idleScale, active ? activeScale : idleScale, active ? activeScale : idleScale), Math.min(1, delta * 4.1))
    group.current.rotation.y = Math.sin(elapsed * 0.18 + index) * (active ? 0.07 : 0.15) + offset * -0.18
    group.current.rotation.x = Math.sin(elapsed * 0.14 + index * 0.7) * 0.028
    group.current.rotation.z = Math.sin(elapsed * 0.11 + index) * 0.012
  })

  if (!geometry) return null

  return (
    <group ref={group} onClick={index === current ? onOpen : undefined}>
      <mesh geometry={geometry} material={back} renderOrder={-1} />
      <mesh geometry={geometry} material={front} renderOrder={0} />
    </group>
  )
}

export default function MemoryNebulaScene({
  items,
  current,
  onOpen,
}: {
  items: MemoryItem[]
  current: number
  onOpen: (id: string) => void
}) {
  return (
    <Canvas
      className="absolute inset-0 h-full w-full"
      dpr={[1, 1.75]}
      camera={{ position: [0, 0, 6.0], fov: 52, near: 0.1, far: 100 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
    >
      {items.map((item, index) => (
        <MemoryNebula
          key={item.note.id}
          item={item}
          index={index}
          current={current}
          onOpen={() => onOpen(item.note.id)}
        />
      ))}
      <Effects disableGamma>
        <BloomEffect />
      </Effects>
    </Canvas>
  )
}
