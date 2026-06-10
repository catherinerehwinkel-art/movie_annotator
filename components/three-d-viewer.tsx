"use client"
import { useMemo, useState, useEffect, useRef } from "react"
import { Canvas } from "@react-three/fiber"
import { OrbitControls, Html, PerspectiveCamera, Line } from "@react-three/drei"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import type { VideoFrame, Annotation, SceneAnalysis, CameraAttributes, SpatialFeature } from "@/lib/types"
import { calculateFOV } from "@/lib/types"
import { CameraAttributesEditor, DEFAULT_CAMERA_ATTRIBUTES } from "./camera-attributes-editor"
import * as THREE from "three"
import { Button } from "@/components/ui/button"
import type { Scene3D } from "@/app/actions/lift-2d-to-3d"

interface ThreeDViewerProps {
  frame: VideoFrame
  annotations: Annotation[]
  sceneAnalysis?: SceneAnalysis | null
  cameraAttributes?: CameraAttributes
  onCameraAttributesChange?: (attrs: CameraAttributes) => void
  isReadOnly?: boolean
  scene3D?: Scene3D | null
  visibilitySettings?: {
    filmOverlay: boolean
    voxelGrid: boolean
    shotCamera: boolean
    focalDofPlanes: boolean
    userAnnotations: boolean
    aiSpatialBoxes: boolean
    groundTruthFrame: boolean
  }
  filmOverlayOpacity?: number
  isVisible?: boolean
}

interface Frame {
  imageUrl?: string
}

function annotation2DTo3D(
  xPercent: number,
  yPercent: number,
  depth = 5,
  planeWidth = 0.7,
  planeHeight = 0.39,
  groundTruthOffset = 1.2,
): [number, number, number] {
  const normalizedX = (xPercent / 100 - 0.5) * planeWidth
  const normalizedY = (0.5 - yPercent / 100) * planeHeight + groundTruthOffset
  const zPosition = -depth
  return [normalizedX, normalizedY, zPosition]
}

function UserAnnotationMarker({
  annotation,
  isSelected,
  onClick,
  groundTruthWidth = 0.7,
  groundTruthHeight = 0.39,
  groundTruthOffset = 1.2,
  globalDepthScale = 1.0,
  globalSizeScale = 1.0,
}: {
  annotation: Annotation
  isSelected?: boolean
  onClick?: () => void
  groundTruthWidth?: number
  groundTruthHeight?: number
  groundTruthOffset?: number
  globalDepthScale?: number
  globalSizeScale?: number
}) {
  const [isHovered, setIsHovered] = useState(false)
  const baseDepth = annotation.depth ?? 5
  const scaledDepth = baseDepth * globalDepthScale
  const [x, y, z] = annotation2DTo3D(
    annotation.x,
    annotation.y,
    scaledDepth,
    groundTruthWidth,
    groundTruthHeight,
    groundTruthOffset,
  )
  const depthScale = 0.8 + scaledDepth / 20
  const scale = depthScale * globalSizeScale
  const inferredHeight = annotation.heightOverride ?? annotation.inferredHeight
  const inferredWidth = annotation.widthOverride ?? annotation.inferredWidth
  return (
    <group position={[x, y, z]}>
      <mesh onClick={onClick}>
        <sphereGeometry args={[0.05 * scale, 16, 16]} />
        <meshStandardMaterial
          color={isSelected ? "#22c55e" : "#3b82f6"}
          emissive={isSelected ? "#22c55e" : "#3b82f6"}
          emissiveIntensity={0.6}
        />
      </mesh>
      <mesh rotation={[0, 0, 0]}>
        <torusGeometry args={[0.08 * scale, 0.015, 8, 24]} />
        <meshBasicMaterial color={isSelected ? "#22c55e" : "#60a5fa"} transparent opacity={0.8} />
      </mesh>
      <Line
        points={[
          [0, 0, 0],
          [0, 0, -z],
        ]}
        color="#3b82f6"
        lineWidth={1}
        dashed
        dashSize={0.1}
        gapSize={0.05}
      />
      <Html position={[0.1 * scale, 0.08 * scale, 0]} center={false} style={{ pointerEvents: "auto" }}>
        <div
          className="cursor-pointer"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onClick={onClick}
        >
          {isHovered ? (
            <div className="rounded-md bg-blue-600/90 px-2 py-1 text-xs text-white shadow-lg backdrop-blur-sm whitespace-nowrap">
              <div className="font-medium">{annotation.label || "Annotation"}</div>
              <div className="text-blue-200 text-[10px]">Depth: {scaledDepth.toFixed(2)}m</div>
              {inferredHeight && <div className="text-blue-200 text-[10px]">Height: {inferredHeight.toFixed(2)}m</div>}
              {inferredWidth && <div className="text-blue-200 text-[10px]">Width: {inferredWidth.toFixed(2)}m</div>}
              {annotation.depthZone && (
                <div className="text-blue-300 text-[10px] capitalize">{annotation.depthZone}</div>
              )}
              {annotation.text && (
                <div className="text-blue-100 text-[10px] max-w-[120px] truncate">{annotation.text}</div>
              )}
            </div>
          ) : (
            <CrosshairIndicator color={isSelected ? "#22c55e" : "#3b82f6"} selected={isSelected} />
          )}
        </div>
      </Html>
    </group>
  )
}

