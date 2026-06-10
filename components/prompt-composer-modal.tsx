"use client"

import { useState, useEffect, useMemo } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  Copy,
  Check,
  Lock,
  Unlock,
  Film,
  Eye,
  Sun,
  Palette,
  Move,
  Focus,
  Aperture,
  Users,
  MapPin,
  Clock,
  Sparkles,
  Layers,
  Plus,
  X,
  GripVertical,
  Wand2,
  GitCompare,
  RotateCw,
  Orbit,
  Move3D,
  Download,
  FileImage,
  FileCode,
  Box,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Target,
  Camera,
  ImageIcon,
  FileType,
  Zap,
  Grid3X3,
} from "lucide-react"
import { toast } from "sonner"
import type {
  PromptPortion,
  PromptPortionType,
  ComposedPrompt,
  CameraAttributes,
  SceneAnalysis,
  CameraAttributesDifferential,
  Annotation,
} from "@/lib/types"
import { computeCameraDifferential, formatDifferentialForPrompt } from "@/lib/types"

interface PromptComposerModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  frameImageUrl?: string
  sceneAnalysis?: SceneAnalysis | null
  cameraAttributes?: CameraAttributes
  originalCameraAttributes?: CameraAttributes
  annotations?: Annotation[]
  onPromptGenerated?: (prompt: ComposedPrompt) => void
  onExportRequest?: (format: ExportFormat, viewAngles?: ViewAngle[]) => void
}

type ExportFormat =
  | "png"
  | "svg"
  | "jpg" // 2D formats
  | "obj"
  | "stl"
  | "dae"
  | "fbx"
  | "dwg"
  | "dxf"
  | "usdz"
  | "gltf" // 3D formats

type ViewAngle = "front" | "back" | "left" | "right" | "top" | "perspective"

interface PromptSegment {
  id: string
  text: string
  category: "subject" | "action" | "setting" | "mood" | "style" | "lighting" | "camera" | "technical"
  alternatives: string[]
  isEditing: boolean
  isHighlighted: boolean
}

interface DifferentialMatrixEntry {
  id: string
  label: string
  enabled: boolean
  focalLengthDelta: number
  apertureDelta: number
  positionDelta: { x: number; y: number; z: number }
  rotationDelta: { pan: number; tilt: number; roll: number }
  orbitDelta: { azimuth: number; elevation: number; distance: number }
}

const WHAT_PORTION_TYPES: { type: PromptPortionType; label: string; icon: any; placeholder: string }[] = [
  { type: "subject", label: "Subject", icon: Users, placeholder: "Main subject(s) in the scene..." },
  { type: "action", label: "Action", icon: Move, placeholder: "What is happening..." },
  { type: "setting", label: "Setting", icon: MapPin, placeholder: "Location and environment..." },
  { type: "objects", label: "Objects", icon: Layers, placeholder: "Supporting elements..." },
  { type: "mood", label: "Mood", icon: Sparkles, placeholder: "Emotional atmosphere..." },
  { type: "time", label: "Time", icon: Clock, placeholder: "Time of day or era..." },
  { type: "style", label: "Style", icon: Palette, placeholder: "Visual style reference..." },
]

const HOW_PORTION_TYPES: { type: PromptPortionType; label: string; icon: any; placeholder: string }[] = [
  { type: "shot-type", label: "Shot Type", icon: Film, placeholder: "Wide, medium, close-up..." },
  { type: "angle", label: "Angle", icon: Eye, placeholder: "High, low, eye-level, Dutch..." },
  { type: "focal-length", label: "Lens", icon: Focus, placeholder: "24mm wide, 85mm portrait..." },
  { type: "aperture", label: "DOF", icon: Aperture, placeholder: "Shallow bokeh, deep focus..." },
  { type: "movement", label: "Movement", icon: Move, placeholder: "Static, tracking, dolly..." },
  { type: "lighting", label: "Lighting", icon: Sun, placeholder: "Key light, natural..." },
  { type: "color-grade", label: "Color", icon: Palette, placeholder: "Warm, cool, desaturated..." },
  {
    type: "position" as PromptPortionType,
    label: "Position",
    icon: Move3D,
    placeholder: "Camera position in space...",
  },
  { type: "rotation" as PromptPortionType, label: "Rotation", icon: RotateCw, placeholder: "Pan, tilt, roll..." },
  { type: "orbit" as PromptPortionType, label: "Orbit", icon: Orbit, placeholder: "Orbital camera movement..." },
]

const MOOD_ALTERNATIVES: Record<string, string[]> = {
  default: [
    "playful, mischievous, energetic mood",
    "sleepy, content, tranquil mood",
    "alert, watchful, curious mood",
    "dramatic, intense, serious mood",
    "warm, cozy, inviting mood",
    "mysterious, ethereal, dreamlike mood",
    "bold, confident, powerful mood",
  ],
}

const STYLE_ALTERNATIVES = [
  "high-resolution photographic image",
  "cinematic film still",
  "digital painting",
  "oil painting style",
  "watercolor illustration",
  "3D render",
  "anime style",
  "vintage film photography",
]

const LIGHTING_ALTERNATIVES = [
  "soft diffused natural light",
  "dramatic chiaroscuro lighting",
  "golden hour warm light",
  "cool blue hour lighting",
  "harsh midday sun",
  "neon-lit urban night",
  "studio three-point lighting",
  "candlelit warm glow",
]

