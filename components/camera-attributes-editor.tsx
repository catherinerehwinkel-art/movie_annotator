"use client"

import { useState, useEffect, useRef } from "react"
import {
  Camera,
  Aperture,
  Focus,
  Ruler,
  RotateCcw,
  ChevronDown,
  Lock,
  Unlock,
  Link,
  Unlink,
  Move3D,
  Orbit,
  Target,
} from "lucide-react"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Toggle } from "@/components/ui/toggle"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch" // Add Switch import
import { type CameraAttributes, CAMERA_PRESETS, calculateFOV, calculateDOF } from "@/lib/types"

interface CameraAttributesProps {
  attributes: CameraAttributes
  onChange: (attributes: CameraAttributes) => void
  onReset?: () => void
  compact?: boolean
  // Added props for depth map generation
  onPresetSelect?: (presetName: string) => void
  annotations?: any // Replace with a proper type if available
  depthMapEnabled?: boolean
  onDepthMapToggle?: (enabled: boolean) => void
  availableModels?: { id: string; name: string }[]
  selectedModel?: string
  onModelChange?: (modelId: string) => void
  onGenerateDepthMap?: () => void
  isGenerating?: boolean
}

export const DEFAULT_CAMERA_ATTRIBUTES: CameraAttributes = {
  focalLength: 50,
  sensorWidth: 36,
  sensorHeight: 24,
  aperture: 2.8,
  focusDistance: 3,
  cameraDistance: 5, // meters - physical distance from camera to ground truth frame
  dofNear: 2,
  dofFar: 5,
  heightFromGround: 1.6,
  tiltAngle: 0,
  position: { x: 0, y: 0, z: 0 }, // Position is now offset from calculated base position
  rotation: { pan: 0, tilt: 0, roll: 0, orbitAzimuth: 0, orbitElevation: 0, orbitDistance: 5 },
  groundTruthFrame: {
    centerRayTilt: 0,
    subjectScale: 1,
    verticalOffset: 0,
    frameHorizonPercent: 50,
    vanishingPointPercent: 50, // Added vanishingPointPercent
  },
  annotationSettings: {
    globalDepthScale: 1.0,
    globalSizeScale: 1.0,
    foregroundDepth: 1.5,
    midgroundDepth: 4.0,
    backgroundDepth: 10.0,
    showDepthConnectors: true,
    snapToGroundTruth: false,
  },
}

// CHANGE: Update default cameraDistance to match position.z default
const defaultAttributes: CameraAttributes = {
  focalLength: 35,
  sensorWidth: 36,
  sensorHeight: 24,
  aperture: 2.8,
  focusDistance: 3,
  cameraDistance: 5, // Keep for backwards compatibility, but position.z is canonical
  dofNear: 2,
  dofFar: 5,
  heightFromGround: 1.6,
  tiltAngle: 0,
  position: { x: 0, y: 0, z: 5 }, // Z is the canonical camera distance
  rotation: { pan: 0, tilt: 0, roll: 0, orbitAzimuth: 0, orbitElevation: 0, orbitDistance: 5 },
  groundTruthFrame: {
    frameHorizonPercent: 50,
    vanishingPointPercent: 50,
    subjectScale: 1.0,
    centerRayTilt: 0,
    verticalOffset: 0,
  },
}

