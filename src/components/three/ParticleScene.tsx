'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Effects, OrbitControls } from '@react-three/drei'
import { UnrealBloomPass } from 'three-stdlib'
import * as THREE from 'three'
import { detectQuality } from '@/lib/quality'
import { useParticleStore } from '@/stores/particleStore'
import ParticleCloud from './ParticleCloud'
import ImagePlane from './ImagePlane'

function BloomEffect() {
  const bloomStrength = useParticleStore((s) => s.bloomStrength)
  const bloomRadius = useParticleStore((s) => s.bloomRadius)
  const pass = useMemo(
    () => new UnrealBloomPass(new THREE.Vector2(1024, 1024), 1.22, 0.72, 0.08),
    [],
  )

  useEffect(() => {
    pass.strength = bloomStrength
    pass.radius = bloomRadius
    pass.threshold = 0.08
  }, [bloomRadius, bloomStrength, pass])

  useEffect(() => () => pass.dispose(), [pass])

  return <primitive object={pass} />
}

/**
 * ParticleScene
 *
 * Mixed rendering scene:
 * - ImagePlane (renderOrder=0): high-resolution image plane with a stable subject.
 * - ParticleCloud (renderOrder=1): edge dust and outer stardust with AdditiveBlending.
 *
 * R3F / React 19 compatibility:
 * - Imported through dynamic({ ssr: false }) in page.tsx so it never runs during SSR.
 * - Canvas does not need suppressHydrationWarning because it is never server-rendered.
 * - 'use client' prevents React 19 from treating this as a server component.
 */
export default function ParticleScene() {
  const [maxDpr, setMaxDpr] = useState(1.5) // Section

  useEffect(() => {
    setMaxDpr(detectQuality().maxDpr)
  }, [])

  return (
    <Canvas
      dpr={[1, maxDpr]}
      camera={{ position: [0, 0, 5], fov: 60, near: 0.1, far: 100 }}
      gl={{
        antialias: false,
        alpha: false,
        powerPreference: 'default',
      }}
      style={{ background: '#000000' }}
    >
      <Suspense fallback={null}>
        <ImagePlane />
        <ParticleCloud />
        <Effects disableGamma>
          <BloomEffect />
        </Effects>
      </Suspense>
      <OrbitControls
        enablePan={false}
        enableZoom={true}
        enableRotate={true}
        minDistance={2}
        maxDistance={12}
        autoRotate={true}
        autoRotateSpeed={0.22}
        makeDefault
      />
    </Canvas>
  )
}
