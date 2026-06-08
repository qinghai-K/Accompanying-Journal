'use client'

import { Html, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { GardenProfile } from '@/stores/gardenStore'

type CompanionMood = 'idle' | 'thinking' | 'speaking'

interface GardenSceneProps {
  profile: GardenProfile
  mood: CompanionMood
  speechText: string
  onCompanionClick: () => void
}

const flowerPositions = [
  [-4.1, 0, -2.2],
  [-3.7, 0, -1.4],
  [-3.1, 0, 1.4],
  [-2.4, 0, 2.3],
  [2.8, 0, -2.5],
  [3.5, 0, -1.7],
  [3.9, 0, 1.4],
  [2.9, 0, 2.4],
  [-0.9, 0, 3.1],
  [0.5, 0, 3.3],
] as const

const grassPositions = Array.from({ length: 56 }, (_, index) => {
  const angle = index * 2.399
  const radius = 1.8 + (index % 9) * 0.34
  return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius] as const
})

function Ground() {
  return (
    <group>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.03, 0]}>
        <circleGeometry args={[6.2, 96]} />
        <meshStandardMaterial color="#b9d99d" roughness={0.88} />
      </mesh>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.015, 0]}>
        <ringGeometry args={[1.15, 1.65, 80]} />
        <meshStandardMaterial color="#ead0a5" roughness={0.82} />
      </mesh>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.01, 0]}>
        <ringGeometry args={[3.6, 4.05, 96]} />
        <meshStandardMaterial color="#e2bd86" roughness={0.78} />
      </mesh>
    </group>
  )
}

function Flower({ position, color }: { position: readonly [number, number, number]; color: string }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.018, 0.026, 0.36, 8]} />
        <meshStandardMaterial color="#5f9f64" />
      </mesh>
      {[0, 1, 2, 3, 4].map((item) => {
        const angle = (item / 5) * Math.PI * 2
        return (
          <mesh key={item} castShadow position={[Math.cos(angle) * 0.09, 0.39, Math.sin(angle) * 0.09]}>
            <sphereGeometry args={[0.07, 10, 10]} />
            <meshStandardMaterial color={color} roughness={0.7} />
          </mesh>
        )
      })}
      <mesh castShadow position={[0, 0.39, 0]}>
        <sphereGeometry args={[0.055, 10, 10]} />
        <meshStandardMaterial color="#f4d36b" roughness={0.62} />
      </mesh>
    </group>
  )
}

function GrassBlade({ position, index }: { position: readonly [number, number, number]; index: number }) {
  const ref = useRef<THREE.Mesh>(null)

  useFrame(({ clock, pointer }) => {
    if (!ref.current) return
    const t = clock.elapsedTime
    ref.current.rotation.z = Math.sin(t * 1.6 + index) * 0.08 + pointer.x * 0.06
    ref.current.rotation.x = Math.cos(t * 1.2 + index * 0.7) * 0.035 + pointer.y * 0.04
  })

  return (
    <mesh ref={ref} castShadow position={[position[0], 0.11, position[2]]} rotation={[0.18, index * 0.7, 0]}>
      <coneGeometry args={[0.035, 0.36 + (index % 4) * 0.04, 5]} />
      <meshStandardMaterial color={index % 3 === 0 ? '#7eb66e' : '#8ec77c'} roughness={0.95} />
    </mesh>
  )
}

function Bench() {
  return (
    <group position={[-2.15, 0.28, -0.85]} rotation-y={0.55}>
      <mesh castShadow position={[0, 0.27, 0]}>
        <boxGeometry args={[1.55, 0.16, 0.34]} />
        <meshStandardMaterial color="#c48b58" roughness={0.68} />
      </mesh>
      <mesh castShadow position={[0, 0.65, -0.18]} rotation-x={-0.25}>
        <boxGeometry args={[1.55, 0.14, 0.24]} />
        <meshStandardMaterial color="#bc7e4b" roughness={0.7} />
      </mesh>
      {[-0.58, 0.58].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh castShadow position={[0, 0.04, -0.12]}>
            <cylinderGeometry args={[0.035, 0.035, 0.46, 8]} />
            <meshStandardMaterial color="#7a553d" />
          </mesh>
          <mesh castShadow position={[0, 0.04, 0.12]}>
            <cylinderGeometry args={[0.035, 0.035, 0.46, 8]} />
            <meshStandardMaterial color="#7a553d" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Lamp({ position }: { position: readonly [number, number, number] }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.035, 0.05, 1.1, 12]} />
        <meshStandardMaterial color="#6f5a43" roughness={0.55} />
      </mesh>
      <mesh castShadow position={[0, 1.18, 0]}>
        <sphereGeometry args={[0.18, 18, 18]} />
        <meshStandardMaterial color="#ffd98f" emissive="#ffbc5a" emissiveIntensity={0.75} roughness={0.38} />
      </mesh>
      <pointLight position={[0, 1.18, 0]} intensity={0.58} distance={4.8} color="#ffd9a0" />
    </group>
  )
}