export function CameraAttributesEditor({
  attributes,
  onChange,
  onReset,
  compact = false,
  onPresetSelect, // Added
  annotations, // Added
  depthMapEnabled, // Added
  onDepthMapToggle, // Added
  availableModels, // Added
  selectedModel, // Added
  onModelChange, // Added
  onGenerateDepthMap, // Added
  isGenerating, // Added
}: CameraAttributesProps) {
  // Fixed: Changed CameraAttributesProps to CameraAttributesProps
  // Fixed: Added CameraAttributesProps type
  const [isOpen, setIsOpen] = useState(true)
  const [isPositionOpen, setIsPositionOpen] = useState(true)
  const [isRotationOpen, setIsRotationOpen] = useState(true)
  const [isOrbitOpen, setIsOrbitOpen] = useState(true)
  const [selectedPreset, setSelectedPreset] = useState<string>("")

  const [positionLocked, setPositionLocked] = useState(false)
  const [rotationLocked, setRotationLocked] = useState(false)
  const [orbitLocked, setOrbitLocked] = useState(false)
  const [ratioLocked, setRatioLocked] = useState(false)
  const [initialRatios, setInitialRatios] = useState<{ xy: number; xz: number; yz: number } | null>(null)
  const rectifyToGTFrame = attributes.rectifyToGTFrame ?? false
  const setRectifyToGTFrame = (value: boolean) => {
    // This function is a placeholder to satisfy the linter.
    // The actual state is managed by `attributes.rectifyToGTFrame` and `onChange`.
  }

  const position = {
    x: attributes.position?.x ?? 0,
    y: attributes.position?.y ?? 0,
    z: attributes.position?.z ?? 0,
  }
  const rotation = {
    pan: attributes.rotation?.pan ?? 0,
    tilt: attributes.rotation?.tilt ?? 0,
    roll: attributes.rotation?.roll ?? 0,
    orbitAzimuth: attributes.rotation?.orbitAzimuth ?? 0,
    orbitElevation: attributes.rotation?.orbitElevation ?? 15,
    orbitDistance: attributes.rotation?.orbitDistance ?? 12,
  }

  // Calculate derived FOV values
  const hFov = calculateFOV(attributes.focalLength, attributes.sensorWidth)
  const vFov = calculateFOV(attributes.focalLength, attributes.sensorHeight)

  // Calculate depth of field
  const dof = calculateDOF(attributes.focalLength, attributes.aperture, attributes.focusDistance)

  const prevFocalLength = useRef(attributes.focalLength)
  const prevAperture = useRef(attributes.aperture)
  const prevFocusDistance = useRef(attributes.focusDistance)

  const safeAperture = attributes.aperture ?? 2.8
  const safeFocalLength = attributes.focalLength ?? 35
  const safeFocusDistance = attributes.focusDistance ?? 5
  const safeSensorWidth = attributes.sensorWidth ?? 36
  const safeSensorHeight = attributes.sensorHeight ?? 24

  const frameHorizonPercent = attributes.groundTruthFrame?.frameHorizonPercent ?? 50
  const vanishingPointPercent = attributes.groundTruthFrame?.vanishingPointPercent ?? 50
  const verticalFov =
    attributes.calculatedVFov ?? 2 * Math.atan(safeSensorHeight / (2 * safeFocalLength)) * (180 / Math.PI)
  const horizontalFov =
    attributes.calculatedHFov ?? 2 * Math.atan(safeSensorWidth / (2 * safeFocalLength)) * (180 / Math.PI)

  // When horizon is at 60% (below center), camera tilts down (negative pitch)
  // The offset from center maps to an angle proportional to the FOV
  const hlOffsetFromCenter = (frameHorizonPercent - 50) / 100 // -0.5 to +0.5
  const rawDerivedTiltDeg = -hlOffsetFromCenter * verticalFov // Full FOV, not half

  const vpOffsetFromCenter = (vanishingPointPercent - 50) / 100 // -0.5 to +0.5
  const rawDerivedPanDeg = -vpOffsetFromCenter * horizontalFov // Full FOV, not half

  const derivedTiltDeg = isNaN(rawDerivedTiltDeg) ? 0 : rawDerivedTiltDeg
  const derivedPanDeg = isNaN(rawDerivedPanDeg) ? 0 : rawDerivedPanDeg

  // Update DOF when relevant parameters change
  useEffect(() => {
    if (
      prevFocalLength.current !== attributes.focalLength ||
      prevAperture.current !== attributes.aperture ||
      prevFocusDistance.current !== attributes.focusDistance
    ) {
      prevFocalLength.current = attributes.focalLength
      prevAperture.current = attributes.aperture
      prevFocusDistance.current = attributes.focusDistance

      const newDof = calculateDOF(attributes.focalLength, attributes.aperture, attributes.focusDistance)
      const newHFov = calculateFOV(attributes.focalLength, attributes.sensorWidth)
      const newVFov = calculateFOV(attributes.focalLength, attributes.sensorHeight)

      if (Math.abs(newDof.near - attributes.dofNear) > 0.1 || Math.abs(newDof.far - attributes.dofFar) > 0.1) {
        onChange({
          ...attributes,
          dofNear: newDof.near,
          dofFar: newDof.far,
          calculatedHFov: newHFov,
          calculatedVFov: newVFov,
        })
      }
    }
  }, [attributes, onChange])

  useEffect(() => {
    if (ratioLocked && !initialRatios) {
      const x = position.x || 0.001
      const y = position.y || 0.001
      const z = position.z || 0.001
      setInitialRatios({
        xy: y / x,
        xz: z / x,
        yz: z / y,
      })
    } else if (!ratioLocked) {
      setInitialRatios(null)
    }
  }, [ratioLocked, position.x, position.y, position.z, initialRatios])

  useEffect(() => {
    // Only set inferred dimensions once if they haven't been set yet
    if (
      attributes.groundTruthFrame?.inferredWidth === undefined ||
      attributes.groundTruthFrame?.inferredHeight === undefined
    ) {
      const hFov = calculateFOV(attributes.focalLength, attributes.sensorWidth)
      const vFov = calculateFOV(attributes.focalLength, attributes.sensorHeight)
      const tanH = Math.tan((hFov * Math.PI) / 180 / 2)
      const tanV = Math.tan((vFov * Math.PI) / 180 / 2)
      const inferredWidth = 2 * tanH * attributes.focusDistance
      const inferredHeight = 2 * tanV * attributes.focusDistance

      onChange({
        ...attributes,
        groundTruthFrame: {
          ...attributes.groundTruthFrame,
          inferredWidth,
          inferredHeight,
        },
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Only run once on mount

  const applyRectification = () => {
    onChange({
      ...attributes,
      rectifyToGTFrame: true,
      rotation: {
        ...rotation,
        tilt: Math.round(derivedTiltDeg * 10) / 10,
        pan: Math.round(derivedPanDeg * 10) / 10,
      },
    })
  }

  const handlePresetChange = (presetName: string) => {
    setSelectedPreset(presetName)
    const preset = CAMERA_PRESETS[presetName]
    if (preset) {
      const newAttrs = { ...attributes, ...preset }
      const newDof = calculateDOF(newAttrs.focalLength, newAttrs.aperture, newAttrs.focusDistance)
      onChange({
        ...newAttrs,
        dofNear: newDof.near,
        dofFar: newDof.far,
        calculatedHFov: calculateFOV(newAttrs.focalLength, newAttrs.sensorWidth),
        calculatedVFov: calculateFOV(newAttrs.focalLength, newAttrs.sensorHeight),
      })
      onPresetSelect?.(presetName) // Call onPresetSelect
    }
  }

  const updateAttribute = <K extends keyof CameraAttributes>(key: K, value: CameraAttributes[K]) => {
    console.log("[v0] updateAttribute called:", key, value)
    const newAttrs = { ...attributes, [key]: value }
    onChange({
      ...newAttrs,
      calculatedHFov: calculateFOV(newAttrs.focalLength ?? 35, newAttrs.sensorWidth ?? 36),
      calculatedVFov: calculateFOV(newAttrs.focalLength ?? 35, newAttrs.sensorHeight ?? 24),
    })
  }

  // The old updateCameraDistance function is removed

  // CHANGE: Simplified updatePosition - Z is the only distance control
  const updatePosition = (axis: "x" | "y" | "z", value: number) => {
    if (positionLocked) return

    const newPosition = { ...position }
    newPosition[axis] = value

    // Update attributes - position.z is the canonical camera distance
    onChange({
      ...attributes,
      position: newPosition,
    })
  }

  const updateRotation = (key: keyof typeof rotation, value: number) => {
    if ((key === "pan" || key === "tilt" || key === "roll") && rotationLocked) return
    if ((key === "orbitAzimuth" || key === "orbitElevation" || key === "orbitDistance") && orbitLocked) return

    onChange({
      ...attributes,
      rotation: { ...rotation, [key]: value },
    })
  }

  const resetPosition = () => {
    updateAttribute("position", {
      x: 0,
      y: attributes.heightFromGround ?? DEFAULT_CAMERA_ATTRIBUTES.heightFromGround,
      z: 5, // Reset to default distance
    }) // Reset offset
    setPositionLocked(false)
    setRatioLocked(false)
    setInitialRatios(null)
  }

  const resetRotation = () => {
    updateAttribute("rotation", { ...rotation, pan: 0, tilt: 0, roll: 0 })
    setRotationLocked(false)
  }

  const resetOrbit = () => {
    updateAttribute("rotation", { ...rotation, orbitAzimuth: 0, orbitElevation: 0, orbitDistance: 5 })
    setOrbitLocked(false)
  }

  const handleRectifyToggle = (checked: boolean) => {
    if (checked) {
      // Apply derived angles and set rectify flag on attributes
      onChange({
        ...attributes,
        rectifyToGTFrame: true,
        rotation: {
          ...rotation,
          tilt: Math.round(derivedTiltDeg * 10) / 10,
          pan: Math.round(derivedPanDeg * 10) / 10,
        },
      })
      setRotationLocked(true)
    } else {
      // Clear rectify flag
      onChange({
        ...attributes,
        rectifyToGTFrame: false,
      })
    }
  }

  const handleReset = () => {
    setSelectedPreset("")
    setPositionLocked(false)
    setRotationLocked(false)
    setOrbitLocked(false)
    setRatioLocked(false)
    setInitialRatios(null)
    onChange({
      ...DEFAULT_CAMERA_ATTRIBUTES,
      rectifyToGTFrame: false,
    })
    onReset?.()
    onPresetSelect?.("") // Reset preset selection
  }

  useEffect(() => {
    if (attributes.rectifyToGTFrame) {
      applyRectification()
    }
  }, [attributes.rectifyToGTFrame, frameHorizonPercent, vanishingPointPercent, verticalFov, horizontalFov])

  return (
    <div className="rounded-lg border border-border/50 bg-[#0f1419] overflow-hidden">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger className="flex w-full items-center justify-between p-3 hover:bg-muted/30 transition-colors">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-red-400" />
            <span className="font-medium text-sm">Camera Attributes</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {attributes.focalLength}mm f/{attributes.aperture}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          </div>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <div className="p-3 pt-0 space-y-4">
            {/* Preset selector */}
            <div className="flex items-center gap-2">
              <Select value={selectedPreset} onValueChange={handlePresetChange}>
                <SelectTrigger className="flex-1 h-8 text-xs">
                  <SelectValue placeholder="Select preset..." />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(CAMERA_PRESETS).map((name) => (
                    <SelectItem key={name} value={name} className="text-xs">
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleReset} title="Reset to defaults">
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>

            {/* Film Plane Position */}
            <Collapsible open={isPositionOpen} onOpenChange={setIsPositionOpen}>
              <CollapsibleTrigger className="flex w-full items-center justify-between py-2 hover:bg-muted/20 rounded transition-colors">
                <div className="flex items-center gap-2">
                  <Move3D className="h-3.5 w-3.5 text-pink-400" />
                  <span className="text-xs font-medium">Film Plane Position</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground font-mono">
                    ({position.x.toFixed(1)}, {position.y.toFixed(1)}, {position.z.toFixed(1)})
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 text-muted-foreground transition-transform ${isPositionOpen ? "rotate-180" : ""}`}
                  />
                </div>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <Toggle
                        size="sm"
                        pressed={positionLocked}
                        onPressedChange={setPositionLocked}
                        className="h-6 w-6 p-0"
                        title={positionLocked ? "Unlock position" : "Lock position"}
                      >
                        {positionLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      </Toggle>
                      <Toggle
                        size="sm"
                        pressed={ratioLocked}
                        onPressedChange={setRatioLocked}
                        disabled={positionLocked}
                        className="h-6 w-6 p-0"
                        title={ratioLocked ? "Unlock axis ratios" : "Lock axis ratios"}
                      >
                        {ratioLocked ? <Link className="h-3 w-3" /> : <Unlink className="h-3 w-3" />}
                      </Toggle>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px] px-2"
                      onClick={resetPosition}
                      disabled={positionLocked}
                    >
                      <RotateCcw className="h-2.5 w-2.5 mr-1" />
                      Reset
                    </Button>
                  </div>

                  {/* X Position */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-red-400 font-mono">X</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={position.x}
                          onChange={(e) => updatePosition("x", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.1}
                          disabled={positionLocked}
                        />
                        <span className="text-[10px] text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[position.x]}
                      onValueChange={([v]) => updatePosition("x", v)}
                      min={-20}
                      max={20}
                      step={0.1}
                      disabled={positionLocked}
                      className="py-0.5"
                    />
                  </div>

                  {/* Y Position */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-green-400 font-mono">Y</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={position.y}
                          onChange={(e) => updatePosition("y", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.1}
                          disabled={positionLocked}
                        />
                        <span className="text-[10px] text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[position.y]}
                      onValueChange={([v]) => updatePosition("y", v)}
                      min={-20}
                      max={20}
                      step={0.1}
                      disabled={positionLocked}
                      className="py-0.5"
                    />
                  </div>

                  {/* Z Position - Now primary camera distance control */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-blue-400 font-mono">Z (Camera Distance)</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={position.z}
                          onChange={(e) => updatePosition("z", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.5}
                          min={0.5}
                          disabled={positionLocked}
                        />
                        <span className="text-[10px] text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[position.z]}
                      onValueChange={([v]) => updatePosition("z", v)}
                      min={0.5}
                      max={30}
                      step={0.5}
                      disabled={positionLocked}
                      className="py-0.5"
                    />
                    <div className="text-[9px] text-muted-foreground text-center">
                      Distance from camera to ground truth frame
                    </div>
                  </div>

                  {(positionLocked || ratioLocked) && (
                    <div className="flex gap-2 text-[10px]">
                      {positionLocked && (
                        <span className="text-amber-400 flex items-center gap-1">
                          <Lock className="h-2.5 w-2.5" /> Position locked
                        </span>
                      )}
                      {ratioLocked && !positionLocked && (
                        <span className="text-cyan-400 flex items-center gap-1">
                          <Link className="h-2.5 w-2.5" /> Ratios linked
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>

            <Collapsible open={isRotationOpen} onOpenChange={setIsRotationOpen}>
              {/* Rotation Section Header with Reset Button */}
              <CollapsibleTrigger className="flex items-center justify-between w-full py-1.5 px-2 bg-zinc-800/50 rounded text-xs font-medium text-left hover:bg-zinc-700/50 transition-colors">
                <div className="flex items-center gap-2">
                  <ChevronDown className="h-3 w-3 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                  <span>Rotation</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setRotationLocked(!rotationLocked)
                    }}
                    className="p-0.5 hover:bg-zinc-700 rounded"
                    title={rotationLocked ? "Unlock rotation" : "Lock rotation"}
                  >
                    {rotationLocked ? <Lock className="h-3 w-3 text-yellow-500" /> : <Unlock className="h-3 w-3" />}
                  </button>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0 hover:bg-zinc-600"
                  onClick={(e) => {
                    e.stopPropagation()
                    updateRotation("pan", 0)
                    updateRotation("tilt", 0)
                    updateRotation("roll", 0)
                  }}
                  title="Reset rotation to defaults"
                >
                  <RotateCcw className="h-3 w-3 text-muted-foreground" />
                </Button>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <div className="space-y-3 pt-2">
                  {/* Rectify to GT Frame toggle */}
                  <div className="flex items-center justify-between p-2 bg-zinc-800/30 rounded border border-zinc-700/50">
                    <div className="flex flex-col gap-0.5">
                      <Label className="text-xs font-medium text-cyan-400">Rectify to GT Frame</Label>
                      <span className="text-[9px] text-muted-foreground">
                        Auto-align to HL/VP (Tilt: {derivedTiltDeg.toFixed(1)}°, Pan: {derivedPanDeg.toFixed(1)}°)
                      </span>
                    </div>
                    <Switch
                      checked={rectifyToGTFrame}
                      onCheckedChange={(checked) => {
                        onChange({
                          ...attributes,
                          rectifyToGTFrame: checked,
                        })
                        if (checked) {
                          setRotationLocked(true)
                        } else {
                          // Optionally unlock rotation if rectify is turned off
                          // setRotationLocked(false);
                        }
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Toggle
                      size="sm"
                      pressed={rotationLocked}
                      onPressedChange={setRotationLocked}
                      className="h-6 w-6 p-0"
                      title={rotationLocked ? "Unlock rotation" : "Lock rotation"}
                    >
                      {rotationLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    </Toggle>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px] px-2"
                      onClick={() => {
                        resetRotation()
                        // Update rectifyToGTFrame state when resetting rotation
                        onChange({ ...attributes, rectifyToGTFrame: false })
                        setRectifyToGTFrame(false) // This line was causing the error
                      }}
                      disabled={rotationLocked && !rectifyToGTFrame}
                    >
                      <RotateCcw className="h-2.5 w-2.5 mr-1" />
                      Reset
                    </Button>
                  </div>

                  {rectifyToGTFrame && (
                    <div className="text-[10px] text-cyan-400 flex items-center gap-1 p-1.5 bg-cyan-950/30 rounded border border-cyan-800/30">
                      <span>
                        Rectified from GT Frame: HL {frameHorizonPercent.toFixed(1)}% | VP{" "}
                        {vanishingPointPercent.toFixed(1)}%
                      </span>
                    </div>
                  )}

                  {/* Pan (Yaw) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-amber-400">Pan (Yaw)</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={rotation.pan}
                          onChange={(e) => updateRotation("pan", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={1}
                          disabled={rotationLocked || rectifyToGTFrame}
                        />
                        <span className="text-[10px] text-muted-foreground">°</span>
                      </div>
                    </div>
                    <Slider
                      value={[rotation.pan]}
                      onValueChange={([v]) => updateRotation("pan", v)}
                      min={-180}
                      max={180}
                      step={1}
                      disabled={rotationLocked || rectifyToGTFrame}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>Left -180°</span>
                      <span>Center 0°</span>
                      <span>Right +180°</span>
                    </div>
                  </div>

                  {/* Tilt (Pitch) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-lime-400">Tilt (Pitch)</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={rotation.tilt}
                          onChange={(e) => updateRotation("tilt", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={1}
                          disabled={rotationLocked || rectifyToGTFrame}
                        />
                        <span className="text-[10px] text-muted-foreground">°</span>
                      </div>
                    </div>
                    <Slider
                      value={[rotation.tilt]}
                      onValueChange={([v]) => updateRotation("tilt", v)}
                      min={-90}
                      max={90}
                      step={1}
                      disabled={rotationLocked || rectifyToGTFrame}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>Down -90°</span>
                      <span>Level 0°</span>
                      <span>Up +90°</span>
                    </div>
                  </div>

                  {/* Roll */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-violet-400">Roll (Dutch)</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={rotation.roll}
                          onChange={(e) => updateRotation("roll", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={1}
                          disabled={rotationLocked}
                        />
                        <span className="text-[10px] text-muted-foreground">°</span>
                      </div>
                    </div>
                    <Slider
                      value={[rotation.roll]}
                      onValueChange={([v]) => updateRotation("roll", v)}
                      min={-180}
                      max={180}
                      step={1}
                      disabled={rotationLocked}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>CCW -180°</span>
                      <span>Level 0°</span>
                      <span>CW +180°</span>
                    </div>
                  </div>

                  {(rotationLocked || rectifyToGTFrame) && (
                    <div className="flex gap-2 text-[10px]">
                      {rotationLocked && !rectifyToGTFrame && (
                        <span className="text-amber-400 flex items-center gap-1">
                          <Lock className="h-2.5 w-2.5" /> Rotation locked
                        </span>
                      )}
                      {rectifyToGTFrame && (
                        <span className="text-cyan-400 flex items-center gap-1">
                          <Link className="h-2.5 w-2.5" /> Rectified from GT Frame
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>

            <Collapsible open={isOrbitOpen} onOpenChange={setIsOrbitOpen}>
              <CollapsibleTrigger className="flex w-full items-center justify-between py-2 hover:bg-muted/20 rounded transition-colors">
                <div className="flex items-center gap-2">
                  <Orbit className="h-3.5 w-3.5 text-cyan-400" />
                  <span className="text-xs font-medium">Orbit Controls</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground font-mono">
                    Az:{rotation.orbitAzimuth.toFixed(0)}° El:{rotation.orbitElevation.toFixed(0)}° D:
                    {rotation.orbitDistance.toFixed(1)}m
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 text-muted-foreground transition-transform ${isOrbitOpen ? "rotate-180" : ""}`}
                  />
                </div>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <Toggle
                      size="sm"
                      pressed={orbitLocked}
                      onPressedChange={setOrbitLocked}
                      className="h-6 w-6 p-0"
                      title={orbitLocked ? "Unlock orbit" : "Lock orbit"}
                    >
                      {orbitLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    </Toggle>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px] px-2"
                      onClick={resetOrbit}
                      disabled={orbitLocked}
                    >
                      <RotateCcw className="h-2.5 w-2.5 mr-1" />
                      Reset
                    </Button>
                  </div>

                  {/* Orbit Azimuth */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-cyan-400">Azimuth</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={rotation.orbitAzimuth}
                          onChange={(e) => updateRotation("orbitAzimuth", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right"
                          step={5}
                          disabled={orbitLocked}
                        />
                        <span className="text-xs text-muted-foreground">°</span>
                      </div>
                    </div>
                    <Slider
                      value={[rotation.orbitAzimuth]}
                      onValueChange={([v]) => updateRotation("orbitAzimuth", v)}
                      min={0}
                      max={360}
                      step={1}
                      disabled={orbitLocked}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>Front 0°</span>
                      <span>Side 90°</span>
                      <span>Back 180°</span>
                      <span>Side 270°</span>
                    </div>
                  </div>

                  {/* Orbit Elevation */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-teal-400">Elevation</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={rotation.orbitElevation}
                          onChange={(e) => updateRotation("orbitElevation", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right"
                          step={5}
                          disabled={orbitLocked}
                        />
                        <span className="text-xs text-muted-foreground">°</span>
                      </div>
                    </div>
                    <Slider
                      value={[rotation.orbitElevation]}
                      onValueChange={([v]) => updateRotation("orbitElevation", v)}
                      min={-90}
                      max={90}
                      step={1}
                      disabled={orbitLocked}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>Below -90°</span>
                      <span>Level 0°</span>
                      <span>Above +90°</span>
                    </div>
                  </div>

                  {/* Orbit Distance */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-sky-400">Distance</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={rotation.orbitDistance}
                          onChange={(e) => updateRotation("orbitDistance", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right"
                          step={0.5}
                          disabled={orbitLocked}
                        />
                        <span className="text-xs text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[rotation.orbitDistance]}
                      onValueChange={([v]) => updateRotation("orbitDistance", v)}
                      min={0.5}
                      max={50}
                      step={0.5}
                      disabled={orbitLocked}
                      className="py-0.5"
                    />
                  </div>

                  {orbitLocked && (
                    <span className="text-[10px] text-amber-400 flex items-center gap-1">
                      <Lock className="h-2.5 w-2.5" /> Orbit locked
                    </span>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Optical Features */}
            <Collapsible defaultOpen={true}>
              <CollapsibleTrigger className="flex items-center justify-between w-full py-1.5 px-2 bg-zinc-800/50 rounded text-xs font-medium text-left hover:bg-zinc-700/50 transition-colors">
                <div className="flex items-center gap-2">
                  <ChevronDown className="h-3 w-3 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                  <span>Optical Features</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0 hover:bg-zinc-600"
                  onClick={(e) => {
                    e.stopPropagation()
                    updateAttribute("focalLength", 50)
                    updateAttribute("focusDistance", 3)
                    updateAttribute("aperture", 2.8)
                    updateAttribute("sensorWidth", 36)
                    updateAttribute("sensorHeight", 24)
                  }}
                  title="Reset optical features to defaults"
                >
                  <RotateCcw className="h-3 w-3 text-muted-foreground" />
                </Button>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <div className="space-y-4 pt-3">
                  {/* Focal Length */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs flex items-center gap-1.5">
                        <Focus className="h-3 w-3" />
                        Focal Length
                      </Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.focalLength}
                          onChange={(e) => updateAttribute("focalLength", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right"
                          min={8}
                          max={800}
                        />
                        <span className="text-xs text-muted-foreground">mm</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.focalLength]}
                      onValueChange={([v]) => updateAttribute("focalLength", v)}
                      min={8}
                      max={200}
                      step={1}
                      className="py-1"
                    />
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>8mm</span>
                      <span>Wide</span>
                      <span>Normal</span>
                      <span>Tele</span>
                      <span>200mm</span>
                    </div>
                  </div>

                  {/* Aperture */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs flex items-center gap-1.5">
                        <Aperture className="h-3 w-3" />
                        Aperture
                      </Label>
                      <span className="text-xs font-mono">f/{attributes.aperture}</span>
                    </div>
                    <Slider
                      value={[attributes.aperture]}
                      onValueChange={([v]) => updateAttribute("aperture", v)}
                      min={1}
                      max={22}
                      step={0.1}
                      className="py-1"
                    />
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>f/1</span>
                      <span>Shallow DoF</span>
                      <span>Deep DoF</span>
                      <span>f/22</span>
                    </div>
                  </div>

                  {/* Focus Distance */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs flex items-center gap-1.5">
                        <Ruler className="h-3 w-3" />
                        Focus Distance
                      </Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.focusDistance}
                          onChange={(e) => updateAttribute("focusDistance", Number(e.target.value))}
                          className="w-16 h-6 text-xs text-right"
                          min={0.3}
                          max={100}
                          step={0.1}
                        />
                        <span className="text-xs text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.focusDistance]}
                      onValueChange={([v]) => updateAttribute("focusDistance", v)}
                      min={0.3}
                      max={30}
                      step={0.1}
                      className="py-1"
                    />
                  </div>

                  {/* Calculated FOV display */}
                  <div className="grid grid-cols-2 gap-2 p-2 rounded bg-muted/20 text-xs">
                    <div>
                      <span className="text-muted-foreground">H-FOV:</span>
                      <span className="ml-1 font-mono text-foreground">{hFov.toFixed(1)}°</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">V-FOV:</span>
                      <span className="ml-1 font-mono text-foreground">{vFov.toFixed(1)}°</span>
                    </div>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Depth of Field info */}
            <div className="grid grid-cols-3 gap-2 p-2 rounded bg-muted/20 text-xs">
              <div>
                <span className="text-green-400">Near:</span>
                <span className="ml-1 font-mono">{dof.near.toFixed(1)}m</span>
              </div>
              <div>
                <span className="text-cyan-400">Focus:</span>
                <span className="ml-1 font-mono">{attributes.focusDistance.toFixed(1)}m</span>
              </div>
              <div>
                <span className="text-red-400">Far:</span>
                <span className="ml-1 font-mono">{dof.far.toFixed(1)}m</span>
              </div>
            </div>

            {/* Ground Truth Frame Controls */}
            <Collapsible defaultOpen className="space-y-2">
              <CollapsibleTrigger className="flex items-center justify-between w-full py-1.5 px-2 bg-zinc-800/50 rounded text-xs font-medium text-left hover:bg-zinc-700/50 transition-colors">
                <div className="flex items-center gap-2">
                  <ChevronDown className="h-3 w-3 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                  <span>Ground Truth Frame</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0 hover:bg-zinc-600"
                  onClick={(e) => {
                    e.stopPropagation()
                    updateAttribute("groundTruthFrame", {
                      ...attributes.groundTruthFrame,
                      centerRayTilt: 0,
                      subjectScale: 1,
                      verticalOffset: 0,
                      frameHorizonPercent: 50,
                      vanishingPointPercent: 50, // Reset VP
                    })
                  }}
                  title="Reset ground truth frame to defaults"
                >
                  <RotateCcw className="h-3 w-3 text-muted-foreground" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-3 pt-1">
                <div className="space-y-3 pt-3 border-t border-border/50">
                  <div className="flex items-center gap-2">
                    <Target className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-xs font-medium text-amber-400">Ground Truth Frame</span>
                  </div>

                  {/* Center Ray Tilt */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-amber-300">Center Ray Tilt</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.groundTruthFrame?.centerRayTilt ?? 0}
                          onChange={(e) => {
                            const newGroundTruth = {
                              ...attributes.groundTruthFrame,
                              centerRayTilt: Number(e.target.value),
                            }
                            onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={1}
                          min={-45}
                          max={45}
                        />
                        <span className="text-[10px] text-muted-foreground">°</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.groundTruthFrame?.centerRayTilt ?? 0]}
                      onValueChange={([v]) => {
                        const newGroundTruth = {
                          ...attributes.groundTruthFrame,
                          centerRayTilt: v,
                        }
                        onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                      }}
                      min={-45}
                      max={45}
                      step={0.5}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>Down -45°</span>
                      <span>Level 0°</span>
                      <span>Up +45°</span>
                    </div>
                    <div className="text-[9px] text-muted-foreground text-center">
                      {(attributes.groundTruthFrame?.centerRayTilt ?? 0) < 0
                        ? "↓"
                        : (attributes.groundTruthFrame?.centerRayTilt ?? 0) > 0
                          ? "↑"
                          : "—"}{" "}
                      {(((attributes.groundTruthFrame?.centerRayTilt ?? 0) * Math.PI) / 180).toFixed(3)} rad
                    </div>
                  </div>

                  {/* Vanishing Point Percent */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-cyan-300">Vanishing Point</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.groundTruthFrame?.vanishingPointPercent ?? 50}
                          onChange={(e) => {
                            const newGroundTruth = {
                              ...attributes.groundTruthFrame,
                              vanishingPointPercent: Number(e.target.value),
                            }
                            onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={1}
                          min={0}
                          max={100}
                        />
                        <span className="text-[10px] text-muted-foreground">%</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.groundTruthFrame?.vanishingPointPercent ?? 50]}
                      onValueChange={([v]) => {
                        const newGroundTruth = {
                          ...attributes.groundTruthFrame,
                          vanishingPointPercent: v,
                        }
                        onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                      }}
                      min={0}
                      max={100}
                      step={1}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>Left 0%</span>
                      <span>Center 50%</span>
                      <span>Right 100%</span>
                    </div>
                  </div>

                  {/* Subject Scale */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-amber-300">Subject Scale</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.groundTruthFrame?.subjectScale ?? 1}
                          onChange={(e) => {
                            const newGroundTruth = {
                              ...attributes.groundTruthFrame,
                              subjectScale: Number(e.target.value),
                            }
                            onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.1}
                          min={0.1}
                          max={2}
                        />
                        <span className="text-[10px] text-muted-foreground">×</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.groundTruthFrame?.subjectScale ?? 1]}
                      onValueChange={([v]) => {
                        const newGroundTruth = {
                          ...attributes.groundTruthFrame,
                          subjectScale: v,
                        }
                        onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                      }}
                      min={0.1}
                      max={2}
                      step={0.05}
                      className="py-0.5"
                    />
                  </div>

                  {/* Vertical Offset */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-amber-300">Vertical Offset</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.groundTruthFrame?.verticalOffset ?? 0}
                          onChange={(e) => {
                            const newGroundTruth = {
                              ...attributes.groundTruthFrame,
                              verticalOffset: Number(e.target.value),
                            }
                            onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.1}
                          min={-5}
                          max={5}
                        />
                        <span className="text-[10px] text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.groundTruthFrame?.verticalOffset ?? 0]}
                      onValueChange={([v]) => {
                        const newGroundTruth = {
                          ...attributes.groundTruthFrame,
                          verticalOffset: v,
                        }
                        onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                      }}
                      min={-5}
                      max={5}
                      step={0.1}
                      className="py-0.5"
                    />
                  </div>

                  {/* Frame Horizon */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-cyan-300">Frame Horizon</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.groundTruthFrame?.frameHorizonPercent ?? 50}
                          onChange={(e) => {
                            const newGroundTruth = {
                              ...attributes.groundTruthFrame,
                              frameHorizonPercent: Number(e.target.value),
                            }
                            onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={1}
                          min={0}
                          max={100}
                        />
                        <span className="text-[10px] text-muted-foreground">%</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.groundTruthFrame?.frameHorizonPercent ?? 50]}
                      onValueChange={([v]) => {
                        const newGroundTruth = {
                          ...attributes.groundTruthFrame,
                          frameHorizonPercent: v,
                        }
                        onChange({ ...attributes, groundTruthFrame: newGroundTruth })
                      }}
                      min={0}
                      max={100}
                      step={1}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>Bottom 0%</span>
                      <span>Center 50%</span>
                      <span>Top 100%</span>
                    </div>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Annotation Settings section for global depth/size scaling */}
            <Collapsible defaultOpen={false}>
              <CollapsibleTrigger className="flex w-full items-center justify-between py-2 text-sm font-medium hover:text-foreground text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="text-purple-400">◈</span>
                  Annotation Settings
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 opacity-60 hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation()
                    // Reset annotation settings to defaults
                    const newSettings = {
                      globalDepthScale: 1.0,
                      globalSizeScale: 1.0,
                      foregroundDepth: 1.5,
                      midgroundDepth: 4.0,
                      backgroundDepth: 10.0,
                      showDepthConnectors: true,
                      snapToGroundTruth: false,
                    }
                    onChange({ ...attributes, annotationSettings: newSettings })
                  }}
                  title="Reset annotation settings to defaults"
                >
                  <RotateCcw className="h-3 w-3 text-muted-foreground" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-3 pt-1">
                <div className="space-y-3 pt-3 border-t border-border/50">
                  <div className="flex items-center gap-2">
                    <span className="text-purple-400 text-xs">●</span>
                    <span className="text-xs font-medium text-purple-400">Global Annotation Scales</span>
                  </div>

                  {/* Global Depth Scale */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-purple-300">Global Depth Scale</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.annotationSettings?.globalDepthScale ?? 1.0}
                          onChange={(e) => {
                            const newSettings = {
                              ...attributes.annotationSettings,
                              globalDepthScale: Number(e.target.value),
                            }
                            onChange({ ...attributes, annotationSettings: newSettings })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.1}
                          min={0.1}
                          max={5}
                        />
                        <span className="text-[10px] text-muted-foreground">×</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.annotationSettings?.globalDepthScale ?? 1.0]}
                      onValueChange={([v]) => {
                        const newSettings = {
                          ...attributes.annotationSettings,
                          globalDepthScale: v,
                        }
                        onChange({ ...attributes, annotationSettings: newSettings })
                      }}
                      min={0.1}
                      max={5}
                      step={0.1}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>0.1×</span>
                      <span>1× (default)</span>
                      <span>5×</span>
                    </div>
                  </div>

                  {/* Global Size Scale */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-purple-300">Global Size Scale</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.annotationSettings?.globalSizeScale ?? 1.0}
                          onChange={(e) => {
                            const newSettings = {
                              ...attributes.annotationSettings,
                              globalSizeScale: Number(e.target.value),
                            }
                            onChange({ ...attributes, annotationSettings: newSettings })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.1}
                          min={0.1}
                          max={3}
                        />
                        <span className="text-[10px] text-muted-foreground">×</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.annotationSettings?.globalSizeScale ?? 1.0]}
                      onValueChange={([v]) => {
                        const newSettings = {
                          ...attributes.annotationSettings,
                          globalSizeScale: v,
                        }
                        onChange({ ...attributes, annotationSettings: newSettings })
                      }}
                      min={0.1}
                      max={3}
                      step={0.1}
                      className="py-0.5"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground">
                      <span>0.1×</span>
                      <span>1× (default)</span>
                      <span>3×</span>
                    </div>
                  </div>

                  {/* Depth Zone Defaults */}
                  <div className="pt-2 border-t border-border/30">
                    <span className="text-xs font-medium text-purple-400/80">Depth Zone Defaults</span>
                  </div>

                  {/* Foreground Depth */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-green-300">Foreground</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.annotationSettings?.foregroundDepth ?? 1.5}
                          onChange={(e) => {
                            const newSettings = {
                              ...attributes.annotationSettings,
                              foregroundDepth: Number(e.target.value),
                            }
                            onChange({ ...attributes, annotationSettings: newSettings })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.5}
                          min={0.5}
                          max={10}
                        />
                        <span className="text-[10px] text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.annotationSettings?.foregroundDepth ?? 1.5]}
                      onValueChange={([v]) => {
                        const newSettings = {
                          ...attributes.annotationSettings,
                          foregroundDepth: v,
                        }
                        onChange({ ...attributes, annotationSettings: newSettings })
                      }}
                      min={0.5}
                      max={10}
                      step={0.5}
                      className="py-0.5"
                    />
                  </div>

                  {/* Midground Depth */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-amber-300">Midground</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.annotationSettings?.midgroundDepth ?? 4.0}
                          onChange={(e) => {
                            const newSettings = {
                              ...attributes.annotationSettings,
                              midgroundDepth: Number(e.target.value),
                            }
                            onChange({ ...attributes, annotationSettings: newSettings })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={0.5}
                          min={1}
                          max={20}
                        />
                        <span className="text-[10px] text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.annotationSettings?.midgroundDepth ?? 4.0]}
                      onValueChange={([v]) => {
                        const newSettings = {
                          ...attributes.annotationSettings,
                          midgroundDepth: v,
                        }
                        onChange({ ...attributes, annotationSettings: newSettings })
                      }}
                      min={1}
                      max={20}
                      step={0.5}
                      className="py-0.5"
                    />
                  </div>

                  {/* Background Depth */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-blue-300">Background</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={attributes.annotationSettings?.backgroundDepth ?? 10.0}
                          onChange={(e) => {
                            const newSettings = {
                              ...attributes.annotationSettings,
                              backgroundDepth: Number(e.target.value),
                            }
                            onChange({ ...attributes, annotationSettings: newSettings })
                          }}
                          className="w-16 h-6 text-xs text-right font-mono"
                          step={1}
                          min={5}
                          max={100}
                        />
                        <span className="text-[10px] text-muted-foreground">m</span>
                      </div>
                    </div>
                    <Slider
                      value={[attributes.annotationSettings?.backgroundDepth ?? 10.0]}
                      onValueChange={([v]) => {
                        const newSettings = {
                          ...attributes.annotationSettings,
                          backgroundDepth: v,
                        }
                        onChange({ ...attributes, annotationSettings: newSettings })
                      }}
                      min={5}
                      max={100}
                      step={1}
                      className="py-0.5"
                    />
                  </div>

                  {/* Toggle options */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-border/30">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-muted-foreground">Show Depth Connectors</Label>
                      <Checkbox
                        checked={attributes.annotationSettings?.showDepthConnectors ?? true}
                        onCheckedChange={(checked) => {
                          const newSettings = {
                            ...attributes.annotationSettings,
                            showDepthConnectors: checked as boolean,
                          }
                          onChange({ ...attributes, annotationSettings: newSettings })
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-muted-foreground">Snap to Ground Truth</Label>
                      <Checkbox
                        checked={attributes.annotationSettings?.snapToGroundTruth ?? false}
                        onCheckedChange={(checked) => {
                          const newSettings = {
                            ...attributes.annotationSettings,
                            snapToGroundTruth: checked as boolean,
                          }
                          onChange({ ...attributes, annotationSettings: newSettings })
                        }}
                      />
                    </div>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Depth Map Generation Section */}
            {depthMapEnabled !== undefined && ( // Only show if depth map generation is enabled
              <Collapsible defaultOpen={false}>
                <CollapsibleTrigger className="flex w-full items-center justify-between py-2 text-sm font-medium hover:text-foreground text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span className="text-blue-400">🌌</span>
                    Depth Map Generation
                  </div>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-3 pt-1">
                  <div className="space-y-3 pt-3 border-t border-border/50">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-muted-foreground">Depth Map Enabled</Label>
                      <Switch checked={depthMapEnabled} onCheckedChange={onDepthMapToggle} />
                    </div>
                    {depthMapEnabled && (
                      <>
                        <div className="flex items-center justify-between">
                          <Label className="text-xs text-muted-foreground">Model</Label>
                          <Select onValueChange={onModelChange} defaultValue={selectedModel}>
                            <SelectTrigger className="w-[180px] h-7 text-xs">
                              <SelectValue placeholder="Select a model" />
                            </SelectTrigger>
                            <SelectContent>
                              {availableModels?.map((model) => (
                                <SelectItem key={model.id} value={model.id} className="text-xs">
                                  {model.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <Button
                          onClick={onGenerateDepthMap}
                          disabled={isGenerating || !selectedModel}
                          className="w-full text-xs"
                        >
                          {isGenerating ? "Generating..." : "Generate Depth Map"}
                        </Button>
                      </>
                    )}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}
