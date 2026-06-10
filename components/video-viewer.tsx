"use client"

import { useState, useRef, useCallback, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Upload, MessageSquare, Layers, Film, Save, FolderOpen, Eye, Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"
import { FrameTimeline } from "./frame-timeline"
import { AnnotationCanvas } from "./annotation-canvas"
import { ThreeDViewer } from "./three-d-viewer"
import { SceneAnalysisPanel } from "./scene-analysis-panel"
import { SceneDescriptionPanel } from "./scene-description-panel"
import { FrameAnalysisPanel } from "./frame-analysis-panel"
import { PromptComposerModal } from "./prompt-composer-modal"
import { ThreeDControlsPanel } from "./three-d-controls-panel"
import { toast } from "sonner"
import type {
  VideoFrame,
  Annotation,
  ViewMode,
  CutPoint,
  Shot,
  SceneAnalysis,
  CameraAttributes,
  ComposedPrompt,
} from "@/lib/types"
import type { Project } from "@/lib/project-storage"
import type { Scene3D } from "@/app/actions/lift-2d-to-3d"

interface VideoViewerProps {
  frames: VideoFrame[]
  annotations: Annotation[]
  onAnnotationsChange: (annotations: Annotation[]) => void
  cutPoints?: CutPoint[]
  shots?: Shot[]
  onNewVideo: () => void
  currentProject?: Project | null
  onFrameAnalysisComplete?: (frameId: string, analysis: SceneAnalysis) => void
  isReadOnly?: boolean
  initialFrameAnalyses?: Record<string, SceneAnalysis>
}

export function VideoViewer({
  frames,
  annotations,
  onAnnotationsChange,
  cutPoints = [],
  shots = [],
  onNewVideo,
  currentProject,
  onFrameAnalysisComplete,
  isReadOnly = false,
  initialFrameAnalyses = {},
}: VideoViewerProps) {
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0)
  const [viewMode, setViewMode] = useState<ViewMode>("2d")
  const [showAnalysisPanel, setShowAnalysisPanel] = useState(false)
  const [showSceneDescriptionPanel, setShowSceneDescriptionPanel] = useState(false)
  const [showFrameAnalysisPanel, setShowFrameAnalysisPanel] = useState(false)
  const [generatedPrompt, setGeneratedPrompt] = useState<string>("")
  const [frameAnalyses, setFrameAnalyses] = useState<Record<string, SceneAnalysis>>(initialFrameAnalyses)
  const [analysisProvider, setAnalysisProvider] = useState<string>("v0-mock-testing")
  const [currentFrameAnalysis, setCurrentFrameAnalysis] = useState<SceneAnalysis | null>(null)
  const [showPromptComposer, setShowPromptComposer] = useState(false)
  const [cameraAttributes, setCameraAttributes] = useState<CameraAttributes | undefined>(undefined)
  const [originalCameraAttributes, setOriginalCameraAttributes] = useState<CameraAttributes | undefined>(undefined)
  const [composedPrompts, setComposedPrompts] = useState<ComposedPrompt[]>([])

  const [threeDVisibility, setThreeDVisibility] = useState({
    filmOverlay: true,
    voxelGrid: true,
    shotCamera: true,
    focalDofPlanes: true,
    userAnnotations: true,
    aiSpatialBoxes: true,
    groundTruthFrame: true,
  })
  const [filmOverlayOpacity, setFilmOverlayOpacity] = useState(0.95)

  const threeDViewerRef = useRef<any>(null)
  const cameraInitializedRef = useRef<string | null>(null)

  const [scene3DData, setScene3DData] = useState<Scene3D | null>(null)

  const currentFrame = frames[currentFrameIndex]
  const frameAnnotations = annotations.filter((a) => a.frameId === currentFrame?.id)
  const currentAnalysis = currentFrame ? frameAnalyses[currentFrame.id] : null

  const defaultCameraAttributes = useMemo<CameraAttributes>(
    () => ({
      focalLength: 35,
      aperture: 2.8,
      focusDistance: 5,
      sensorSize: "full-frame",
      position: { x: 0, y: 0, z: 5 },
      rotation: { pan: 0, tilt: 0, roll: 0 },
      groundTruthFrame: {
        heightFromGround: 1.2,
        verticalOffset: 0,
        tilt: 0,
        inferredWidth: 1,
        inferredHeight: 0.5625,
        frameHorizonPercent: 50,
        vanishingPointPercent: 50,
      },
      opticalFeatures: {
        chromaticAberration: 0,
        vignetting: 0,
        distortion: 0,
        bloomIntensity: 0,
        flareIntensity: 0,
      },
    }),
    [],
  )

  const effectiveCameraAttributes: CameraAttributes = cameraAttributes ?? defaultCameraAttributes

  useEffect(() => {
    if (Object.keys(initialFrameAnalyses).length > 0) {
      setFrameAnalyses(initialFrameAnalyses)
    }
  }, [initialFrameAnalyses])

  useEffect(() => {
    if (currentFrame && frameAnalyses[currentFrame.id]?.cameraAttributes) {
      if (cameraInitializedRef.current === currentFrame.id) {
        return
      }
      cameraInitializedRef.current = currentFrame.id

      const analysis = frameAnalyses[currentFrame.id]
      setCameraAttributes(analysis.cameraAttributes)
      if (!originalCameraAttributes) {
        setOriginalCameraAttributes(analysis.cameraAttributes)
      }
      setCurrentFrameAnalysis(analysis)
      console.log("[v0] Loaded camera attributes for frame:", currentFrame.id)
    }
  }, [currentFrame, frameAnalyses])

  const handleAddAnnotation = (annotation: Omit<Annotation, "id">) => {
    if (isReadOnly) return
    const newAnnotation: Annotation = {
      ...annotation,
      id: `ann-${Date.now()}`,
    }
    onAnnotationsChange([...annotations, newAnnotation])
  }

  const handleAddAnnotations = (newAnnotations: Omit<Annotation, "id">[]) => {
    if (isReadOnly) return
    const annotationsWithIds = newAnnotations.map((ann, idx) => ({
      ...ann,
      id: `ann-${Date.now()}-${idx}`,
    }))
    onAnnotationsChange([...annotations, ...annotationsWithIds])
  }

  const handleUpdateAnnotation = (id: string, updates: Partial<Annotation>) => {
    if (isReadOnly) return
    onAnnotationsChange(annotations.map((ann) => (ann.id === id ? { ...ann, ...updates } : ann)))
  }

  const handleDeleteAnnotation = (id: string) => {
    if (isReadOnly) return
    onAnnotationsChange(annotations.filter((ann) => ann.id !== id))
  }

  const handleAnalysisComplete = (analysis: SceneAnalysis) => {
    if (isReadOnly) return
    if (currentFrame) {
      setFrameAnalyses((prev) => ({
        ...prev,
        [currentFrame.id]: analysis,
      }))
      if (analysis.cameraAttributes) {
        setCameraAttributes(analysis.cameraAttributes)
        if (!originalCameraAttributes) {
          setOriginalCameraAttributes(analysis.cameraAttributes)
        }
      }
      onFrameAnalysisComplete?.(currentFrame.id, analysis)
      console.log(
        "[v0] Scene analysis complete for frame:",
        currentFrame.id,
        "Features:",
        analysis.spatialFeatures?.length,
      )
    }
  }

  const handleFrameAnalysisComplete = (analysis: SceneAnalysis) => {
    if (isReadOnly) return
    setCurrentFrameAnalysis(analysis)
    if (analysis.cameraAttributes) {
      setCameraAttributes(analysis.cameraAttributes)
      if (!originalCameraAttributes) {
        setOriginalCameraAttributes(analysis.cameraAttributes)
      }
    }
    if (currentFrame) {
      setFrameAnalyses((prev) => ({
        ...prev,
        [currentFrame.id]: analysis,
      }))
      onFrameAnalysisComplete?.(currentFrame.id, analysis)
    }
    console.log("[v0] Frame analysis received from annotation canvas:", {
      features: analysis.spatialFeatures?.length || 0,
    })
  }

  const handleOpenFrameAnalysisPanel = () => {
    if (isReadOnly) return
    setShowFrameAnalysisPanel(true)
  }

  const handlePromptGenerated = (prompt: string) => {
    setGeneratedPrompt(prompt)
  }

  const handleCameraAttributesChange = (attrs: CameraAttributes) => {
    setCameraAttributes(attrs)
  }

  const handlePromptComposed = (prompt: ComposedPrompt) => {
    setComposedPrompts((prev) => [...prev, prompt])
    console.log("[v0] Prompt composed:", prompt.platform, prompt.fullPrompt.slice(0, 100) + "...")
  }

  const handleExportRequest = useCallback(
    async (format: ExportFormat, viewAngles?: ViewAngle[]) => {
      console.log("[v0] Export requested:", format, viewAngles)

      if (["png", "svg", "jpg"].includes(format)) {
        const is3DMode = viewMode === "3d"

        if (is3DMode) {
          const canvas = document.querySelector("canvas")
          if (canvas) {
            try {
              const dataUrl = canvas.toDataURL(`image/${format === "jpg" ? "jpeg" : format}`, 0.95)
              const link = document.createElement("a")
              link.download = `scene-export-${Date.now()}.${format}`
              link.href = dataUrl
              link.click()
              toast.success(`Exported ${format.toUpperCase()} successfully`)
            } catch (err) {
              console.error("[v0] Export error:", err)
              toast.error("Failed to export image")
            }
          }
        } else {
          if (currentFrame?.imageUrl) {
            const link = document.createElement("a")
            link.download = `frame-${currentFrameIndex + 1}.${format}`
            link.href = currentFrame.imageUrl
            link.click()
            toast.success(`Exported ${format.toUpperCase()} successfully`)
          }
        }
        return
      }

      if (["obj", "stl", "gltf", "usdz", "fbx", "dae", "dwg", "dxf"].includes(format)) {
        toast.info(
          `3D export to ${format.toUpperCase()} - Feature coming soon! This would export the current 3D scene with camera, frustum, and annotations.`,
        )

        if (format === "gltf" && viewMode === "3d") {
          toast.info("GLTF export would include: Scene geometry, Camera frustum, Annotations, Ground Truth Frame")
        }
      }
    },
    [viewMode, currentFrame, currentFrameIndex],
  )

  const handleHorizonLineChange = useCallback(
    (percent: number) => {
      const updatedAttrs: CameraAttributes = {
        ...effectiveCameraAttributes,
        groundTruthFrame: {
          ...effectiveCameraAttributes.groundTruthFrame,
          frameHorizonPercent: percent,
        },
      }
      setCameraAttributes(updatedAttrs)

      if (currentFrame) {
        setFrameAnalyses((prev) => ({
          ...prev,
          [currentFrame.id]: {
            ...prev[currentFrame.id],
            cameraAttributes: updatedAttrs,
          },
        }))
      }
    },
    [effectiveCameraAttributes, currentFrame],
  )

  const handleVanishingPointChange = useCallback(
    (percent: number) => {
      const hFov = effectiveCameraAttributes.calculatedHFov || 60
      const offsetFromCenter = (percent - 50) / 50
      const panAngle = offsetFromCenter * (hFov / 2)

      const updatedAttrs: CameraAttributes = {
        ...effectiveCameraAttributes,
        groundTruthFrame: {
          ...effectiveCameraAttributes.groundTruthFrame,
          vanishingPointPercent: percent,
        },
        rotation: {
          ...effectiveCameraAttributes.rotation,
          pan: panAngle,
        },
      }
      setCameraAttributes(updatedAttrs)

      if (currentFrame) {
        setFrameAnalyses((prev) => ({
          ...prev,
          [currentFrame.id]: {
            ...prev[currentFrame.id],
            cameraAttributes: updatedAttrs,
          },
        }))
      }
    },
    [effectiveCameraAttributes, currentFrame],
  )

  const handleThreeDVisibilityChange = useCallback((key: keyof typeof threeDVisibility, value: boolean) => {
    setThreeDVisibility((prev) => ({ ...prev, [key]: value }))
  }, [])

  const handleLiftTo3DComplete = useCallback((scene3D: Scene3D) => {
    console.log("[v0] 3D scene data received in VideoViewer:", scene3D)
    setScene3DData(scene3D)
    // Auto-switch to 3D view to show results
    setViewMode("3d")
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0e1a]">
      <header className="flex items-center justify-between border-b border-border/50 bg-[#0f1419] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-primary-foreground">
              <path d="M8 5L16 12L8 19V5Z" fill="currentColor" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground">Movie Annotator</h1>
            {currentProject ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <FolderOpen className="h-3 w-3" />
                <span className="font-medium text-primary">{currentProject.name}</span>
                <span className="text-muted-foreground/50">|</span>
                {isReadOnly ? (
                  <>
                    <Eye className="h-3 w-3 text-amber-500" />
                    <span className="text-amber-500">Read-only preview</span>
                  </>
                ) : (
                  <>
                    <span>Auto-saving</span>
                    <Save className="h-3 w-3 text-green-500" />
                  </>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Extract key frames and add annotations</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSceneDescriptionPanel(!showSceneDescriptionPanel)}
            className={cn("gap-2", showSceneDescriptionPanel && "bg-accent")}
          >
            <Layers className="h-4 w-4" />
            Scene Description
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFrameAnalysisPanel(!showFrameAnalysisPanel)}
            className={cn("gap-2", showFrameAnalysisPanel && "bg-accent")}
          >
            <Film className="h-4 w-4" />
            Frame Analysis
            {currentAnalysis && <span className="ml-1 flex h-2 w-2 rounded-full bg-green-500" />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAnalysisPanel(!showAnalysisPanel)}
            className={cn("gap-2", showAnalysisPanel && "bg-accent")}
          >
            <MessageSquare className="h-4 w-4" />
            AI Analysis
            {currentAnalysis && <span className="ml-1 flex h-2 w-2 rounded-full bg-green-500" />}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowPromptComposer(true)} className="gap-2">
            <Sparkles className="h-4 w-4" />
            Prompt Composer
          </Button>

          <div className="flex rounded-md border border-border/50">
            <Button
              variant={viewMode === "2d" ? "default" : "ghost"}
              size="sm"
              onClick={() => setViewMode("2d")}
              className="rounded-r-none"
            >
              2D
            </Button>
            <Button
              variant={viewMode === "3d" ? "default" : "ghost"}
              size="sm"
              onClick={() => setViewMode("3d")}
              className="rounded-l-none"
            >
              3D
            </Button>
          </div>

          <Button variant="destructive" size="sm" onClick={onNewVideo}>
            <Upload className="mr-2 h-4 w-4" />
            New Video
          </Button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {showSceneDescriptionPanel && (
          <div className="w-[400px] border-r border-border/50 bg-[#0f1419]">
            <SceneDescriptionPanel frame={currentFrame} onPromptGenerated={handlePromptGenerated} />
          </div>
        )}

        {viewMode === "3d" && (
          <div className="w-[320px] border-r border-border/50 bg-[#0a0e1a] overflow-hidden">
            <ThreeDControlsPanel
              cameraAttributes={effectiveCameraAttributes}
              onCameraAttributesChange={handleCameraAttributesChange}
              visibilitySettings={threeDVisibility}
              onVisibilityChange={handleThreeDVisibilityChange}
              filmOverlayOpacity={filmOverlayOpacity}
              onFilmOverlayOpacityChange={setFilmOverlayOpacity}
              annotationCounts={{
                user: frameAnnotations.length,
                ai: currentAnalysis?.detectedObjects?.length ?? 0,
              }}
            />
          </div>
        )}

        <div className="flex flex-1 flex-col relative">
          <div className="flex-1 p-6">
            <div className="mx-auto h-full max-w-7xl">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-medium text-foreground">
                    Frame {currentFrameIndex + 1} of {frames.length}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {currentFrame?.timestamp.toFixed(2)}s •{" "}
                    {viewMode === "3d" ? "3D Space Inferred" : "2D View Selected"}
                    {shots.length > 0 &&
                      ` • Shot ${shots.findIndex((s) => currentFrameIndex >= s.startFrame && currentFrameIndex <= s.endFrame) + 1} of ${shots.length}`}
                  </p>
                </div>
                <div className="text-sm text-muted-foreground">
                  {frameAnnotations.length} annotation{frameAnnotations.length !== 1 ? "s" : ""}
                  {cutPoints.length > 0 && ` • ${cutPoints.length} cuts detected`}
                  {currentAnalysis?.spatialFeatures && ` • ${currentAnalysis.spatialFeatures.length} AI features`}
                </div>
              </div>

              <div className={viewMode === "2d" ? "block w-full h-full" : "hidden"}>
                <AnnotationCanvas
                  frame={currentFrame}
                  annotations={frameAnnotations}
                  onAddAnnotation={handleAddAnnotation}
                  onUpdateAnnotation={handleUpdateAnnotation}
                  onDeleteAnnotation={handleDeleteAnnotation}
                  onAnalysisComplete={handleFrameAnalysisComplete}
                  onOpenFrameAnalysisPanel={() => setShowFrameAnalysisPanel(true)}
                  onFrameAnalysisComplete={handleFrameAnalysisComplete}
                  isReadOnly={isReadOnly}
                  horizonLinePercent={effectiveCameraAttributes.groundTruthFrame?.frameHorizonPercent ?? 50}
                  onHorizonLineChange={(percent) => {
                    setCameraAttributes({
                      ...effectiveCameraAttributes,
                      groundTruthFrame: {
                        ...effectiveCameraAttributes.groundTruthFrame!,
                        frameHorizonPercent: percent,
                      },
                    })
                  }}
                  vanishingPointPercent={effectiveCameraAttributes.groundTruthFrame?.vanishingPointPercent ?? 50}
                  onVanishingPointChange={(percent) => {
                    setCameraAttributes({
                      ...effectiveCameraAttributes,
                      groundTruthFrame: {
                        ...effectiveCameraAttributes.groundTruthFrame!,
                        vanishingPointPercent: percent,
                      },
                    })
                  }}
                  hFov={effectiveCameraAttributes.calculatedHFov ?? 60}
                  onLiftTo3DComplete={handleLiftTo3DComplete}
                  cameraAttributes={effectiveCameraAttributes}
                />
              </div>
              <div className={viewMode === "3d" ? "absolute inset-6 top-16" : "hidden"}>
                <ThreeDViewer
                  ref={threeDViewerRef}
                  frame={currentFrame}
                  annotations={frameAnnotations}
                  sceneAnalysis={currentAnalysis}
                  cameraAttributes={effectiveCameraAttributes}
                  onCameraAttributesChange={handleCameraAttributesChange}
                  visibilitySettings={threeDVisibility}
                  filmOverlayOpacity={filmOverlayOpacity}
                  isVisible={viewMode === "3d"}
                  scene3D={scene3DData}
                />
              </div>
            </div>
          </div>

          <FrameTimeline
            frames={frames}
            currentIndex={currentFrameIndex}
            onFrameSelect={setCurrentFrameIndex}
            annotations={annotations}
            cutPoints={cutPoints}
            shots={shots}
            isReadOnly={isReadOnly}
          />
        </div>

        {showFrameAnalysisPanel && (
          <div className="w-[380px] border-l border-border/50 bg-[#0f1419]">
            <FrameAnalysisPanel
              frame={currentFrame}
              analysisProvider={analysisProvider}
              onAddAnnotations={handleAddAnnotations}
              externalAnalysis={currentFrameAnalysis}
              userAnnotations={frameAnnotations}
              onSelectAnnotation={(annotation) => {
                console.log("[v0] Selected annotation:", annotation.id)
              }}
              isReadOnly={isReadOnly}
            />
          </div>
        )}

        {showAnalysisPanel && (
          <SceneAnalysisPanel
            frame={currentFrame}
            onClose={() => setShowAnalysisPanel(false)}
            onAnalysisComplete={handleAnalysisComplete}
            isReadOnly={isReadOnly}
          />
        )}
      </div>

      <PromptComposerModal
        open={showPromptComposer}
        onOpenChange={setShowPromptComposer}
        frameImageUrl={currentFrame?.imageUrl}
        sceneAnalysis={currentAnalysis || currentFrameAnalysis}
        cameraAttributes={cameraAttributes}
        originalCameraAttributes={originalCameraAttributes}
        annotations={frameAnnotations}
        onPromptGenerated={handlePromptComposed}
        onExportRequest={handleExportRequest}
      />
    </div>
  )
}

type ExportFormat = "png" | "svg" | "jpg" | "obj" | "stl" | "dae" | "fbx" | "dwg" | "dxf" | "usdz" | "gltf"

type ViewAngle = "front" | "back" | "left" | "right" | "top" | "perspective"
