"use client"

import { useEffect, useRef } from "react"
import { Line } from "@react-three/drei"
import * as THREE from "three"
import { invalidate } from "@react-three/fiber"

export function FocalPlaneFrame({
  width,
  height,
  position,
  color,
  label,
  imageUrl,
  opacity = 0.5,
}: {
  width: number
  height: number
  position: [number, number, number]
  color: string
  label: string
  imageUrl?: string
  opacity?: number
}) {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 1
  const halfW = safeWidth / 2
  const halfH = safeHeight / 2

  const safePosition: [number, number, number] = [
    Number.isFinite(position[0]) ? position[0] : 0,
    Number.isFinite(position[1]) ? position[1] : 0,
    Number.isFinite(position[2]) ? position[2] : -5,
  ]

  // Ref-based texture loading
  const meshRef = useRef<THREE.Mesh>(null)
  const loadedUrlRef = useRef<string | null>(null)
  const loadingRef = useRef(false)

  useEffect(() => {
    if (!imageUrl || imageUrl === loadedUrlRef.current || loadingRef.current) return

    loadingRef.current = true
    const loader = new THREE.TextureLoader()

    loader.load(
      imageUrl,
      (loadedTexture) => {
        loadedUrlRef.current = imageUrl
        loadingRef.current = false

        if (meshRef.current) {
          const material = meshRef.current.material as THREE.MeshBasicMaterial
          material.map = loadedTexture
          material.needsUpdate = true
          invalidate()
        }
      },
      undefined,
      () => {
        loadingRef.current = false
      },
    )
  }, [imageUrl])

  const framePoints: [number, number, number][] = [
    [-halfW, halfH, 0],
    [halfW, halfH, 0],
    [halfW, -halfH, 0],
    [-halfW, -halfH, 0],
    [-halfW, halfH, 0],
  ]

  return (
    <group position={safePosition}>
      <Line points={framePoints} color={color} lineWidth={2} />

      {imageUrl && opacity > 0 && (
        <mesh ref={meshRef}>
          <planeGeometry args={[safeWidth, safeHeight]} />
          <meshBasicMaterial transparent opacity={opacity * 0.5} side={THREE.DoubleSide} />
        </mesh>
      )}

      <Line
        points={[
          [-halfW, 0, 0],
          [halfW, 0, 0],
        ]}
        color={color}
        lineWidth={1}
        transparent
        opacity={0.5}
      />
      <Line
        points={[
          [0, -halfH, 0],
          [0, halfH, 0],
        ]}
        color={color}
        lineWidth={1}
        transparent
        opacity={0.5}
      />
    </group>
  )
}
