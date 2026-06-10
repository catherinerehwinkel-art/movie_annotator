"use client"

import { useEffect, useRef, useMemo } from "react"
import { Html, Line } from "@react-three/drei"
import * as THREE from "three"
import { invalidate } from "@react-three/fiber"

export function GroundTruthFrame({
  imageUrl,
  opacity = 0.7,
  horizonPercent = 50,
  heightFromGround = 0,
  aspectRatio = 16 / 9,
  frameWidth,
  frameHeight,
  verticalOffset = 0,
  centerRayTilt,
  frameHorizonPercent = 50,
  vanishingPointPercent = 50,
  fovVertical = 30,
  fovHorizontal = 45,
  distance = 5,
}: {
  imageUrl: string
  opacity?: number
  horizonPercent?: number
  heightFromGround?: number
  aspectRatio?: number
  frameWidth: number
  frameHeight?: number
  verticalOffset?: number
  centerRayTilt?: number | null
  frameHorizonPercent?: number
  vanishingPointPercent?: number
  fovVertical?: number
  fovHorizontal?: number
  distance?: number
}) {
  // Safe value extraction
  const safeFrameWidth = Number.isFinite(frameWidth) && frameWidth > 0 ? frameWidth : 6
  const safeAspectRatio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 16 / 9
  const safeFrameHorizonPercent = Number.isFinite(frameHorizonPercent) ? frameHorizonPercent : 50
  const safeVanishingPointPercent = Number.isFinite(vanishingPointPercent) ? vanishingPointPercent : 50
  const safeFovVertical = Number.isFinite(fovVertical) && fovVertical > 0 ? fovVertical : 30
  const safeFovHorizontal = Number.isFinite(fovHorizontal) && fovHorizontal > 0 ? fovHorizontal : 45
  const safeVerticalOffset = Number.isFinite(verticalOffset) ? verticalOffset : 0
  const safeHeightFromGround = Number.isFinite(heightFromGround) ? heightFromGround : 0
  const safeDistance = Number.isFinite(distance) && distance > 0 ? distance : 5

  const baseWidth = safeFrameWidth
  const baseHeight = Number.isFinite(frameHeight) && frameHeight! > 0 ? frameHeight! : safeFrameWidth / safeAspectRatio

  // Position offset only applies vertical adjustment within the frame
  const yOffset = safeVerticalOffset

  // Only calculate horizon/VP offsets for visual indicators
  const { horizonYOffset, vpXOffset } = useMemo(() => {
    const hYOffset = ((50 - safeFrameHorizonPercent) / 50) * (baseHeight / 2)
    const vpXOff = ((safeVanishingPointPercent - 50) / 50) * (baseWidth / 2)

    return {
      horizonYOffset: Number.isFinite(hYOffset) ? hYOffset : 0,
      vpXOffset: Number.isFinite(vpXOff) ? vpXOff : 0,
    }
  }, [safeFrameHorizonPercent, safeVanishingPointPercent, baseWidth, baseHeight])

  const meshRef = useRef<THREE.Mesh>(null)
  const textureRef = useRef<THREE.Texture | null>(null)

  useEffect(() => {
    if (!imageUrl) return

    const loader = new THREE.TextureLoader()
    loader.crossOrigin = "anonymous"
    loader.load(
      imageUrl,
      (loadedTexture) => {
        loadedTexture.colorSpace = THREE.SRGBColorSpace
        textureRef.current = loadedTexture

        if (meshRef.current) {
          const material = meshRef.current.material as THREE.MeshBasicMaterial
          material.map = loadedTexture
          material.needsUpdate = true
          invalidate()
        }
      },
      undefined,
      (error) => {
        console.error("Failed to load texture:", error)
      },
    )

    return () => {
      if (textureRef.current) {
        textureRef.current.dispose()
        textureRef.current = null
      }
    }
  }, [imageUrl])

  const halfW = baseWidth / 2
  const halfH = baseHeight / 2

  if (!Number.isFinite(halfW) || !Number.isFinite(halfH) || halfW <= 0 || halfH <= 0) {
    return null
  }

  // Pre-calculated line points
  const framePoints: [number, number, number][] = [
    [-halfW, halfH, 0],
    [halfW, halfH, 0],
    [halfW, -halfH, 0],
    [-halfW, -halfH, 0],
    [-halfW, halfH, 0],
  ]
  const horizonPoints: [number, number, number][] = [
    [-halfW, horizonYOffset, 0.002],
    [halfW, horizonYOffset, 0.002],
  ]
  const vpDiamondPoints: [number, number, number][] = [
    [0, 0.15, 0],
    [0.15, 0, 0],
    [0, -0.15, 0],
    [-0.15, 0, 0],
    [0, 0.15, 0],
  ]

  return (
    <group position={[0, yOffset, -safeDistance]}>
      {/* Image texture mesh - material updated via ref */}
      <mesh ref={meshRef} position={[0, 0, -0.001]}>
        <planeGeometry args={[baseWidth, baseHeight]} />
        <meshBasicMaterial transparent opacity={opacity} side={THREE.DoubleSide} />
      </mesh>

      {/* Frame border */}
      <Line points={framePoints} color="#fbbf24" lineWidth={3} />

      {/* Horizon Line */}
      <Line points={horizonPoints} color="#22d3ee" lineWidth={3} />

      {/* VP marker */}
      <group position={[vpXOffset, horizonYOffset, 0.003]}>
        <Line points={vpDiamondPoints} color="#f97316" lineWidth={3} />
        <Line
          points={[
            [0, 0.25, 0],
            [0, -0.25, 0],
          ]}
          color="#f97316"
          lineWidth={2}
        />
        <Line
          points={[
            [-0.25, 0, 0],
            [0.25, 0, 0],
          ]}
          color="#f97316"
          lineWidth={2}
        />
      </group>

      {/* FOV info label */}
      <Html position={[halfW + 0.3, halfH, 0]} style={{ pointerEvents: "none" }}>
        <div className="bg-black/80 px-2 py-1 rounded text-[10px] text-cyan-400 whitespace-nowrap border border-cyan-500/30">
          H-FOV: {safeFovHorizontal.toFixed(1)}° V-FOV: {safeFovVertical.toFixed(1)}°
        </div>
      </Html>
    </group>
  )
}