const PLATFORM_PRESETS = {
  midjourney: { prefix: "", suffix: "--ar 16:9 --v 6", separator: ", " },
  sora: { prefix: "", suffix: "", separator: ". " },
  dalle: { prefix: "", suffix: "", separator: ", " },
  "stable-diffusion": { prefix: "", suffix: "", separator: ", " },
  runway: { prefix: "", suffix: "", separator: ". " },
}

function SegmentedPromptText({
  segments,
  onSegmentClick,
  onSegmentUpdate,
}: {
  segments: PromptSegment[]
  onSegmentClick: (id: string) => void
  onSegmentUpdate: (id: string, newText: string) => void
}) {
  return (
    <div className="p-4 rounded-lg bg-muted/30 border border-border text-sm leading-relaxed">
      {segments.map((segment, index) => (
        <span key={segment.id}>
          <Popover>
            <PopoverTrigger asChild>
              <span
                className={`cursor-pointer transition-all rounded px-0.5 ${
                  segment.isHighlighted ? "bg-orange-500 text-white" : "hover:bg-primary/20 hover:text-primary"
                }`}
                onClick={() => onSegmentClick(segment.id)}
              >
                {segment.text}
              </span>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-2" align="start">
              <div className="space-y-2">
                <Label className="text-xs font-medium uppercase text-muted-foreground">{segment.category}</Label>
                <Input
                  value={segment.text}
                  onChange={(e) => onSegmentUpdate(segment.id, e.target.value)}
                  className="text-sm"
                />
                {segment.alternatives.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Alternatives</Label>
                      {segment.alternatives.map((alt, i) => (
                        <button
                          key={i}
                          className="w-full text-left text-xs p-2 rounded hover:bg-accent transition-colors"
                          onClick={() => onSegmentUpdate(segment.id, alt)}
                        >
                          {alt}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </PopoverContent>
          </Popover>
          {index < segments.length - 1 && ", "}
        </span>
      ))}
    </div>
  )
}

function ExportPanel({
  onExport,
  frameImageUrl,
}: {
  onExport: (format: ExportFormat, angles: ViewAngle[]) => void
  frameImageUrl?: string
}) {
  const [selectedAngles, setSelectedAngles] = useState<ViewAngle[]>(["front", "perspective"])
  const [is2DOpen, setIs2DOpen] = useState(true)
  const [is3DOpen, setIs3DOpen] = useState(true)

  const toggleAngle = (angle: ViewAngle) => {
    setSelectedAngles((prev) => (prev.includes(angle) ? prev.filter((a) => a !== angle) : [...prev, angle]))
  }

  const angles: ViewAngle[] = ["front", "back", "left", "right", "top", "perspective"]

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Download className="h-4 w-4" />
        Export Options
      </div>

      {/* View Angles Selection */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">View Angles (for 2D exports)</Label>
        <div className="flex flex-wrap gap-2">
          {angles.map((angle) => (
            <Button
              key={angle}
              size="sm"
              variant={selectedAngles.includes(angle) ? "default" : "outline"}
              className="text-xs h-7"
              onClick={() => toggleAngle(angle)}
            >
              {angle}
            </Button>
          ))}
        </div>
      </div>

      {/* 2D Exports */}
      <Collapsible open={is2DOpen} onOpenChange={setIs2DOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 text-sm font-medium w-full hover:text-primary transition-colors">
          {is2DOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          <FileImage className="h-4 w-4" />
          2D Exports
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">
          <div className="grid grid-cols-3 gap-2">
            <Button
              size="sm"
              variant="outline"
              className="text-xs bg-transparent"
              onClick={() => onExport("png", selectedAngles)}
            >
              <ImageIcon className="h-3 w-3 mr-1" />
              PNG
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-xs bg-transparent"
              onClick={() => onExport("svg", selectedAngles)}
            >
              <FileCode className="h-3 w-3 mr-1" />
              SVG
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-xs bg-transparent"
              onClick={() => onExport("jpg", selectedAngles)}
            >
              <ImageIcon className="h-3 w-3 mr-1" />
              JPG
            </Button>
          </div>
        </CollapsibleContent>
      </Collapsible>

      {/* 3D Exports */}
      <Collapsible open={is3DOpen} onOpenChange={setIs3DOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 text-sm font-medium w-full hover:text-primary transition-colors">
          {is3DOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          <Box className="h-4 w-4" />
          3D Exports
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">
          <div className="grid grid-cols-4 gap-2">
            {(["obj", "stl", "gltf", "usdz", "fbx", "dae", "dwg", "dxf"] as ExportFormat[]).map((format) => (
              <Button
                key={format}
                size="sm"
                variant="outline"
                className="text-xs uppercase bg-transparent"
                onClick={() => onExport(format, selectedAngles)}
              >
                .{format}
              </Button>
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

function CameraParametersPanel({
  cameraAttributes,
  annotations,
}: {
  cameraAttributes?: CameraAttributes
  annotations?: Annotation[]
}) {
  if (!cameraAttributes) {
    return <div className="text-center py-4 text-muted-foreground text-sm">No camera parameters available</div>
  }

  const pos = cameraAttributes.position ?? { x: 0, y: 0, z: 5 }
  const rot = cameraAttributes.rotation ?? {
    pan: 0,
    tilt: 0,
    roll: 0,
    orbitAzimuth: 0,
    orbitElevation: 0,
    orbitDistance: 5,
  }
  const gtf = cameraAttributes.groundTruthFrame ?? {}

  return (
    <div className="space-y-4 text-xs">
      {/* World Origin Offsets */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 font-medium">
          <Crosshair className="h-3 w-3" />
          World Origin Offsets
        </div>
        <div className="grid grid-cols-3 gap-2 p-2 rounded bg-muted/30">
          <div>
            <span className="text-muted-foreground">X:</span>
            <span className="ml-1 font-mono text-red-400">{pos.x.toFixed(2)}m</span>
          </div>
          <div>
            <span className="text-muted-foreground">Y:</span>
            <span className="ml-1 font-mono text-green-400">{pos.y.toFixed(2)}m</span>
          </div>
          <div>
            <span className="text-muted-foreground">Z:</span>
            <span className="ml-1 font-mono text-blue-400">{pos.z.toFixed(2)}m</span>
          </div>
        </div>
      </div>

      {/* Optical Features */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 font-medium">
          <Focus className="h-3 w-3" />
          Optical Features
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 rounded bg-muted/30">
          <div>
            <span className="text-muted-foreground">Focal Length:</span>
            <span className="ml-1 font-mono">{cameraAttributes.focalLength}mm</span>
          </div>
          <div>
            <span className="text-muted-foreground">Aperture:</span>
            <span className="ml-1 font-mono">f/{cameraAttributes.aperture}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Focus Dist:</span>
            <span className="ml-1 font-mono">{(cameraAttributes.focusDistance ?? 5).toFixed(2)}m</span>
          </div>
          <div>
            <span className="text-muted-foreground">Sensor:</span>
            <span className="ml-1 font-mono">
              {cameraAttributes.sensorWidth}x{cameraAttributes.sensorHeight}mm
            </span>
          </div>
        </div>
      </div>

      {/* Rotation */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 font-medium">
          <RotateCw className="h-3 w-3" />
          Rotation
        </div>
        <div className="grid grid-cols-3 gap-2 p-2 rounded bg-muted/30">
          <div>
            <span className="text-muted-foreground">Pan:</span>
            <span className="ml-1 font-mono">{rot.pan.toFixed(1)}°</span>
          </div>
          <div>
            <span className="text-muted-foreground">Tilt:</span>
            <span className="ml-1 font-mono">{rot.tilt.toFixed(1)}°</span>
          </div>
          <div>
            <span className="text-muted-foreground">Roll:</span>
            <span className="ml-1 font-mono">{rot.roll.toFixed(1)}°</span>
          </div>
        </div>
      </div>

      {/* Ground Truth Frame */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 font-medium">
          <Target className="h-3 w-3" />
          Ground Truth Frame
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 rounded bg-muted/30">
          <div>
            <span className="text-muted-foreground">Center Ray Tilt:</span>
            <span className="ml-1 font-mono">{(gtf.centerRayTilt ?? 0).toFixed(1)}°</span>
          </div>
          <div>
            <span className="text-muted-foreground">Frame Horizon:</span>
            <span className="ml-1 font-mono">{(gtf.frameHorizonPercent ?? 50).toFixed(0)}%</span>
          </div>
          <div>
            <span className="text-muted-foreground">Subject Scale:</span>
            <span className="ml-1 font-mono">{(gtf.subjectScale ?? 1).toFixed(2)}x</span>
          </div>
          <div>
            <span className="text-muted-foreground">V. Offset:</span>
            <span className="ml-1 font-mono">{(gtf.verticalOffset ?? 0).toFixed(2)}m</span>
          </div>
        </div>
      </div>

      {/* DOF */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 font-medium">
          <Aperture className="h-3 w-3" />
          Depth of Field
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 rounded bg-muted/30">
          <div>
            <span className="text-muted-foreground">Near:</span>
            <span className="ml-1 font-mono text-green-400">{(cameraAttributes.dofNear ?? 0).toFixed(2)}m</span>
          </div>
          <div>
            <span className="text-muted-foreground">Far:</span>
            <span className="ml-1 font-mono text-red-400">{(cameraAttributes.dofFar ?? 100).toFixed(2)}m</span>
          </div>
        </div>
      </div>

      {/* Annotations Summary */}
      {annotations && annotations.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 font-medium">
            <Layers className="h-3 w-3" />
            Annotations ({annotations.length})
          </div>
          <div className="max-h-24 overflow-y-auto space-y-1 p-2 rounded bg-muted/30">
            {annotations.slice(0, 5).map((ann) => (
              <div key={ann.id} className="flex items-center justify-between">
                <span className="truncate">{ann.label || ann.text || "Annotation"}</span>
                {ann.depth && <span className="font-mono text-muted-foreground">{ann.depth.toFixed(1)}m</span>}
              </div>
            ))}
            {annotations.length > 5 && <div className="text-muted-foreground">+{annotations.length - 5} more</div>}
          </div>
        </div>
      )}
    </div>
  )
}

function DifferentialMatrixPanel({
  entries,
  onEntriesChange,
  cameraAttributes,
}: {
  entries: DifferentialMatrixEntry[]
  onEntriesChange: (entries: DifferentialMatrixEntry[]) => void
  cameraAttributes?: CameraAttributes
}) {
  const addEntry = () => {
    const newEntry: DifferentialMatrixEntry = {
      id: `diff-${Date.now()}`,
      label: `Variation ${entries.length + 1}`,
      enabled: true,
      focalLengthDelta: 0,
      apertureDelta: 0,
      positionDelta: { x: 0, y: 0, z: 0 },
      rotationDelta: { pan: 0, tilt: 0, roll: 0 },
      orbitDelta: { azimuth: 0, elevation: 0, distance: 0 },
    }
    onEntriesChange([...entries, newEntry])
  }

  const updateEntry = (id: string, updates: Partial<DifferentialMatrixEntry>) => {
    onEntriesChange(entries.map((e) => (e.id === id ? { ...e, ...updates } : e)))
  }

  const removeEntry = (id: string) => {
    onEntriesChange(entries.filter((e) => e.id !== id))
  }

  const presets = [
    { label: "Dolly In", positionDelta: { x: 0, y: 0, z: -2 } },
    { label: "Dolly Out", positionDelta: { x: 0, y: 0, z: 2 } },
    { label: "Pan Left 15°", rotationDelta: { pan: -15, tilt: 0, roll: 0 } },
    { label: "Pan Right 15°", rotationDelta: { pan: 15, tilt: 0, roll: 0 } },
    { label: "Tilt Up 10°", rotationDelta: { pan: 0, tilt: 10, roll: 0 } },
    { label: "Tilt Down 10°", rotationDelta: { pan: 0, tilt: -10, roll: 0 } },
    { label: "Orbit 45°", orbitDelta: { azimuth: 45, elevation: 0, distance: 0 } },
    { label: "Telephoto (+50mm)", focalLengthDelta: 50 },
    { label: "Wide (-20mm)", focalLengthDelta: -20 },
    { label: "Shallow DOF (-2 stops)", apertureDelta: -2 },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Grid3X3 className="h-4 w-4" />
          Creative Perspective Matrix
        </div>
        <Button size="sm" variant="outline" onClick={addEntry}>
          <Plus className="h-3 w-3 mr-1" />
          Add Variation
        </Button>
      </div>

      <div className="text-xs text-muted-foreground">
        Generate serial imagery with perspective changes. Each variation creates a differential prompt.
      </div>

      {/* Quick Presets */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">Quick Presets</Label>
        <div className="flex flex-wrap gap-1">
          {presets.map((preset, i) => (
            <Button
              key={i}
              size="sm"
              variant="ghost"
              className="text-xs h-6 px-2"
              onClick={() => {
                const newEntry: DifferentialMatrixEntry = {
                  id: `diff-${Date.now()}`,
                  label: preset.label,
                  enabled: true,
                  focalLengthDelta: preset.focalLengthDelta ?? 0,
                  apertureDelta: preset.apertureDelta ?? 0,
                  positionDelta: preset.positionDelta ?? { x: 0, y: 0, z: 0 },
                  rotationDelta: preset.rotationDelta ?? { pan: 0, tilt: 0, roll: 0 },
                  orbitDelta: preset.orbitDelta ?? { azimuth: 0, elevation: 0, distance: 0 },
                }
                onEntriesChange([...entries, newEntry])
              }}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Entries */}
      <ScrollArea className="max-h-48">
        <div className="space-y-2">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className={`p-2 rounded border text-xs ${entry.enabled ? "bg-card" : "bg-muted/30 opacity-60"}`}
            >
              <div className="flex items-center justify-between mb-2">
                <Input
                  value={entry.label}
                  onChange={(e) => updateEntry(entry.id, { label: e.target.value })}
                  className="h-6 text-xs w-32"
                />
                <div className="flex items-center gap-1">
                  <Switch
                    checked={entry.enabled}
                    onCheckedChange={(checked) => updateEntry(entry.id, { enabled: checked })}
                  />
                  <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => removeEntry(entry.id)}>
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[10px]">
                {entry.focalLengthDelta !== 0 && (
                  <span className="text-amber-400">
                    FL: {entry.focalLengthDelta > 0 ? "+" : ""}
                    {entry.focalLengthDelta}mm
                  </span>
                )}
                {entry.apertureDelta !== 0 && (
                  <span className="text-green-400">
                    f/: {entry.apertureDelta > 0 ? "+" : ""}
                    {entry.apertureDelta}
                  </span>
                )}
                {(entry.positionDelta.x !== 0 || entry.positionDelta.y !== 0 || entry.positionDelta.z !== 0) && (
                  <span className="text-blue-400">
                    Pos: ({entry.positionDelta.x}, {entry.positionDelta.y}, {entry.positionDelta.z})
                  </span>
                )}
                {(entry.rotationDelta.pan !== 0 ||
                  entry.rotationDelta.tilt !== 0 ||
                  entry.rotationDelta.roll !== 0) && (
                  <span className="text-pink-400">
                    Rot: P{entry.rotationDelta.pan}° T{entry.rotationDelta.tilt}°
                  </span>
                )}
                {(entry.orbitDelta.azimuth !== 0 || entry.orbitDelta.elevation !== 0) && (
                  <span className="text-purple-400">
                    Orbit: {entry.orbitDelta.azimuth}° / {entry.orbitDelta.elevation}°
                  </span>
                )}
              </div>
            </div>
          ))}
          {entries.length === 0 && (
            <div className="text-center py-4 text-muted-foreground text-xs">
              Add variations to generate serial imagery with perspective changes
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

function PortionChip({
  portion,
  onUpdate,
  onRemove,
  onToggle,
  onLockToggle,
  isEditing,
  onEditStart,
  onEditEnd,
}: {
  portion: PromptPortion
  onUpdate: (value: string) => void
  onRemove: () => void
  onToggle: () => void
  onLockToggle?: () => void
  isEditing: boolean
  onEditStart: () => void
  onEditEnd: () => void
}) {
  const [editValue, setEditValue] = useState(portion.value)

  const allTypes = [...WHAT_PORTION_TYPES, ...HOW_PORTION_TYPES]
  const typeConfig = allTypes.find((t) => t.type === portion.type)
  const Icon = typeConfig?.icon || Layers

  const handleSave = () => {
    onUpdate(editValue)
    onEditEnd()
  }

  useEffect(() => {
    setEditValue(portion.value)
  }, [portion.value])

  if (isEditing) {
    return (
      <div className="flex flex-col gap-2 p-3 rounded-lg border-2 border-primary bg-primary/5">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium">{portion.label}</span>
        </div>
        <Textarea
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          className="min-h-[60px] text-sm"
          placeholder={typeConfig?.placeholder}
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onEditEnd}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave}>
            Save
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`group flex items-start gap-2 p-2 rounded-lg border transition-all cursor-pointer hover:border-primary/50 ${
        portion.enabled ? "bg-card" : "bg-muted/30 opacity-60"
      } ${portion.locked ? "border-amber-500/50" : "border-border"}`}
      onClick={onEditStart}
    >
      <div className="flex-shrink-0 mt-0.5">
        <GripVertical className="h-4 w-4 text-muted-foreground/50" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <Icon className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">{portion.label}</span>
          {portion.locked && <Lock className="h-3 w-3 text-amber-500" />}
        </div>
        <p className="text-sm text-foreground line-clamp-2">
          {portion.value || <span className="italic text-muted-foreground">Click to add...</span>}
        </p>
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {portion.category === "what" && onLockToggle && (
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={(e) => {
              e.stopPropagation()
              onLockToggle()
            }}
          >
            {portion.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
          </Button>
        )}
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6"
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
        >
          {portion.enabled ? <Eye className="h-3 w-3" /> : <Eye className="h-3 w-3 opacity-50" />}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-destructive"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          <X className="h-3 w-3" />
        </Button>
      </div>
    </div>
  )
}

export function PromptComposerModal({
  open,
  onOpenChange,
  frameImageUrl,
  sceneAnalysis,
  cameraAttributes,
  originalCameraAttributes,
  annotations,
  onPromptGenerated,
  onExportRequest,
}: PromptComposerModalProps) {
  const [portions, setPortions] = useState<PromptPortion[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [platform, setPlatform] = useState<keyof typeof PLATFORM_PRESETS>("midjourney")
  const [copied, setCopied] = useState(false)
  const [lockContent, setLockContent] = useState(true)
  const [showDifferential, setShowDifferential] = useState(true)
  const [activeTab, setActiveTab] = useState("compose")

  const [segments, setSegments] = useState<PromptSegment[]>([])

  const [differentialMatrix, setDifferentialMatrix] = useState<DifferentialMatrixEntry[]>([])
  const [useGroundTruth, setUseGroundTruth] = useState(true)

  const differential: CameraAttributesDifferential | null = useMemo(() => {
    if (!originalCameraAttributes || !cameraAttributes) return null
    return computeCameraDifferential(originalCameraAttributes, cameraAttributes)
  }, [originalCameraAttributes, cameraAttributes])

  const differentialText = useMemo(() => {
    if (!differential) return ""
    return formatDifferentialForPrompt(differential)
  }, [differential])

  useEffect(() => {
    if (!open) return

    const newSegments: PromptSegment[] = []

    // Build segments from scene analysis
    if (sceneAnalysis) {
      // Subject segment
      if (sceneAnalysis.spatialFeatures && sceneAnalysis.spatialFeatures.length > 0) {
        const subjects = sceneAnalysis.spatialFeatures
          .filter((f) => f.confidence > 0.5)
          .map((f) => f.label)
          .slice(0, 3)
          .join(", ")
        if (subjects) {
          newSegments.push({
            id: "seg-subject",
            text: subjects,
            category: "subject",
            alternatives: [],
            isEditing: false,
            isHighlighted: false,
          })
        }
      }

      // Setting/cinematography
      if (sceneAnalysis.cinematography) {
        newSegments.push({
          id: "seg-setting",
          text: sceneAnalysis.cinematography,
          category: "setting",
          alternatives: STYLE_ALTERNATIVES,
          isEditing: false,
          isHighlighted: false,
        })
      }

      // Lighting
      if (sceneAnalysis.lighting) {
        newSegments.push({
          id: "seg-lighting",
          text: sceneAnalysis.lighting,
          category: "lighting",
          alternatives: LIGHTING_ALTERNATIVES,
          isEditing: false,
          isHighlighted: false,
        })
      }

      // Mood
      newSegments.push({
        id: "seg-mood",
        text: "curious, alert mood",
        category: "mood",
        alternatives: MOOD_ALTERNATIVES.default,
        isEditing: false,
        isHighlighted: false,
      })

      // Camera angle
      if (sceneAnalysis.cameraAngle) {
        newSegments.push({
          id: "seg-angle",
          text: sceneAnalysis.cameraAngle,
          category: "camera",
          alternatives: ["high angle", "low angle", "eye level", "Dutch angle", "bird's eye view", "worm's eye view"],
          isEditing: false,
          isHighlighted: false,
        })
      }
    }

    // Camera technical details
    if (cameraAttributes) {
      newSegments.push({
        id: "seg-focal",
        text: `${cameraAttributes.focalLength}mm lens`,
        category: "technical",
        alternatives: ["24mm wide angle", "35mm standard", "50mm normal", "85mm portrait", "135mm telephoto"],
        isEditing: false,
        isHighlighted: false,
      })

      newSegments.push({
        id: "seg-dof",
        text: cameraAttributes.aperture <= 2.8 ? "shallow depth of field" : "deep focus",
        category: "technical",
        alternatives: [
          "extremely shallow depth of field with creamy bokeh",
          "shallow depth of field",
          "moderate depth of field",
          "deep focus throughout",
        ],
        isEditing: false,
        isHighlighted: false,
      })
    }

    setSegments(newSegments)
  }, [open, sceneAnalysis, cameraAttributes])

  // Initialize portions (existing logic)
  useEffect(() => {
    if (!open) return

    const newPortions: PromptPortion[] = []

    if (sceneAnalysis) {
      if (sceneAnalysis.spatialFeatures && sceneAnalysis.spatialFeatures.length > 0) {
        const subjects = sceneAnalysis.spatialFeatures
          .filter((f) => f.confidence > 0.5)
          .map((f) => f.label)
          .slice(0, 3)
          .join(", ")
        if (subjects) {
          newPortions.push({
            id: "subject-1",
            category: "what",
            type: "subject",
            label: "Subject",
            value: subjects,
            enabled: true,
            locked: lockContent,
          })
        }
      }

      if (sceneAnalysis.cinematography) {
        newPortions.push({
          id: "setting-1",
          category: "what",
          type: "setting",
          label: "Setting",
          value: sceneAnalysis.cinematography,
          enabled: true,
          locked: lockContent,
        })
      }

      if (sceneAnalysis.lighting) {
        newPortions.push({
          id: "mood-1",
          category: "what",
          type: "mood",
          label: "Mood",
          value: sceneAnalysis.lighting,
          enabled: true,
          locked: lockContent,
        })
      }

      if (sceneAnalysis.cameraAngle) {
        newPortions.push({
          id: "angle-1",
          category: "how",
          type: "angle",
          label: "Angle",
          value: sceneAnalysis.cameraAngle,
          enabled: true,
        })
      }

      if (sceneAnalysis.perspective) {
        newPortions.push({
          id: "shot-type-1",
          category: "how",
          type: "shot-type",
          label: "Shot Type",
          value: sceneAnalysis.perspective,
          enabled: true,
        })
      }
    }

    if (cameraAttributes) {
      let focalDesc = `${cameraAttributes.focalLength}mm`
      if (cameraAttributes.focalLength <= 24) focalDesc += " ultra-wide angle"
      else if (cameraAttributes.focalLength <= 35) focalDesc += " wide angle"
      else if (cameraAttributes.focalLength <= 60) focalDesc += " standard"
      else if (cameraAttributes.focalLength <= 100) focalDesc += " portrait telephoto"
      else focalDesc += " long telephoto"

      newPortions.push({
        id: "focal-1",
        category: "how",
        type: "focal-length",
        label: "Lens",
        value: focalDesc,
        enabled: true,
      })

      let dofDesc = `f/${cameraAttributes.aperture}`
      if (cameraAttributes.aperture <= 2) dofDesc += ", extremely shallow depth of field with creamy bokeh"
      else if (cameraAttributes.aperture <= 4) dofDesc += ", shallow depth of field"
      else if (cameraAttributes.aperture <= 8) dofDesc += ", moderate depth of field"
      else dofDesc += ", deep focus throughout"

      newPortions.push({
        id: "aperture-1",
        category: "how",
        type: "aperture",
        label: "DOF",
        value: dofDesc,
        enabled: true,
      })

      if (sceneAnalysis?.lighting) {
        newPortions.push({
          id: "lighting-1",
          category: "how",
          type: "lighting",
          label: "Lighting",
          value: sceneAnalysis.lighting,
          enabled: true,
        })
      }
    }

    if (newPortions.filter((p) => p.category === "what").length === 0) {
      newPortions.push({
        id: "subject-default",
        category: "what",
        type: "subject",
        label: "Subject",
        value: "",
        enabled: true,
        locked: lockContent,
      })
    }

    if (newPortions.filter((p) => p.category === "how").length === 0) {
      newPortions.push({
        id: "shot-default",
        category: "how",
        type: "shot-type",
        label: "Shot Type",
        value: "",
        enabled: true,
      })
    }

    setPortions(newPortions)
  }, [open, sceneAnalysis, cameraAttributes, lockContent])

  const whatPortions = useMemo(() => portions.filter((p) => p.category === "what"), [portions])
  const howPortions = useMemo(() => portions.filter((p) => p.category === "how"), [portions])

  const composedPrompt = useMemo(() => {
    const preset = PLATFORM_PRESETS[platform]
    const enabledWhat = whatPortions.filter((p) => p.enabled && p.value.trim())
    const enabledHow = howPortions.filter((p) => p.enabled && p.value.trim())

    const whatPrompt = enabledWhat.map((p) => p.value).join(preset.separator)
    const howPrompt = enabledHow.map((p) => p.value).join(preset.separator)

    let fullPrompt = ""
    if (whatPrompt && howPrompt) {
      fullPrompt = `${whatPrompt}${preset.separator}${howPrompt}`
    } else {
      fullPrompt = whatPrompt || howPrompt
    }

    if (showDifferential && differentialText) {
      fullPrompt += `${preset.separator}[camera adjusted: ${differentialText}]`
    }

    // Add differential matrix variations
    const enabledVariations = differentialMatrix.filter((e) => e.enabled)
    if (enabledVariations.length > 0 && !useGroundTruth) {
      const variationTexts = enabledVariations.map((v) => {
        const parts: string[] = []
        if (v.focalLengthDelta !== 0) parts.push(`focal ${v.focalLengthDelta > 0 ? "+" : ""}${v.focalLengthDelta}mm`)
        if (v.rotationDelta.pan !== 0) parts.push(`pan ${v.rotationDelta.pan}°`)
        if (v.rotationDelta.tilt !== 0) parts.push(`tilt ${v.rotationDelta.tilt}°`)
        if (v.positionDelta.z !== 0)
          parts.push(`${v.positionDelta.z > 0 ? "pull back" : "push in"} ${Math.abs(v.positionDelta.z)}m`)
        return `[${v.label}: ${parts.join(", ")}]`
      })
      fullPrompt += `${preset.separator}${variationTexts.join(preset.separator)}`
    }

    if (preset.prefix) fullPrompt = `${preset.prefix} ${fullPrompt}`
    if (preset.suffix) fullPrompt = `${fullPrompt} ${preset.suffix}`

    return {
      portions,
      whatPrompt,
      howPrompt,
      fullPrompt,
      platform,
      timestamp: Date.now(),
    } as ComposedPrompt
  }, [
    portions,
    whatPortions,
    howPortions,
    platform,
    showDifferential,
    differentialText,
    differentialMatrix,
    useGroundTruth,
  ])

  const segmentedPromptText = useMemo(() => {
    return segments.map((s) => s.text).join(", ")
  }, [segments])

  const updatePortion = (id: string, value: string) => {
    setPortions((prev) => prev.map((p) => (p.id === id ? { ...p, value } : p)))
  }

  const togglePortion = (id: string) => {
    setPortions((prev) => prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)))
  }

  const toggleLock = (id: string) => {
    setPortions((prev) => prev.map((p) => (p.id === id ? { ...p, locked: !p.locked } : p)))
  }

  const removePortion = (id: string) => {
    setPortions((prev) => prev.filter((p) => p.id !== id))
  }

  const addPortion = (category: "what" | "how", type: PromptPortionType, label: string) => {
    const newPortion: PromptPortion = {
      id: `${type}-${Date.now()}`,
      category,
      type,
      label,
      value: "",
      enabled: true,
      locked: category === "what" ? lockContent : undefined,
    }
    setPortions((prev) => [...prev, newPortion])
    setEditingId(newPortion.id)
  }

  const handleSegmentClick = (id: string) => {
    setSegments((prev) =>
      prev.map((s) => ({
        ...s,
        isHighlighted: s.id === id,
      })),
    )
  }

  const handleSegmentUpdate = (id: string, newText: string) => {
    setSegments((prev) => prev.map((s) => (s.id === id ? { ...s, text: newText } : s)))
  }

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(composedPrompt.fullPrompt)
    setCopied(true)
    toast.success("Prompt copied to clipboard")
    setTimeout(() => setCopied(false), 2000)
  }

  const handleGenerate = () => {
    onPromptGenerated?.(composedPrompt)
    toast.success("Prompt generated!")
    onOpenChange(false)
  }

  const handleExport = (format: ExportFormat, angles: ViewAngle[]) => {
    onExportRequest?.(format, angles)
    toast.success(`Export requested: ${format.toUpperCase()} (${angles.join(", ")})`)
  }

  const toggleLockAll = () => {
    setLockContent(!lockContent)
    setPortions((prev) => prev.map((p) => (p.category === "what" ? { ...p, locked: !lockContent } : p)))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-primary" />
            Prompt Composer
          </DialogTitle>
          <DialogDescription>
            Compose, segment, and export prompts with camera parameters and creative variations.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
          <TabsList className="grid grid-cols-4 w-full">
            <TabsTrigger value="compose" className="text-xs">
              <Wand2 className="h-3 w-3 mr-1" />
              Compose
            </TabsTrigger>
            <TabsTrigger value="segment" className="text-xs">
              <FileType className="h-3 w-3 mr-1" />
              Segment
            </TabsTrigger>
            <TabsTrigger value="parameters" className="text-xs">
              <Camera className="h-3 w-3 mr-1" />
              Parameters
            </TabsTrigger>
            <TabsTrigger value="export" className="text-xs">
              <Download className="h-3 w-3 mr-1" />
              Export
            </TabsTrigger>
          </TabsList>

          {/* Compose Tab - Original WHAT/HOW editor */}
          <TabsContent value="compose" className="flex-1 overflow-hidden flex flex-col gap-4 mt-4">
            {/* Platform and controls */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Label className="text-sm">Platform:</Label>
                  <Select value={platform} onValueChange={(v) => setPlatform(v as any)}>
                    <SelectTrigger className="w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="midjourney">Midjourney</SelectItem>
                      <SelectItem value="sora">Sora</SelectItem>
                      <SelectItem value="dalle">DALL-E</SelectItem>
                      <SelectItem value="stable-diffusion">Stable Diffusion</SelectItem>
                      <SelectItem value="runway">Runway</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {differential && (
                  <div className="flex items-center gap-2">
                    <Switch id="show-diff" checked={showDifferential} onCheckedChange={setShowDifferential} />
                    <Label htmlFor="show-diff" className="text-sm cursor-pointer flex items-center gap-1">
                      <GitCompare className="h-3 w-3" />
                      Changes
                    </Label>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Switch id="lock-content" checked={lockContent} onCheckedChange={toggleLockAll} />
                  <Label htmlFor="lock-content" className="text-sm cursor-pointer flex items-center gap-1">
                    {lockContent ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    Lock
                  </Label>
                </div>
              </div>
            </div>

            {/* Two-column WHAT/HOW layout */}
            <div className="flex-1 grid grid-cols-2 gap-4 overflow-hidden">
              {/* WHAT Column */}
              <div className="flex flex-col overflow-hidden">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="bg-blue-500/10 text-blue-500 border-blue-500/20">
                      WHAT
                    </Badge>
                    <span className="text-xs text-muted-foreground">Content</span>
                  </div>
                  <Select
                    onValueChange={(v) => {
                      const config = WHAT_PORTION_TYPES.find((t) => t.type === v)
                      if (config) addPortion("what", config.type, config.label)
                    }}
                  >
                    <SelectTrigger className="w-[100px] h-7">
                      <Plus className="h-3 w-3 mr-1" />
                      <span className="text-xs">Add</span>
                    </SelectTrigger>
                    <SelectContent>
                      {WHAT_PORTION_TYPES.map((type) => (
                        <SelectItem key={type.type} value={type.type}>
                          <div className="flex items-center gap-2">
                            <type.icon className="h-3 w-3" />
                            {type.label}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <ScrollArea className="flex-1">
                  <div className="space-y-2 pr-2">
                    {whatPortions.map((portion) => (
                      <PortionChip
                        key={portion.id}
                        portion={portion}
                        onUpdate={(value) => updatePortion(portion.id, value)}
                        onRemove={() => removePortion(portion.id)}
                        onToggle={() => togglePortion(portion.id)}
                        onLockToggle={() => toggleLock(portion.id)}
                        isEditing={editingId === portion.id}
                        onEditStart={() => setEditingId(portion.id)}
                        onEditEnd={() => setEditingId(null)}
                      />
                    ))}
                  </div>
                </ScrollArea>
              </div>

              {/* HOW Column */}
              <div className="flex flex-col overflow-hidden">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="bg-amber-500/10 text-amber-500 border-amber-500/20">
                      HOW
                    </Badge>
                    <span className="text-xs text-muted-foreground">Camera</span>
                  </div>
                  <Select
                    onValueChange={(v) => {
                      const config = HOW_PORTION_TYPES.find((t) => t.type === v)
                      if (config) addPortion("how", config.type, config.label)
                    }}
                  >
                    <SelectTrigger className="w-[100px] h-7">
                      <Plus className="h-3 w-3 mr-1" />
                      <span className="text-xs">Add</span>
                    </SelectTrigger>
                    <SelectContent>
                      {HOW_PORTION_TYPES.map((type) => (
                        <SelectItem key={type.type} value={type.type}>
                          <div className="flex items-center gap-2">
                            <type.icon className="h-3 w-3" />
                            {type.label}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <ScrollArea className="flex-1">
                  <div className="space-y-2 pr-2">
                    {howPortions.map((portion) => (
                      <PortionChip
                        key={portion.id}
                        portion={portion}
                        onUpdate={(value) => updatePortion(portion.id, value)}
                        onRemove={() => removePortion(portion.id)}
                        onToggle={() => togglePortion(portion.id)}
                        isEditing={editingId === portion.id}
                        onEditStart={() => setEditingId(portion.id)}
                        onEditEnd={() => setEditingId(null)}
                      />
                    ))}
                  </div>
                </ScrollArea>
              </div>
            </div>

            {/* Prompt preview */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Generated Prompt</Label>
                <Button variant="ghost" size="sm" onClick={copyToClipboard}>
                  {copied ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
                  {copied ? "Copied!" : "Copy"}
                </Button>
              </div>
              <Textarea
                value={composedPrompt.fullPrompt}
                readOnly
                className="min-h-[60px] font-mono text-xs bg-muted/30"
              />
            </div>
          </TabsContent>

          {/* Segment Tab - Midjourney-style clickable segments */}
          <TabsContent value="segment" className="flex-1 overflow-hidden flex flex-col gap-4 mt-4">
            <div className="text-sm text-muted-foreground">
              Click on any segment to edit or choose alternatives. Orange highlighted segments are being edited.
            </div>

            <SegmentedPromptText
              segments={segments}
              onSegmentClick={handleSegmentClick}
              onSegmentUpdate={handleSegmentUpdate}
            />

            <Separator />

            {/* Ground Truth vs Creative toggle */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <Switch id="use-ground-truth" checked={useGroundTruth} onCheckedChange={setUseGroundTruth} />
                  <Label htmlFor="use-ground-truth" className="cursor-pointer">
                    {useGroundTruth ? (
                      <span className="flex items-center gap-1 text-sm">
                        <Target className="h-4 w-4 text-green-500" />
                        Ground Truth Mode
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-sm">
                        <Zap className="h-4 w-4 text-amber-500" />
                        Creative Perspective Mode
                      </span>
                    )}
                  </Label>
                </div>
              </div>
              <span className="text-xs text-muted-foreground">
                {useGroundTruth ? "Using inferred camera parameters" : "Using differential matrix for variations"}
              </span>
            </div>

            {/* Differential Matrix */}
            {!useGroundTruth && (
              <DifferentialMatrixPanel
                entries={differentialMatrix}
                onEntriesChange={setDifferentialMatrix}
                cameraAttributes={cameraAttributes}
              />
            )}

            {/* Segmented prompt output */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Segmented Prompt</Label>
              <Textarea value={segmentedPromptText} readOnly className="min-h-[60px] font-mono text-xs bg-muted/30" />
            </div>
          </TabsContent>

          {/* Parameters Tab - Camera details */}
          <TabsContent value="parameters" className="flex-1 overflow-auto mt-4">
            <CameraParametersPanel cameraAttributes={cameraAttributes} annotations={annotations} />
          </TabsContent>

          {/* Export Tab */}
          <TabsContent value="export" className="flex-1 overflow-auto mt-4">
            <ExportPanel onExport={handleExport} frameImageUrl={frameImageUrl} />
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex-shrink-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleGenerate}>
            <Wand2 className="h-4 w-4 mr-2" />
            Use Prompt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
