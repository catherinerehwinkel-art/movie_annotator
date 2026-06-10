"use client"

import { useState } from "react"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChevronDown, RotateCcw, Focus, Aperture, Target } from "lucide-react"
import type { CameraAttributes } from "@/lib/types"

interface ThreeDControlsPanelProps {
  cameraAttributes: CameraAttributes
  onCameraAttributesChange: (attrs: CameraAttributes) => void
  visibilitySettings: {
    filmOverlay: boolean
    voxelGrid: boolean
    shotCamera: boolean
    focalDofPlanes: boolean
    userAnnotations: boolean
    aiSpatialBoxes: boolean
    groundTruthFrame: boolean
  }
  onVisibilityChange: (key: keyof ThreeDControlsPanelProps["visibilitySettings"], value: boolean) => void
  filmOverlayOpacity: number
  onFilmOverlayOpacityChange: (value: number) => void
  annotationCounts?: {
    user: number
    ai: number
  }
}

const SENSOR_FORMATS = [
  { value: "full-frame", label: "Full Frame (36×24mm)", width: 36, height: 24 },
  { value: "aps-c", label: "APS-C (23.5×15.6mm)", width: 23.5, height: 15.6 },
  { value: "aps-h", label: "APS-H (28.7×19mm)", width: 28.7, height: 19 },
  { value: "micro-43", label: "Micro 4/3 (17.3×13mm)", width: 17.3, height: 13 },
  { value: "medium-format", label: "Medium Format (44×33mm)", width: 44, height: 33 },
  { value: "super-35", label: "Super 35 (24.89×18.66mm)", width: 24.89, height: 18.66 },
  { value: "alexa-lf", label: "ARRI LF (36.7×25.54mm)", width: 36.7, height: 25.54 },
  { value: "red-v-raptor", label: "RED V-Raptor (40.96×21.6mm)", width: 40.96, height: 21.6 },
]