function Companion({ profile, mood, speechText, onCompanionClick }: GardenSceneProps) {
  const group = useRef<THREE.Group>(null)

  useFrame(({ clock, pointer }) => {
    if (!group.current) return
    const t = clock.elapsedTime
    group.current.position.y = Math.sin(t * 1.8) * 0.035
    group.current.rotation.y = pointer.x * 0.18 + Math.sin(t * 0.7) * 0.06
  })

  const expressionColor = mood === 'thinking' ? '#7d9fd4' : mood === 'speaking' ? '#e9a1b1' : '#51352d'
  const shownText = speechText.trim().length > 52 ? `${speechText.trim().slice(0, 52)}...` : speechText.trim()
  const skinColor = profile.skinColor || '#f2c9a7'
  const hairColor = profile.hairColor || '#6f4a36'
  const outfitColor = profile.outfitColor || '#8fb5d9'
  const accessoryColor = profile.accessoryColor || '#f4a6b8'

  return (
    <group ref={group} position={[0.25, 0, 0.15]} onClick={(event) => {
      event.stopPropagation()
      onCompanionClick()
    }}>
      <mesh castShadow position={[0, 0.46, 0]}>
        <sphereGeometry args={[0.32, 24, 20]} />
        <meshStandardMaterial color={outfitColor} roughness={0.72} />
      </mesh>
      <mesh castShadow position={[0, 0.21, 0]} scale={[0.82, 0.9, 0.82]}>
        <sphereGeometry args={[0.3, 24, 20]} />
        <meshStandardMaterial color={outfitColor} roughness={0.72} />
      </mesh>
      <mesh castShadow position={[0, 1.0, 0]}>
        <sphereGeometry args={[0.35, 28, 28]} />
        <meshStandardMaterial color={skinColor} roughness={0.66} />
      </mesh>
      <mesh castShadow position={[0, 1.16, -0.03]}>
        <sphereGeometry args={[0.37, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.46]} />
        <meshStandardMaterial color={hairColor} roughness={0.8} />
      </mesh>
      <mesh castShadow position={[0.2, 1.27, 0.08]} rotation-z={0.45}>
        <sphereGeometry args={[0.085, 12, 10]} />
        <meshStandardMaterial color={accessoryColor} roughness={0.62} />
      </mesh>
      {[-0.12, 0.12].map((x) => (
        <mesh key={x} position={[x, 1.02, 0.31]}>
          <sphereGeometry args={[0.033, 10, 10]} />
          <meshStandardMaterial color={expressionColor} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0.91, 0.33]}>
        <boxGeometry args={[0.13, 0.018, 0.014]} />
        <meshStandardMaterial color={expressionColor} />
      </mesh>
      <mesh castShadow position={[-0.33, 0.54, 0.02]} rotation-z={0.48}>
        <cylinderGeometry args={[0.055, 0.065, 0.34, 10]} />
        <meshStandardMaterial color={skinColor} roughness={0.65} />
      </mesh>
      <mesh castShadow position={[0.33, 0.54, 0.02]} rotation-z={-0.48}>
        <cylinderGeometry args={[0.055, 0.065, 0.34, 10]} />
        <meshStandardMaterial color={skinColor} roughness={0.65} />
      </mesh>
      {shownText && (
        <Html position={[0, 1.66, 0.08]} center transform distanceFactor={9} zIndexRange={[18, 0]}>
          <div className="pointer-events-none max-w-[240px] rounded-[18px] border border-white/60 bg-[#fff7e7]/95 px-3 py-2 text-center text-[11px] leading-5 text-[#4a3729] shadow-[0_8px_24px_rgba(120,90,50,0.14)]">
            {shownText}
          </div>
        </Html>
      )}
    </group>
  )
}

function SceneContents(props: GardenSceneProps) {
  const flowerColors = useMemo(() => ['#f4a6b8', '#f7c66b', '#d79be8', '#f09a83', '#fff0a8'], [])

  return (
    <>
      <color attach="background" args={['#f8dceb']} />
      <ambientLight intensity={0.8} />
      <hemisphereLight intensity={0.9} color="#fff5e6" groundColor="#b7d39b" />
      <directionalLight castShadow position={[4.2, 7.5, 5]} intensity={1.35} shadow-mapSize={[1024, 1024]} />
      <Ground />
      <Bench />
      <Lamp position={[-3.7, 0, 1.55]} />
      <Lamp position={[3.55, 0, -1.55]} />
      {flowerPositions.map((position, index) => (
        <Flower key={`${position[0]}-${position[2]}`} position={position} color={flowerColors[index % flowerColors.length]} />
      ))}
      {grassPositions.map((position, index) => (
        <GrassBlade key={index} position={position} index={index} />
      ))}
      <Companion {...props} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enablePan
        enableZoom
        minZoom={38}
        maxZoom={120}
        minPolarAngle={0.36}
        maxPolarAngle={1.2}
        target={[0, 0.65, 0]}
      />
    </>
  )
}

export default function GardenScene(props: GardenSceneProps) {
  return (
    <Canvas
      dpr={[1, 1.8]}
      orthographic
      shadows
      camera={{ position: [6.2, 5.3, 7.2], zoom: 68, near: 0.1, far: 80 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      onCreated={({ camera }) => {
        camera.lookAt(0, 0.65, 0)
        camera.updateProjectionMatrix()
      }}
    >
      <Suspense fallback={null}>
        <SceneContents {...props} />
      </Suspense>
    </Canvas>
  )
}