function ShotCamera({
  frame,
  cameraAttributes,
  showFilm = true,
  showFrustum = true,
  showInfo = true,
  showFocalPlanes = true,
  color = "#fbbf24",
  filmOpacity = 0.7,
  groundTruthCenter,
}: {
  frame: Frame
  cameraAttributes?: CameraAttributes
  showFilm?: boolean
  showFrustum?: boolean
  showInfo?: boolean
  showFocalPlanes?: boolean
  color?: string
  filmOpacity?: number
  groundTruthCenter?: [number, number, number]
}) {
  const safeFocalLength = cameraAttributes?.focalLength ?? 35 // Default 35mm
  const safeSensorWidth = cameraAttributes?.sensorWidth ?? 36 // Full frame 36mm
  const safeSensorHeight = cameraAttributes?.sensorHeight ?? 24 // Full frame 24mm

  const fov = cameraAttributes
    ? {
        horizontal: cameraAttributes.calculatedHFov ?? calculateFOV(safeFocalLength, safeSensorWidth),
        vertical: cameraAttributes.calculatedVFov ?? calculateFOV(safeFocalLength, safeSensorHeight),
      }
    : { horizontal: 54, vertical: 37 } // Default for 35mm on full frame

  const safeHFov = Number.isFinite(fov.horizontal) ? fov.horizontal : 54
  const safeVFov = Number.isFinite(fov.vertical) ? fov.vertical : 37

  const aperture = cameraAttributes?.aperture ?? 2.8
  const focusDistance = cameraAttributes?.focusDistance ?? 5
  const focalLengthMm = safeFocalLength

  // Circle of confusion for 35mm full frame: ~0.03mm
  const circleOfConfusion = 0.03 // mm

  // Hyperfocal distance formula: H = f² / (N × c)
  // where f = focal length in mm, N = f-number (aperture), c = CoC in mm
  // Result is in mm, so divide by 1000 to get meters
  const hyperfocalDistanceMm = (focalLengthMm * focalLengthMm) / (aperture * circleOfConfusion)
  const hyperfocalDistance = hyperfocalDistanceMm / 1000 // Convert to meters

  // Depth of field formulas (all distances in meters):
  // Near limit: Dn = s × (H - f/1000) / (H + s - 2×f/1000)
  // For practical photography where s >> f, simplifies to: Dn ≈ s × H / (H + s)
  // Far limit:  Df = s × (H - f/1000) / (H - s + f/1000)
  // Simplifies to: Df ≈ s × H / (H - s) when H > s, else infinity

  // Near DoF limit
  const calculatedDofNear = (focusDistance * hyperfocalDistance) / (hyperfocalDistance + focusDistance)

  // Far DoF limit
  let calculatedDofFar: number
  if (hyperfocalDistance <= focusDistance) {
    calculatedDofFar = Number.POSITIVE_INFINITY
  } else {
    calculatedDofFar = (focusDistance * hyperfocalDistance) / (hyperfocalDistance - focusDistance)
  }

  // Use calculated values, with sanity bounds
  const dofNear = Math.max(0.1, Number.isFinite(calculatedDofNear) ? calculatedDofNear : focusDistance * 0.9)
  const dofFar = Math.min(1000, Number.isFinite(calculatedDofFar) ? calculatedDofFar : focusDistance * 1.5)

  // The vanishing point vertical position can be derived from frameHorizonPercent
  const frameHorizonPercent = cameraAttributes?.groundTruthFrame?.frameHorizonPercent ?? 50
  const vanishingPointHorizontal = cameraAttributes?.groundTruthFrame?.vanishingPointPercent ?? 50
  const verticalFov = safeVFov
  const horizontalFov = safeHFov

  // Vertical tilt: if horizon is below center (>50%), camera tilts down (negative pitch)
  // The offset from center (in %) maps to an angle offset proportional to half the FOV
  // When horizon is at 60%, camera should tilt down to place horizon lower in frame
  const hlOffsetFromCenter = (frameHorizonPercent - 50) / 100 // -0.5 to +0.5
  const derivedTiltDeg = -hlOffsetFromCenter * verticalFov // Negative because looking down = positive horizon %

  // Horizontal pan: if VP is right of center (>50%), camera pans right
  const vpOffsetFromCenter = (vanishingPointHorizontal - 50) / 100 // -0.5 to +0.5
  const derivedPanDeg = -vpOffsetFromCenter * horizontalFov // Negative because looking right = positive VP %

  // Use explicit centerRayTilt if provided, otherwise use derived value
  const centerRayTiltRad = THREE.MathUtils.degToRad(cameraAttributes?.groundTruthFrame?.centerRayTilt ?? derivedTiltDeg)
  const centerRayPanRad = THREE.MathUtils.degToRad(derivedPanDeg)

  const cameraDistance = cameraAttributes?.position?.z ?? 5
  // Camera position: at positive Z, looking toward origin
  const cameraPosition: [number, number, number] = [
    cameraAttributes?.position?.x ?? 0,
    cameraAttributes?.position?.y ?? 0,
    cameraDistance,
  ]

  // The "Rectify to GT Frame" toggle in the editor already sets rotation.tilt/pan to the derived values
  const cameraTiltDeg = cameraAttributes?.rotation?.tilt ?? 0
  const cameraTiltRad = THREE.MathUtils.degToRad(cameraTiltDeg)
  const cameraPanDeg = cameraAttributes?.rotation?.pan ?? 0
  const cameraPanRad = THREE.MathUtils.degToRad(cameraPanDeg)
  const cameraRollDeg = cameraAttributes?.rotation?.roll ?? 0
  const cameraRollRad = THREE.MathUtils.degToRad(cameraRollDeg)

  const isRectified = cameraAttributes?.rectifyToGTFrame === true

  // When rectified, use derived angles directly
  // When not rectified, use manual slider values only (no auto-addition of derived angles)
  const effectiveTiltRad = isRectified ? THREE.MathUtils.degToRad(derivedTiltDeg) : cameraTiltRad
  const effectivePanRad = isRectified ? THREE.MathUtils.degToRad(derivedPanDeg) : cameraPanRad

  const rotation: [number, number, number] = [
    effectiveTiltRad, // X rotation (pitch/tilt)
    effectivePanRad, // Y rotation (yaw/pan)
    cameraRollRad, // Z rotation (roll)
  ]

  console.log("[v0] ShotCamera DoF:", {
    aperture,
    focalLengthMm,
    hyperfocalDistance: hyperfocalDistance.toFixed(2) + "m",
    focusDistance,
    dofNear: dofNear.toFixed(2) + "m",
    dofFar: dofFar.toFixed(2) + "m",
  })

  console.log("[v0] ShotCamera rotation:", {
    frameHorizonPercent,
    vanishingPointHorizontal,
    derivedTiltDeg: derivedTiltDeg.toFixed(2),
    derivedPanDeg: derivedPanDeg.toFixed(2),
    isRectified,
    effectiveTiltDeg: THREE.MathUtils.radToDeg(effectiveTiltRad).toFixed(2),
    effectivePanDeg: THREE.MathUtils.radToDeg(effectivePanRad).toFixed(2),
  })

  const frustumGeometry = useMemo(() => {
    const hFovRad = THREE.MathUtils.degToRad(safeHFov / 2)
    const vFovRad = THREE.MathUtils.degToRad(safeVFov / 2)
    const tanH = Math.tan(hFovRad)
    const tanV = Math.tan(vFovRad)

    const focalDistance = focusDistance

    const filmHalfW = tanH * focalDistance
    const filmHalfH = tanV * focalDistance
    const dofNearHalfW = tanH * dofNear
    const dofNearHalfH = tanV * dofNear
    const dofFarHalfW = tanH * dofFar
    const dofFarHalfH = tanV * dofFar

    return {
      near: {
        topLeft: [-dofNearHalfW, dofNearHalfH, -dofNear] as [number, number, number],
        topRight: [dofNearHalfW, dofNearHalfH, -dofNear] as [number, number, number],
        bottomLeft: [-dofNearHalfW, -dofNearHalfH, -dofNear] as [number, number, number],
        bottomRight: [dofNearHalfW, -dofNearHalfH, -dofNear] as [number, number, number],
      },
      far: {
        topLeft: [-dofFarHalfW, dofFarHalfH, -dofFar] as [number, number, number],
        topRight: [dofFarHalfW, dofFarHalfH, -dofFar] as [number, number, number],
        bottomLeft: [-dofFarHalfW, -dofFarHalfH, -dofFar] as [number, number, number],
        bottomRight: [dofFarHalfW, -dofFarHalfH, -dofFar] as [number, number, number],
      },
      filmFrame: {
        width: filmHalfW * 2,
        height: filmHalfH * 2,
        distance: focalDistance,
      },
      dofNearPlane: {
        distance: dofNear,
        width: dofNearHalfW * 2,
        height: dofNearHalfH * 2,
      },
      dofFarPlane: {
        distance: dofFar,
        width: dofFarHalfW * 2,
        height: dofFarHalfH * 2,
      },
      tanH,
      tanV,
    }
  }, [safeHFov, safeVFov, dofNear, dofFar, focusDistance, aperture, focalLengthMm])

  const rayExtension = 15
  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  const loadedUrlRef = useRef<string | null>(null)

  useEffect(() => {
    if (frame.imageUrl && frame.imageUrl !== loadedUrlRef.current) {
      loadedUrlRef.current = frame.imageUrl
      const loader = new THREE.TextureLoader()
      loader.load(frame.imageUrl, (loadedTexture) => {
        loadedTexture.needsUpdate = false
        setTexture(loadedTexture)
      })
    }
  }, [frame.imageUrl])

  return (
    <group>
      <group position={cameraPosition} rotation={rotation}>
        <mesh>
          <boxGeometry args={[0.4, 0.3, 0.5]} />
          <meshStandardMaterial color="#4a5568" />
        </mesh>
        <mesh position={[0, 0, -0.35]}>
          <cylinderGeometry args={[0.15, 0.18, 0.2, 16]} rotation={[Math.PI / 2, 0, 0]} />
          <meshStandardMaterial color="#2d3748" />
        </mesh>

        {showInfo && (
          <HoverLabel
            color="cyan"
            label="Shot Camera"
            details={`FOV: ${safeHFov.toFixed(1)}° × ${safeVFov.toFixed(1)}°${cameraAttributes ? ` | ${cameraAttributes.focalLength}mm f/${cameraAttributes.aperture}` : ""}`}
            position={[0.5, 0.4, 0]}
          />
        )}

        {showFocalPlanes && (
          <FocalPlaneFrame
            width={frustumGeometry.filmFrame.width}
            height={frustumGeometry.filmFrame.height}
            position={[0, 0, -frustumGeometry.filmFrame.distance]}
            color="#f472b6"
            label="Focal Plane Frame"
            imageUrl={frame.imageUrl}
            opacity={showFilm ? filmOpacity : 0.5}
          />
        )}

        {showFrustum && (
          <>
            <Line
              points={[
                [0, 0, 0],
                [-frustumGeometry.tanH * rayExtension, frustumGeometry.tanV * rayExtension, -rayExtension],
              ]}
              color="#fbbf24"
              lineWidth={1}
              dashed
              dashSize={0.3}
              gapSize={0.15}
            />
            <Line
              points={[
                [0, 0, 0],
                [0, 0, -rayExtension * 2],
              ]}
              color="#ffffff"
              lineWidth={2}
            />
            <mesh position={[0, 0, 0]}>
              <sphereGeometry args={[0.1, 8, 8]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <Html position={[0.5, 0, -rayExtension * 0.5]} center>
              <div
                className="px-2 py-1 rounded text-xs font-mono whitespace-nowrap pointer-events-none"
                style={{ backgroundColor: "rgba(255,255,255,0.9)", color: "#000" }}
              >
                {cameraTiltDeg >= 0 ? "↑" : "↓"} {Math.abs(cameraTiltDeg).toFixed(1)}° ({cameraTiltRad.toFixed(3)} rad)
              </div>
            </Html>
            <Line
              points={[
                [0, 0, 0],
                [frustumGeometry.tanH * rayExtension, frustumGeometry.tanV * rayExtension, -rayExtension],
              ]}
              color="#fbbf24"
              lineWidth={1}
              dashed
              dashSize={0.3}
              gapSize={0.15}
            />
            <Line
              points={[
                [0, 0, 0],
                [-frustumGeometry.tanH * rayExtension, -frustumGeometry.tanV * rayExtension, -rayExtension],
              ]}
              color="#fbbf24"
              lineWidth={1}
              dashed
              dashSize={0.3}
              gapSize={0.15}
            />
            <Line
              points={[
                [0, 0, 0],
                [frustumGeometry.tanH * rayExtension, -frustumGeometry.tanV * rayExtension, -rayExtension],
              ]}
              color="#fbbf24"
              lineWidth={1}
              dashed
              dashSize={0.3}
              gapSize={0.15}
            />
            <Line
              points={[
                frustumGeometry.near.topLeft,
                frustumGeometry.near.topRight,
                frustumGeometry.near.bottomRight,
                frustumGeometry.near.bottomLeft,
                frustumGeometry.near.topLeft,
              ]}
              color="#22c55e"
              lineWidth={2}
            />
            <Line
              points={[
                frustumGeometry.far.topLeft,
                frustumGeometry.far.topRight,
                frustumGeometry.far.bottomRight,
                frustumGeometry.far.bottomLeft,
                frustumGeometry.far.topLeft,
              ]}
              color="#3b82f6"
              lineWidth={2}
            />
            <Line points={[frustumGeometry.near.topLeft, frustumGeometry.far.topLeft]} color="#fbbf24" lineWidth={1} />
            <Line
              points={[frustumGeometry.near.topRight, frustumGeometry.far.topRight]}
              color="#fbbf24"
              lineWidth={1}
            />
            <Line
              points={[frustumGeometry.near.bottomLeft, frustumGeometry.far.bottomLeft]}
              color="#fbbf24"
              lineWidth={1}
            />
            <Line
              points={[frustumGeometry.near.bottomRight, frustumGeometry.far.bottomRight]}
              color="#fbbf24"
              lineWidth={1}
            />
          </>
        )}

        <FocalPlaneFrame
          width={frustumGeometry.dofNearPlane.width}
          height={frustumGeometry.dofNearPlane.height}
          position={[0, 0, -frustumGeometry.dofNearPlane.distance]}
          color="#22c55e"
          label="Near DOF Frame"
          imageUrl={frame.imageUrl}
          opacity={0.4}
        />
        <HoverLabel
          color="green"
          label={`Near DOF | ${frustumGeometry.dofNearPlane.distance.toFixed(1)}m`}
          sublabel={`${frustumGeometry.dofNearPlane.width.toFixed(2)}m × ${frustumGeometry.dofNearPlane.height.toFixed(2)}m`}
          position={[0, -frustumGeometry.dofNearPlane.height / 2 - 0.5, -frustumGeometry.dofNearPlane.distance]}
        />

        <FocalPlaneFrame
          width={frustumGeometry.dofFarPlane.width}
          height={frustumGeometry.dofFarPlane.height}
          position={[0, 0, -frustumGeometry.dofFarPlane.distance]}
          color="#ef4444"
          label="Far DOF Frame"
          imageUrl={frame.imageUrl}
          opacity={0.4}
        />
        <HoverLabel
          color="red"
          label={`Far DOF | ${frustumGeometry.dofFarPlane.distance.toFixed(1)}m`}
          sublabel={`${frustumGeometry.dofFarPlane.width.toFixed(2)}m × ${frustumGeometry.dofFarPlane.height.toFixed(2)}m`}
          position={[0, -frustumGeometry.dofFarPlane.height / 2 - 0.5, -frustumGeometry.dofFarPlane.distance]}
        />
      </group>
    </group>
  )
}

function Scene({
  frame,
  annotations,
  sceneAnalysis,
  cameraAttributes,
  filmOpacity,
  showFilm,
  showGrid,
  showSpatialBoxes,
  showUserAnnotations,
  showCamera,
  showFocalPlane,
  selectedAnnotationId,
  onSelectAnnotation,
  showGroundTruth,
  scene3D,
}: {
  frame: VideoFrame
  annotations: Annotation[]
  sceneAnalysis?: SceneAnalysis | null
  cameraAttributes?: CameraAttributes
  filmOpacity: number
  showFilm: boolean
  showGrid: boolean
  showSpatialBoxes: boolean
  showUserAnnotations: boolean
  showCamera: boolean
  showFocalPlane: boolean
  selectedAnnotationId?: string
  onSelectAnnotation?: (id: string) => void
  showGroundTruth?: boolean
  scene3D?: Scene3D | null
}) {
  const cameraFov = cameraAttributes
    ? {
        horizontal:
          cameraAttributes.calculatedHFov ?? calculateFOV(cameraAttributes.focalLength, cameraAttributes.sensorWidth),
        vertical:
          cameraAttributes.calculatedVFov ?? calculateFOV(cameraAttributes.focalLength, cameraAttributes.sensorHeight),
      }
    : {
        horizontal: sceneAnalysis?.fovAttributes?.horizontalFOV ?? 45,
        vertical: sceneAnalysis?.fovAttributes?.verticalFOV ?? 30,
      }

  const depthRange = sceneAnalysis?.depthRange ?? "1.5m-8m"
  const depthMatch = depthRange.match(/([\d.]+)m?[^\d]+([\d.]+)m?/)
  const nearPlane = cameraAttributes?.dofNear ?? (depthMatch ? Number.parseFloat(depthMatch[1]) : 1.5)
  const farPlane = cameraAttributes?.dofFar ?? (depthMatch ? Number.parseFloat(depthMatch[2]) : 8)

  const subjectScale = cameraAttributes?.groundTruthFrame?.subjectScale ?? 1.0
  const defaultGroundTruthWidth = 0.7
  const defaultGroundTruthHeight = 0.7 / (16 / 9)

  const baseWidth =
    cameraAttributes?.groundTruthFrame?.widthOverride ??
    cameraAttributes?.groundTruthFrame?.inferredWidth ??
    defaultGroundTruthWidth
  const baseHeight =
    cameraAttributes?.groundTruthFrame?.heightOverride ??
    cameraAttributes?.groundTruthFrame?.inferredHeight ??
    defaultGroundTruthHeight

  const groundTruthWidth = baseWidth * subjectScale
  const groundTruthHeight = baseHeight * subjectScale

  // For a standing person, subjectScale=1.0 means ~1.7m tall
  // Medium shot frames waist-to-head, so center is at ~70% of subject height
  const subjectHeight = subjectScale * 1.7 // meters (average human height scaled)
  const subjectCenterY = subjectHeight * 0.7 // ~70% up for medium shot framing (chest/face level)

  // Use explicit verticalOffset only if it's been meaningfully set (not just default 0)
  // Otherwise use calculated subject center for proper mise-en-scene positioning
  const explicitOffset = cameraAttributes?.groundTruthFrame?.verticalOffset
  const verticalOffset = explicitOffset !== undefined && explicitOffset !== 0 ? explicitOffset : subjectCenterY

  console.log("[v0] GT Frame verticalOffset:", {
    subjectScale,
    subjectHeight,
    subjectCenterY,
    explicitOffset,
    finalVerticalOffset: verticalOffset,
  })

  const aspectRatio = cameraAttributes
    ? cameraAttributes.sensorWidth / cameraAttributes.sensorHeight
    : (sceneAnalysis?.fovAttributes?.horizontalFOV ?? 45) / (sceneAnalysis?.fovAttributes?.verticalFOV ?? 30)

  const frameHorizonPercent = cameraAttributes?.groundTruthFrame?.frameHorizonPercent ?? 50
  const vanishingPointPercent = cameraAttributes?.groundTruthFrame?.vanishingPointPercent ?? 50

  const safeFocalLength = cameraAttributes?.focalLength ?? 35
  const safeSensorWidth = cameraAttributes?.sensorWidth ?? 36
  const safeSensorHeight = cameraAttributes?.sensorHeight ?? 24
  const safeVerticalFov = Number.isFinite(cameraAttributes?.calculatedVFov)
    ? cameraAttributes!.calculatedVFov!
    : (calculateFOV(safeFocalLength, safeSensorHeight) ?? 37)
  const safeHorizontalFov = Number.isFinite(cameraAttributes?.calculatedHFov)
    ? cameraAttributes!.calculatedHFov!
    : (calculateFOV(safeFocalLength, safeSensorWidth) ?? 54)

  // Derive camera tilt from horizon position in frame
  // frameHorizonPercent > 50 means horizon is in lower half of image = camera tilted down
  const centerRayTilt = ((frameHorizonPercent - 50) / 50) * (safeVerticalFov / 2)

  // Derive camera pan from vanishing point horizontal position
  // vanishingPointPercent < 50 means VP is on left = camera panned left (negative)
  const centerRayPan = ((vanishingPointPercent - 50) / 50) * (safeHorizontalFov / 2)

  const cameraDistance = cameraAttributes?.position?.z ?? 5

  return (
    <>
      <PerspectiveCamera makeDefault position={[40, 30, 40]} fov={90} near={0.1} far={1000} />
      <OrbitControls
        target={[0, 0, -2]}
        enableDamping={false}
        enablePan={true}
        enableRotate={true}
        enableZoom={true}
        autoRotate={false}
        makeDefault
      />

      {/* X Axis */}
      <Line
        points={[
          [-100, 0, 0],
          [100, 0, 0],
        ]}
        color="#ef4444"
        lineWidth={2}
      />
      <mesh position={[100, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.5, 1.2, 8]} />
        <meshBasicMaterial color="#ef4444" />
      </mesh>
      <HoverLabel position={[102, 0, 0]} label="X Axis" sublabel="+100m" color="#ef4444" minimal="X" />
      <AxisTickMarks axis="x" color="#ef4444" maxDistance={50} />

      {/* Y Axis */}
      <Line
        points={[
          [0, -100, 0],
          [0, 100, 0],
        ]}
        color="#22c55e"
        lineWidth={2}
      />
      <mesh position={[0, 100, 0]}>
        <coneGeometry args={[0.5, 1.2, 8]} />
        <meshBasicMaterial color="#22c55e" />
      </mesh>
      <HoverLabel position={[0, 102, 0]} label="Y Axis" sublabel="+100m" color="#22c55e" minimal="Y" />
      <AxisTickMarks axis="y" color="#22c55e" maxDistance={50} />

      {/* Z Axis */}
      <Line
        points={[
          [0, 0, -100],
          [0, 0, 100],
        ]}
        color="#3b82f6"
        lineWidth={2}
      />
      <mesh position={[0, 0, 100]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.5, 1.2, 8]} />
        <meshBasicMaterial color="#3b82f6" />
      </mesh>
      <HoverLabel position={[0, 0, 102]} label="Z Axis" sublabel="+100m" color="#3b82f6" minimal="Z" />
      <AxisTickMarks axis="z" color="#3b82f6" maxDistance={50} />

      {/* Origin marker */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.4, 16, 16]} />
        <meshBasicMaterial color="#fbbf24" />
      </mesh>

      <ambientLight intensity={0.6} />
      <directionalLight position={[10, 10, 5]} intensity={0.5} />

      {showGrid && (
        <group>
          <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1000, 1000]} />
            <meshBasicMaterial color="#1a472a" transparent opacity={0.15} side={THREE.DoubleSide} />
          </mesh>
          {Array.from({ length: 101 }, (_, i) => i * 10 - 500).map((pos) => (
            <group key={`grid-${pos}`}>
              <Line
                points={[
                  [-500, 0.01, pos],
                  [500, 0.01, pos],
                ]}
                color="#22c55e"
                lineWidth={pos === 0 ? 2 : 0.5}
                transparent
                opacity={pos === 0 ? 0.6 : 0.2}
              />
              <Line
                points={[
                  [pos, 0.01, -500],
                  [pos, 0.01, 500],
                ]}
                color="#22c55e"
                lineWidth={pos === 0 ? 2 : 0.5}
                transparent
                opacity={pos === 0 ? 0.6 : 0.2}
              />
            </group>
          ))}
          <Line
            points={[
              [-500, 0.02, -500],
              [500, 0.02, -500],
            ]}
            color="#f59e0b"
            lineWidth={3}
          />
          <HoverLabel position={[0, 0.5, -500]} label="World Horizon" color="#f59e0b" minimal="H" />
        </group>
      )}

      {showCamera && (
        <ShotCamera
          frame={frame}
          cameraAttributes={cameraAttributes}
          showFrustum={showCamera}
          showInfo={showCamera}
          showFocalPlanes={showFocalPlane}
          filmOpacity={filmOpacity}
          showFilm={showFilm}
          groundTruthCenter={[
            0,
            (cameraAttributes?.heightFromGround ?? 1.2) + (cameraAttributes?.groundTruthFrame?.verticalOffset ?? 0),
            0,
          ]}
        />
      )}

      {showUserAnnotations &&
        annotations.map((annotation) => (
          <UserAnnotationMarker
            key={annotation.id}
            annotation={annotation}
            isSelected={selectedAnnotationId === annotation.id}
            onClick={() => onSelectAnnotation?.(annotation.id)}
            groundTruthWidth={groundTruthWidth}
            groundTruthHeight={groundTruthHeight}
            groundTruthOffset={cameraAttributes?.heightFromGround ?? 1.2}
            globalDepthScale={cameraAttributes?.annotationSettings?.globalDepthScale ?? 1.0}
            globalSizeScale={cameraAttributes?.annotationSettings?.globalSizeScale ?? 1.0}
          />
        ))}

      {showSpatialBoxes &&
        sceneAnalysis?.spatialFeatures?.map((feature) => (
          <AnnotationPoint3D
            key={feature.id}
            annotation={feature}
            isSelected={selectedAnnotationId === feature.id}
            onClick={() => onSelectAnnotation?.(feature.id)}
            groundTruthWidth={groundTruthWidth}
            groundTruthHeight={groundTruthHeight}
            groundTruthOffset={cameraAttributes?.heightFromGround ?? 1.2}
            globalDepthScale={cameraAttributes?.annotationSettings?.globalDepthScale ?? 1.0}
            globalSizeScale={cameraAttributes?.annotationSettings?.globalSizeScale ?? 1.0}
          />
        ))}

      {showGroundTruth && frame.imageUrl && (
        <GroundTruthFrame
          imageUrl={frame.imageUrl}
          horizonPercent={sceneAnalysis?.fovAttributes?.horizon ?? 50}
          heightFromGround={cameraAttributes?.heightFromGround ?? 1.2}
          frameWidth={groundTruthWidth}
          frameHeight={groundTruthHeight}
          aspectRatio={aspectRatio}
          verticalOffset={verticalOffset}
          centerRayTilt={centerRayTilt}
          centerRayPan={centerRayPan}
          frameHorizonPercent={frameHorizonPercent}
          vanishingPointPercent={vanishingPointPercent}
          distance={cameraDistance}
        />
      )}

      {scene3D && scene3D.objects.length > 0 && (
        <group>
          {scene3D.objects.map((obj) => (
            <group key={obj.id} position={[obj.position3D.x, obj.position3D.y, obj.position3D.z]}>
              {/* Object bounding box */}
              <mesh>
                <boxGeometry args={[obj.estimatedSize.width, obj.estimatedSize.height, obj.estimatedSize.depth]} />
                <meshStandardMaterial color="#00ff00" transparent opacity={0.3} wireframe={false} />
              </mesh>
              {/* Wireframe */}
              <lineSegments>
                <edgesGeometry
                  args={[
                    new THREE.BoxGeometry(obj.estimatedSize.width, obj.estimatedSize.height, obj.estimatedSize.depth),
                  ]}
                />
                <lineBasicMaterial color="#00ff00" />
              </lineSegments>
              {/* Label */}
              <Html position={[0, obj.estimatedSize.height / 2 + 0.1, 0]} center>
                <div className="bg-green-600/90 px-2 py-1 rounded text-xs text-white whitespace-nowrap">
                  {obj.name} ({(obj.confidence * 100).toFixed(0)}%)
                </div>
              </Html>
            </group>
          ))}
        </group>
      )}

      {scene3D && scene3D.pointCloud && scene3D.pointCloud.points.length > 0 && (
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={scene3D.pointCloud.points.length}
              array={
                new Float32Array(scene3D.pointCloud.points.flatMap((p) => [p.position.x, p.position.y, p.position.z]))
              }
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-color"
              count={scene3D.pointCloud.points.length}
              array={new Float32Array(scene3D.pointCloud.points.flatMap((p) => [p.color.r, p.color.g, p.color.b]))}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial size={0.02} vertexColors sizeAttenuation={true} />
        </points>
      )}

      {scene3D && scene3D.groundPlane && (
        <mesh position={[0, scene3D.groundPlane.point.y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[20, 20]} />
          <meshStandardMaterial color="#654321" transparent opacity={0.3} side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  )
}

function HoverLabel({
  position,
  label,
  sublabel,
  details,
  color,
  minimal,
}: {
  position: [number, number, number]
  label: string
  sublabel?: string
  details?: string
  color: string
  minimal?: string
}) {
  const [isHovered, setIsHovered] = useState(false)
  const colors = useMemo(() => {
    const hex = color
    return { hex, bg: `${hex}E6`, text: "#ffffff", subtext: `${hex}99` }
  }, [color])
  return (
    <Html position={position} center>
      <div
        className="cursor-pointer transition-all duration-200"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {isHovered ? (
          <div
            className="rounded-md px-2 py-1 text-xs text-white shadow-lg backdrop-blur-sm whitespace-nowrap"
            style={{ backgroundColor: colors.bg }}
          >
            <div className="font-medium">{label}</div>
            {sublabel && <div className="text-[10px] opacity-70">{sublabel}</div>}
            {details && <div className="text-[10px] opacity-70">{details}</div>}
          </div>
        ) : (
          <CrosshairIndicator color={colors.hex} size={minimal ? 16 : 10} label={minimal} />
        )}
      </div>
    </Html>
  )
}

function CrosshairIndicator({
  color,
  size = 14,
  selected,
  label,
}: {
  color: string
  size?: number
  selected?: boolean
  label?: string
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className="opacity-90">
      <circle cx="8" cy="8" r="6" fill="none" stroke={color} strokeWidth={selected ? "2" : "1"} />
      <line x1="8" y1="1" x2="8" y2="5" stroke={color} strokeWidth="1" />
      <line x1="8" y1="11" x2="8" y2="15" stroke={color} strokeWidth="1" />
      <line x1="1" y1="8" x2="5" y2="8" stroke={color} strokeWidth="1" />
      <line x1="11" y1="8" x2="15" y2="8" stroke={color} strokeWidth="1" />
      {label ? (
        <text x="8" y="10.5" textAnchor="middle" fill={color} fontSize="6" fontWeight="bold">
          {label}
        </text>
      ) : (
        <circle cx="8" cy="8" r="1.5" fill={color} />
      )}
    </svg>
  )
}

function AnnotationPoint3D({
  annotation,
  isSelected,
  onClick,
  groundTruthWidth = 0.7,
  groundTruthHeight = 0.39,
  groundTruthOffset = 1.2,
  globalDepthScale = 1.0,
  globalSizeScale = 1.0,
}: {
  annotation: SpatialFeature
  isSelected?: boolean
  onClick?: () => void
  groundTruthWidth?: number
  groundTruthHeight?: number
  groundTruthOffset?: number
  globalDepthScale?: number
  globalSizeScale?: number
}) {
  const [isHovered, setIsHovered] = useState(false)
  const posX = annotation.position?.x ?? annotation.boundingBox?.x ?? 50
  const posY = annotation.position?.y ?? annotation.boundingBox?.y ?? 50
  const posZ = annotation.position?.z ?? annotation.depth ?? 2
  const x = (posX / 100 - 0.5) * groundTruthWidth
  const y = (1 - posY / 100 - 0.5) * groundTruthHeight + groundTruthOffset
  const z = -posZ * globalDepthScale

  const sizeWidth = annotation.size?.width ?? annotation.boundingBox?.width ?? 0.5
  const sizeHeight = annotation.size?.height ?? annotation.boundingBox?.height ?? 0.5
  const sizeDepth = annotation.size?.depth ?? 0.2

  const markerScale = globalSizeScale * 0.5
  const boxWidth = sizeWidth * globalSizeScale
  const boxHeight = sizeHeight * globalSizeScale
  const boxDepth = sizeDepth * globalSizeScale

  return (
    <group position={[x, y, z]}>
      <mesh onClick={onClick}>
        <sphereGeometry args={[0.03 * markerScale, 16, 16]} />
        <meshStandardMaterial
          color={isSelected ? "#22c55e" : "#a855f7"}
          emissive={isSelected ? "#22c55e" : "#a855f7"}
          emissiveIntensity={0.6}
        />
      </mesh>
      {/* FIX: Added closing tag for lineSegments */}
      <lineSegments>
        <edgesGeometry args={[new THREE.BoxGeometry(boxWidth, boxHeight, boxDepth)]} />
        <lineBasicMaterial color={isSelected ? "#22c55e" : "#a855f7"} transparent opacity={0.6} />
      </lineSegments>
      <Line
        points={[
          [0, 0, 0],
          [0, 0, -z],
        ]}
        color="#a855f7"
        lineWidth={1}
        dashed
        dashSize={0.1}
        gapSize={0.05}
      />
      <Html position={[0.1, 0.08, 0]} center={false} style={{ pointerEvents: "auto" }}>
        <div
          className="cursor-pointer"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onClick={onClick}
        >
          {isHovered ? (
            <div className="rounded-md bg-purple-600/90 px-2 py-1 text-xs text-white shadow-lg backdrop-blur-sm whitespace-nowrap">
              <div className="font-medium">{annotation.label || "Feature"}</div>
              <div className="text-purple-200 text-[10px]">Depth: {Math.abs(z).toFixed(2)}m</div>
              <div className="text-purple-200 text-[10px]">
                Size: {boxWidth.toFixed(2)}×{boxHeight.toFixed(2)}×{boxDepth.toFixed(2)}m
              </div>
              {annotation.confidence && (
                <div className="text-purple-300 text-[10px]">
                  Confidence: {(annotation.confidence * 100).toFixed(0)}%
                </div>
              )}
            </div>
          ) : (
            <CrosshairIndicator color={isSelected ? "#22c55e" : "#a855f7"} selected={isSelected} />
          )}
        </div>
      </Html>
    </group>
  )
}

function GroundTruthFrame({
  imageUrl,
  opacity = 0.7,
  horizonPercent = 50,
  heightFromGround = 1.2,
  aspectRatio = 16 / 9,
  frameWidth,
  frameHeight,
  verticalOffset,
  centerRayTilt = 0,
  centerRayPan = 0,
  frameHorizonPercent,
  vanishingPointPercent,
  distance = 5,
}: {
  imageUrl: string
  opacity?: number
  horizonPercent?: number
  heightFromGround?: number
  aspectRatio?: number
  frameWidth: number
  frameHeight?: number
  verticalOffset: number
  centerRayTilt?: number
  centerRayPan?: number
  frameHorizonPercent?: number
  vanishingPointPercent?: number
  distance?: number
}) {
  const [isHovered, setIsHovered] = useState(false)
  const baseWidth = frameWidth
  const baseHeight = frameHeight ?? frameWidth / aspectRatio

  // The frame should face the camera, but NOT rotate based on HL/VP
  // The HL and VP indicators show WHERE those values are within the static frame

  const safeFrameHorizonPercent = Number.isFinite(frameHorizonPercent) ? frameHorizonPercent : 50
  const safeVanishingPointPercent = Number.isFinite(vanishingPointPercent) ? vanishingPointPercent : 50

  // Horizon offset within frame (for visual marker only)
  const horizonYOffset = -((safeFrameHorizonPercent - 50) / 50) * (baseHeight / 2)
  // VP X offset within frame (for visual marker only)
  const vpXOffset = ((safeVanishingPointPercent - 50) / 50) * (baseWidth / 2)

  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  const loadedUrlRef = useRef<string | null>(null)

  useEffect(() => {
    if (imageUrl && imageUrl !== loadedUrlRef.current) {
      loadedUrlRef.current = imageUrl
      const loader = new THREE.TextureLoader()
      loader.load(imageUrl, (loadedTexture) => {
        loadedTexture.needsUpdate = false
        setTexture(loadedTexture)
      })
    }
  }, [imageUrl])

  const halfW = baseWidth / 2
  const halfH = baseHeight / 2

  // Frame border points
  const framePoints: [number, number, number][] = [
    [-halfW, halfH, 0],
    [halfW, halfH, 0],
    [halfW, -halfH, 0],
    [-halfW, -halfH, 0],
    [-halfW, halfH, 0],
  ]

  // Horizon line within frame
  const horizonPoints: [number, number, number][] = [
    [-halfW, horizonYOffset, 0.002],
    [halfW, horizonYOffset, 0.002],
  ]

  // VP marker diamond
  const vpSize = Math.min(baseWidth, baseHeight) * 0.05
  const vpDiamondPoints: [number, number, number][] = [
    [0, vpSize, 0],
    [vpSize, 0, 0],
    [0, -vpSize, 0],
    [-vpSize, 0, 0],
    [0, vpSize, 0],
  ]

  return (
    // Frame is always perpendicular to Z axis (facing +Z where camera is)
    <group position={[0, verticalOffset, 0]} rotation={[0, 0, 0]}>
      {/* Image texture mesh */}
      {texture && (
        <mesh position={[0, 0, -0.001]}>
          <planeGeometry args={[baseWidth, baseHeight]} />
          <meshBasicMaterial map={texture} transparent opacity={opacity} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Frame border - yellow/amber */}
      <Line points={framePoints} color="#fbbf24" lineWidth={3} />

      {/* Horizon Line - cyan */}
      <Line points={horizonPoints} color="#22d3ee" lineWidth={3} />

      {/* VP marker - orange diamond with crosshairs */}
      <group position={[vpXOffset, horizonYOffset, 0.003]}>
        <Line points={vpDiamondPoints} color="#f97316" lineWidth={3} />
        <Line
          points={[
            [0, vpSize * 1.5, 0],
            [0, -vpSize * 1.5, 0],
          ]}
          color="#f97316"
          lineWidth={2}
        />
        <Line
          points={[
            [-vpSize * 1.5, 0, 0],
            [vpSize * 1.5, 0, 0],
          ]}
          color="#f97316"
          lineWidth={2}
        />
      </group>

      {/* Info label */}
      <Html position={[halfW + 0.1, halfH, 0]} style={{ pointerEvents: "none" }}>
        <div className="bg-black/80 px-2 py-1 rounded text-[10px] text-green-400 whitespace-nowrap border border-green-500/30">
          GT Frame | HL: {safeFrameHorizonPercent.toFixed(1)}% VP: {safeVanishingPointPercent.toFixed(1)}%
        </div>
      </Html>
    </group>
  )
}

function FocalPlaneFrame({
  width,
  height,
  position,
  color,
  label,
  imageUrl,
  opacity = 0.5,
  scale = 1.0,
}: {
  width: number
  height: number
  position: [number, number, number]
  color: string
  label: string
  imageUrl?: string
  opacity?: number
  scale?: number
}) {
  const [isHovered, setIsHovered] = useState(false)
  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  const loadedUrlRef = useRef<string | null>(null)
  const frameWidth = width * scale
  const frameHeight = height * scale

  useEffect(() => {
    if (imageUrl && imageUrl !== loadedUrlRef.current) {
      loadedUrlRef.current = imageUrl
      const loader = new THREE.TextureLoader()
      loader.load(imageUrl, (loadedTexture) => {
        loadedTexture.needsUpdate = false
        setTexture(loadedTexture)
      })
    }
  }, [imageUrl])

  return (
    <group position={position}>
      {texture && (
        <mesh>
          <planeGeometry args={[frameWidth, frameHeight]} />
          <meshBasicMaterial map={texture} transparent opacity={opacity} side={THREE.DoubleSide} />
        </mesh>
      )}
      <Line
        points={[
          [frameWidth / 2, frameHeight / 2, 0.01],
          [frameWidth / 2, -frameHeight / 2, 0.01],
          [-frameWidth / 2, -frameHeight / 2, 0.01],
          [-frameWidth / 2, frameHeight / 2, 0.01],
          [frameWidth / 2, frameHeight / 2, 0.01],
        ]}
        color={color}
        lineWidth={1.5}
      />
      <group position={[0, 0, 0.02]}>
        <Line
          points={[
            [-frameWidth * 0.1, 0, 0],
            [frameWidth * 0.1, 0, 0],
          ]}
          color={color}
          lineWidth={1}
        />
        <Line
          points={[
            [0, -frameHeight * 0.1, 0],
            [0, frameHeight * 0.1, 0],
          ]}
          color={color}
          lineWidth={1}
        />
      </group>
      <Html center position={[0, -frameHeight / 2 - 0.15, 0]} style={{ pointerEvents: "auto" }}>
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          style={{ display: "flex", alignItems: "center", gap: "4px", cursor: "default" }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="8" stroke={color} strokeWidth="1.5" fill="none" />
            <line x1="12" y1="4" x2="12" y2="8" stroke={color} strokeWidth="1.5" />
            <line x1="12" y1="16" x2="12" y2="20" stroke={color} strokeWidth="1.5" />
            <line x1="4" y1="12" x2="8" y2="12" stroke={color} strokeWidth="1.5" />
            <line x1="16" y1="12" x2="20" y2="12" stroke={color} strokeWidth="1.5" />
            <circle cx="12" cy="12" r="2" fill={color} />
          </svg>
          {isHovered && (
            <div
              style={{
                background: "rgba(0,0,0,0.85)",
                padding: "4px 8px",
                borderRadius: "4px",
                fontSize: "10px",
                color: "white",
                whiteSpace: "nowrap",
              }}
            >
              {label} ({scale === 1.0 ? "Full" : (scale * 100).toFixed(0) + "%"})
            </div>
          )}
        </div>
      </Html>
    </group>
  )
}

function AxisTickMarks({
  axis,
  color,
  maxDistance = 50,
}: {
  axis: "x" | "y" | "z"
  color: string
  maxDistance?: number
}) {
  const ticks = useMemo(() => {
    const result: { position: number; label: string; major: boolean }[] = []

    // Generate ticks from -maxDistance to +maxDistance
    for (let i = -maxDistance; i <= maxDistance; i++) {
      if (i === 0) continue // Skip origin

      const isMajor = i % 10 === 0
      const isMedium = i % 5 === 0

      if (isMajor || isMedium || Math.abs(i) <= 10) {
        result.push({
          position: i,
          label: isMajor ? `${i}m` : isMedium ? `${i}` : "",
          major: isMajor,
        })
      }
    }
    return result
  }, [maxDistance])

  return (
    <group>
      {ticks.map((tick) => {
        const tickLength = tick.major ? 0.4 : 0.2
        const position: [number, number, number] =
          axis === "x" ? [tick.position, 0, 0] : axis === "y" ? [0, tick.position, 0] : [0, 0, tick.position]

        // Perpendicular tick marks
        const tickStart: [number, number, number] =
          axis === "x"
            ? [tick.position, -tickLength, 0]
            : axis === "y"
              ? [-tickLength, tick.position, 0]
              : [0, -tickLength, tick.position]

        const tickEnd: [number, number, number] =
          axis === "x"
            ? [tick.position, tickLength, 0]
            : axis === "y"
              ? [tickLength, tick.position, 0]
              : [0, tickLength, tick.position]

        const labelPosition: [number, number, number] =
          axis === "x" ? [tick.position, -0.8, 0] : axis === "y" ? [-0.8, tick.position, 0] : [0, -0.8, tick.position]

        return (
          <group key={`${axis}-tick-${tick.position}`}>
            <Line
              points={[tickStart, tickEnd]}
              color={color}
              lineWidth={tick.major ? 2 : 1}
              transparent
              opacity={tick.major ? 0.8 : 0.5}
            />
            {tick.label && (
              <Html position={labelPosition} center>
                <div
                  style={{
                    color: color,
                    fontSize: tick.major ? "10px" : "8px",
                    fontFamily: "monospace",
                    textShadow: "0 0 3px rgba(0,0,0,0.8)",
                    whiteSpace: "nowrap",
                    userSelect: "none",
                  }}
                >
                  {tick.label}
                </div>
              </Html>
            )}
          </group>
        )
      })}
    </group>
  )
}

export function ThreeDViewer({
  frame,
  annotations,
  sceneAnalysis,
  cameraAttributes: externalCameraAttributes,
  onCameraAttributesChange,
  isReadOnly = false,
  scene3D,
  visibilitySettings,
  filmOverlayOpacity = 0.6,
  isVisible = true,
}: ThreeDViewerProps) {
  const [filmOverlay, setFilmOverlay] = useState(true)
  const [voxelGrid, setVoxelGrid] = useState(true)
  const [showSpatialBoxes, setShowSpatialBoxes] = useState(true)
  const [showUserAnnotations, setShowUserAnnotations] = useState(true)
  const [showCamera, setShowCamera] = useState(true)
  const [showFocalPlane, setShowFocalPlane] = useState(true)
  const [filmOpacity, setFilmOpacity] = useState(0.6)
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | undefined>()
  const [showGroundTruth, setShowGroundTruth] = useState(true)

  const [internalCameraAttrs, setInternalCameraAttrs] = useState<CameraAttributes>(() => {
    if (sceneAnalysis?.cameraAttributes) {
      return sceneAnalysis.cameraAttributes
    }
    const hFov = sceneAnalysis?.fovAttributes?.horizontalFOV ?? 45
    const vFov = sceneAnalysis?.fovAttributes?.verticalFOV ?? 30
    return {
      ...DEFAULT_CAMERA_ATTRIBUTES,
      calculatedHFov: hFov,
      calculatedVFov: vFov,
    }
  })

  const cameraAttributes = externalCameraAttributes ?? internalCameraAttrs

  const handleCameraChange = (attrs: CameraAttributes) => {
    if (onCameraAttributesChange) {
      onCameraAttributesChange(attrs)
    } else {
      setInternalCameraAttrs(attrs)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border/50 bg-[#0f1419] p-4">
        <h3 className="mb-3 text-sm font-medium text-foreground">3D Visualization Controls</h3>

        {scene3D && (
          <div className="mb-3 p-2 bg-green-500/20 border border-green-500/50 rounded-lg text-xs text-green-400">
            <strong>3D Scene Active:</strong> {scene3D.objects.length} objects, {scene3D.pointCloud.points.length}{" "}
            points
          </div>
        )}

        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="film-overlay"
              checked={filmOverlay}
              onCheckedChange={(checked) => setFilmOverlay(checked as boolean)}
            />
            <Label htmlFor="film-overlay" className="text-sm">
              Film Overlay
            </Label>
          </div>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="voxel-grid"
              checked={voxelGrid}
              onCheckedChange={(checked) => setVoxelGrid(checked as boolean)}
            />
            <Label htmlFor="voxel-grid" className="text-sm">
              Voxel Grid
            </Label>
          </div>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="show-camera"
              checked={showCamera}
              onCheckedChange={(checked) => setShowCamera(checked as boolean)}
            />
            <Label htmlFor="show-camera" className="text-sm text-red-400">
              Shot Camera
            </Label>
          </div>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="show-focal"
              checked={showFocalPlane}
              onCheckedChange={(checked) => setShowFocalPlane(checked as boolean)}
            />
            <Label htmlFor="show-focal" className="text-sm text-cyan-400">
              Focal/DoF Planes
            </Label>
          </div>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="user-annotations"
              checked={showUserAnnotations}
              onCheckedChange={(checked) => setShowUserAnnotations(checked as boolean)}
            />
            <Label htmlFor="user-annotations" className="text-sm text-blue-400">
              User Annotations ({annotations.length})
            </Label>
          </div>
          {sceneAnalysis?.spatialFeatures && sceneAnalysis.spatialFeatures.length > 0 && (
            <div className="flex items-center space-x-2">
              <Checkbox
                id="spatial-boxes"
                checked={showSpatialBoxes}
                onCheckedChange={(checked) => setShowSpatialBoxes(checked as boolean)}
              />
              <Label htmlFor="spatial-boxes" className="text-sm text-purple-400">
                AI Spatial Boxes ({sceneAnalysis.spatialFeatures.length})
              </Label>
            </div>
          )}
          <div className="flex items-center space-x-2">
            <Checkbox
              id="show-ground-truth"
              checked={showGroundTruth}
              onCheckedChange={(checked) => setShowGroundTruth(checked as boolean)}
            />
            <Label htmlFor="show-ground-truth" className="text-sm text-green-400">
              Ground Truth Frame
            </Label>
          </div>
        </div>
        <div className="mt-3">
          <Label className="text-xs text-muted-foreground">Film Overlay Opacity</Label>
          <Slider
            value={[filmOpacity * 100]}
            onValueChange={(value) => setFilmOpacity(value[0] / 100)}
            max={100}
            step={1}
            className="mt-2"
          />
        </div>
        <div className="flex gap-4 mt-4">
          <div className="relative flex-1 h-[800px] overflow-hidden rounded-xl border border-border/50 bg-black">
            <Canvas frameloop="always" gl={{ antialias: true, alpha: false }} style={{ width: "100%", height: "100%" }}>
              <Scene
                frame={frame}
                annotations={annotations}
                sceneAnalysis={sceneAnalysis}
                cameraAttributes={cameraAttributes}
                filmOpacity={filmOpacity}
                showFilm={filmOverlay}
                showGrid={voxelGrid}
                showSpatialBoxes={showSpatialBoxes}
                showUserAnnotations={showUserAnnotations}
                showCamera={showCamera}
                showFocalPlane={showFocalPlane}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={setSelectedAnnotationId}
                showGroundTruth={showGroundTruth}
                scene3D={scene3D}
              />
            </Canvas>
            <div className="absolute bottom-4 left-4 flex gap-2">
              <Button size="sm" variant="outline" className="bg-background/80 backdrop-blur-sm" onClick={() => {}}>
                Reset View
              </Button>
            </div>
          </div>
          <div className="w-80 shrink-0 overflow-y-auto">
            <CameraAttributesEditor attributes={cameraAttributes} onChange={handleCameraChange} />
          </div>
        </div>
      </div>
    </div>
  )
}