export function ThreeDControlsPanel({
  cameraAttributes,
  onCameraAttributesChange,
  visibilitySettings,
  onVisibilityChange,
  filmOverlayOpacity,
  onFilmOverlayOpacityChange,
  annotationCounts = { user: 0, ai: 0 },
}: ThreeDControlsPanelProps) {
  const [isOpticalOpen, setIsOpticalOpen] = useState(true)
  const [isGroundTruthOpen, setIsGroundTruthOpen] = useState(true)

  const updateAttribute = <K extends keyof CameraAttributes>(key: K, value: CameraAttributes[K]) => {
    onCameraAttributesChange({ ...cameraAttributes, [key]: value })
  }

  const updateGroundTruthFrame = (key: string, value: number) => {
    onCameraAttributesChange({
      ...cameraAttributes,
      groundTruthFrame: {
        ...cameraAttributes.groundTruthFrame,
        [key]: value,
      },
    })
  }

  // Calculate FOV from focal length and sensor size
  const sensorWidth = cameraAttributes.sensorWidth ?? 36
  const sensorHeight = cameraAttributes.sensorHeight ?? 24
  const focalLength = cameraAttributes.focalLength ?? 50
  const hFov = 2 * Math.atan(sensorWidth / (2 * focalLength)) * (180 / Math.PI)
  const vFov = 2 * Math.atan(sensorHeight / (2 * focalLength)) * (180 / Math.PI)

  // Calculate DOF (simplified)
  const aperture = cameraAttributes.aperture ?? 2.8
  const focusDistance = cameraAttributes.focusDistance ?? 5
  const coc = 0.03 // Circle of confusion for full frame
  const hyperfocal = (focalLength * focalLength) / (aperture * coc * 1000) + focalLength / 1000
  const dofNear =
    (focusDistance * (hyperfocal - focalLength / 1000)) / (hyperfocal + focusDistance - 2 * (focalLength / 1000))
  const dofFar = (focusDistance * (hyperfocal - focalLength / 1000)) / (hyperfocal - focusDistance)

  const zPosition = cameraAttributes.position?.z ?? 5

  return (
    <div className="h-full overflow-y-auto bg-[#0a0e1a] text-foreground">
      {/* 3D Visualization Controls Header */}
      <div className="sticky top-0 z-10 bg-[#0a0e1a] border-b border-border/30 px-4 py-3">
        <h3 className="text-sm font-medium">3D Visualization Controls</h3>
      </div>

      {/* Visibility Toggles */}
      <div className="px-4 py-3 space-y-2 border-b border-border/30">
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <Checkbox
              checked={visibilitySettings.filmOverlay}
              onCheckedChange={(checked) => onVisibilityChange("filmOverlay", !!checked)}
              className="h-3.5 w-3.5"
            />
            <span>Film Overlay</span>
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <Checkbox
              checked={visibilitySettings.voxelGrid}
              onCheckedChange={(checked) => onVisibilityChange("voxelGrid", !!checked)}
              className="h-3.5 w-3.5"
            />
            <span>Voxel Grid</span>
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer text-cyan-400">
            <Checkbox
              checked={visibilitySettings.shotCamera}
              onCheckedChange={(checked) => onVisibilityChange("shotCamera", !!checked)}
              className="h-3.5 w-3.5"
            />
            <span>Shot Camera</span>
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer text-pink-400">
            <Checkbox
              checked={visibilitySettings.focalDofPlanes}
              onCheckedChange={(checked) => onVisibilityChange("focalDofPlanes", !!checked)}
              className="h-3.5 w-3.5"
            />
            <span>Focal/DoF Planes</span>
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer text-blue-400">
            <Checkbox
              checked={visibilitySettings.userAnnotations}
              onCheckedChange={(checked) => onVisibilityChange("userAnnotations", !!checked)}
              className="h-3.5 w-3.5"
            />
            <span>User Annotations ({annotationCounts.user})</span>
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer text-amber-400">
            <Checkbox
              checked={visibilitySettings.aiSpatialBoxes}
              onCheckedChange={(checked) => onVisibilityChange("aiSpatialBoxes", !!checked)}
              className="h-3.5 w-3.5"
            />
            <span>AI Spatial Boxes ({annotationCounts.ai})</span>
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer text-green-400">
            <Checkbox
              checked={visibilitySettings.groundTruthFrame}
              onCheckedChange={(checked) => onVisibilityChange("groundTruthFrame", !!checked)}
              className="h-3.5 w-3.5"
            />
            <span>Ground Truth Frame</span>
          </label>
        </div>

        {/* Film Overlay Opacity */}
        <div className="pt-2">
          <Label className="text-xs text-muted-foreground">Film Overlay Opacity</Label>
          <Slider
            value={[filmOverlayOpacity]}
            onValueChange={([v]) => onFilmOverlayOpacityChange(v)}
            min={0}
            max={1}
            step={0.05}
            className="py-2"
          />
        </div>
      </div>

      {/* Camera Controls */}
      <div className="px-4 py-3 space-y-4">
        {/* FOV Info Display Only */}
        <div className="flex justify-between text-[10px] text-muted-foreground px-1 py-2 bg-zinc-800/30 rounded">
          <span>H-FOV: {hFov.toFixed(1)}°</span>
          <span className="text-cyan-400">Z: {zPosition.toFixed(1)}m</span>
          <span>V-FOV: {vFov.toFixed(1)}°</span>
        </div>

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
                value={focalLength}
                onChange={(e) => updateAttribute("focalLength", Number(e.target.value))}
                className="w-16 h-6 text-xs text-right font-mono bg-zinc-800/50 border-zinc-700"
                step={1}
                min={8}
                max={800}
              />
              <span className="text-xs text-muted-foreground">mm</span>
            </div>
          </div>
          <Slider
            value={[focalLength]}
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
            <span className="text-xs font-mono">f/{aperture}</span>
          </div>
          <Slider
            value={[aperture]}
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
              <Target className="h-3 w-3" />
              Focus Distance
            </Label>
            <div className="flex items-center gap-1">
              <Input
                type="number"
                value={focusDistance}
                onChange={(e) => updateAttribute("focusDistance", Number(e.target.value))}
                className="w-16 h-6 text-xs text-right font-mono bg-zinc-800/50 border-zinc-700"
                step={0.1}
                min={0.3}
                max={100}
              />
              <span className="text-xs text-muted-foreground">m</span>
            </div>
          </div>
          <Slider
            value={[focusDistance]}
            onValueChange={([v]) => updateAttribute("focusDistance", v)}
            min={0.3}
            max={30}
            step={0.1}
            className="py-1"
          />
          <div className="flex justify-between text-[10px] text-muted-foreground pt-1">
            <span className="text-green-400">Near: {dofNear > 0 ? dofNear.toFixed(1) : "∞"}m</span>
            <span className="text-cyan-400">Focus: {focusDistance.toFixed(1)}m</span>
            <span className="text-red-400">Far: {dofFar > 0 && dofFar < 1000 ? dofFar.toFixed(1) : "∞"}m</span>
          </div>
        </div>

        {/* Sensor Size */}
        <div className="space-y-2">
          <Label className="text-xs">Sensor Size</Label>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-1">
              <Input
                type="number"
                value={sensorWidth}
                onChange={(e) => updateAttribute("sensorWidth", Number(e.target.value))}
                className="h-6 text-xs font-mono bg-zinc-800/50 border-zinc-700"
                step={0.1}
              />
              <span className="text-[10px] text-muted-foreground">W</span>
            </div>
            <div className="flex items-center gap-1">
              <Input
                type="number"
                value={sensorHeight}
                onChange={(e) => updateAttribute("sensorHeight", Number(e.target.value))}
                className="h-6 text-xs font-mono bg-zinc-800/50 border-zinc-700"
                step={0.1}
              />
              <span className="text-[10px] text-muted-foreground">H</span>
            </div>
          </div>
          <Select
            value={SENSOR_FORMATS.find((f) => f.width === sensorWidth && f.height === sensorHeight)?.value || "custom"}
            onValueChange={(value) => {
              const format = SENSOR_FORMATS.find((f) => f.value === value)
              if (format) {
                onCameraAttributesChange({
                  ...cameraAttributes,
                  sensorWidth: format.width,
                  sensorHeight: format.height,
                })
              }
            }}
          >
            <SelectTrigger className="h-7 text-xs bg-zinc-800/50 border-zinc-700">
              <SelectValue placeholder="Sensor format..." />
            </SelectTrigger>
            <SelectContent>
              {SENSOR_FORMATS.map((format) => (
                <SelectItem key={format.value} value={format.value} className="text-xs">
                  {format.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Camera Height */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs">Camera Height</Label>
            <div className="flex items-center gap-1">
              <Input
                type="number"
                value={cameraAttributes.position?.y ?? 1.6}
                onChange={(e) => {
                  const newY = Number(e.target.value)
                  updateAttribute("position", {
                    ...(cameraAttributes.position ?? { x: 0, y: 1.6, z: 5 }),
                    y: newY,
                  })
                }}
                className="w-16 h-6 text-xs text-right font-mono bg-zinc-800/50 border-zinc-700"
                step={0.1}
                min={0}
                max={10}
              />
              <span className="text-xs text-muted-foreground">m</span>
            </div>
          </div>
          <Slider
            value={[cameraAttributes.position?.y ?? 1.6]}
            onValueChange={([v]) => {
              updateAttribute("position", {
                ...(cameraAttributes.position ?? { x: 0, y: 1.6, z: 5 }),
                y: v,
              })
            }}
            min={0}
            max={5}
            step={0.1}
            className="py-1"
          />
        </div>

        {/* Ground Truth Frame Section */}
        <Collapsible open={isGroundTruthOpen} onOpenChange={setIsGroundTruthOpen}>
          <CollapsibleTrigger className="flex items-center justify-between w-full py-2 px-2 bg-zinc-800/30 rounded text-xs font-medium hover:bg-zinc-700/30 transition-colors">
            <div className="flex items-center gap-2">
              <span className="text-green-400">Ground Truth Frame</span>
            </div>
            <ChevronDown className={`h-3 w-3 transition-transform ${isGroundTruthOpen ? "rotate-180" : ""}`} />
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 pt-3">
            {/* Center Ray Tilt */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-green-400">Center Ray Tilt</Label>
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    value={cameraAttributes.groundTruthFrame?.centerRayTilt ?? 0}
                    onChange={(e) => updateGroundTruthFrame("centerRayTilt", Number(e.target.value))}
                    className="w-16 h-6 text-xs text-right font-mono bg-zinc-800/50 border-zinc-700"
                    step={1}
                    min={-45}
                    max={45}
                  />
                  <span className="text-xs text-muted-foreground">°</span>
                </div>
              </div>
              <Slider
                value={[cameraAttributes.groundTruthFrame?.centerRayTilt ?? 0]}
                onValueChange={([v]) => updateGroundTruthFrame("centerRayTilt", v)}
                min={-45}
                max={45}
                step={0.5}
                className="py-1"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>-45° (down)</span>
                <span>0° (level)</span>
                <span>+45° (up)</span>
              </div>
              <div className="text-[10px] text-green-400 text-center">
                {(cameraAttributes.groundTruthFrame?.centerRayTilt ?? 0) < 0
                  ? "Looking down "
                  : (cameraAttributes.groundTruthFrame?.centerRayTilt ?? 0) > 0
                    ? "Looking up "
                    : "Level "}
                {Math.abs(cameraAttributes.groundTruthFrame?.centerRayTilt ?? 0).toFixed(1)}° (
                {Math.abs(((cameraAttributes.groundTruthFrame?.centerRayTilt ?? 0) * Math.PI) / 180).toFixed(3)} rad)
              </div>
            </div>

            {/* Subject Scale */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-green-400">Subject Scale</Label>
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    value={cameraAttributes.groundTruthFrame?.subjectScale ?? 1}
                    onChange={(e) => updateGroundTruthFrame("subjectScale", Number(e.target.value))}
                    className="w-16 h-6 text-xs text-right font-mono bg-zinc-800/50 border-zinc-700"
                    step={0.1}
                    min={0.1}
                    max={3}
                  />
                  <span className="text-xs text-muted-foreground">×</span>
                </div>
              </div>
              <Slider
                value={[cameraAttributes.groundTruthFrame?.subjectScale ?? 1]}
                onValueChange={([v]) => updateGroundTruthFrame("subjectScale", v)}
                min={0.1}
                max={3}
                step={0.05}
                className="py-1"
              />
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Reset Button */}
        <Button
          variant="outline"
          size="sm"
          className="w-full mt-4 bg-transparent"
          onClick={() => {
            onCameraAttributesChange({
              ...cameraAttributes,
              focalLength: 50,
              aperture: 2.8,
              focusDistance: 5,
              sensorWidth: 36,
              sensorHeight: 24,
              position: { x: 0, y: 1.6, z: 5 },
              groundTruthFrame: {
                ...cameraAttributes.groundTruthFrame,
                centerRayTilt: 0,
                subjectScale: 1,
              },
            })
          }}
        >
          <RotateCcw className="h-3 w-3 mr-2" />
          Reset View
        </Button>
      </div>
    </div>
  )
}
