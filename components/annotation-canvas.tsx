"use client"

import type React from "react"
import { useEffect, useRef, useState, useCallback } from "react"
import {
  MessageCircle,
  Move,
  X,
  Sparkles,
  Loader2,
  Check,
  Key,
  Trash2,
  History,
  Minus,
  Target,
  Box,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { VideoFrame, Annotation, SceneAnalysis, CameraAttributes, Scene3D } from "@/lib/types"
import { analyzeWithProvider } from "@/app/actions/analyze-with-provider"
import { lift2DFrameTo3D } from "@/app/actions/lift-2d-to-3d"
import { toast } from "sonner"
import { getCacheStats, clearAnalysisCache, getAllCachedAnalyses } from "@/lib/analysis-cache"
import { checkConfiguredApiKeys } from "@/app/actions/check-env-vars"

interface AnnotationCanvasProps {
  frame: VideoFrame | null
  annotations: Annotation[]
  onAddAnnotation: (annotation: Omit<Annotation, "id">) => void
  onUpdateAnnotation: (id: string, updates: Partial<Annotation>) => void
  onDeleteAnnotation: (id: string) => void
  onAnalysisComplete?: (analysis: SceneAnalysis) => void
  onOpenFrameAnalysisPanel?: () => void
  onFrameAnalysisComplete?: (analysis: SceneAnalysis) => void
  isReadOnly?: boolean
  horizonLinePercent?: number
  onHorizonLineChange?: (percent: number) => void
  showHorizonLine?: boolean
  vanishingPointPercent?: number
  onVanishingPointChange?: (percent: number) => void
  hFov?: number // Horizontal field of view for angle calculation
  onLiftTo3DComplete?: (scene3D: Scene3D) => void
  cameraAttributes?: CameraAttributes
}

const ANALYSIS_PROVIDERS = [
  { id: "v0-mock-testing", name: "v0 MakeBelieve Testing", apiKeyType: null, isFree: true },
  {
    id: "gemini-spatial",
    name: "Gemini Spatial 3D",
    apiKeyType: "GOOGLE_GEMINI_API_KEY",
    isFree: true,
    helpUrl: "https://aistudio.google.com",
  },
  {
    id: "google-video-intelligence",
    name: "Google Video Intelligence",
    apiKeyType: "GOOGLE_CLOUD_API_KEY",
    isFree: false,
  },
  { id: "google-vision", name: "Google Vision", apiKeyType: "GOOGLE_CLOUD_API_KEY", isFree: false },
  { id: "gpt4o-vision", name: "GPT-4o Vision", apiKeyType: "OPENAI_API_KEY", isFree: false },
  { id: "fal-depth", name: "Fal AI Depth Estimation", apiKeyType: "FAL_KEY", isFree: false },
  { id: "huggingface-dpt", name: "HuggingFace DPT", apiKeyType: "HUGGINGFACE_API_KEY", isFree: true },
  { id: "huggingface-midas", name: "HuggingFace MiDaS", apiKeyType: "HUGGINGFACE_API_KEY", isFree: true },
  { id: "huggingface-zoedepth", name: "HuggingFace ZoeDepth", apiKeyType: "HUGGINGFACE_API_KEY", isFree: true },
  { id: "replicate-depth", name: "Replicate Depth", apiKeyType: "REPLICATE_API_KEY", isFree: false },
  { id: "instantmesh", name: "InstantMesh", apiKeyType: "REPLICATE_API_KEY", isFree: false },
  { id: "triposr", name: "TripoSR (3D Mesh)", apiKeyType: "REPLICATE_API_KEY", isFree: false },
  { id: "luma-nerf", name: "Luma AI NeRF", apiKeyType: "LUMA_API_KEY", isFree: false },
  { id: "polycam", name: "PolyCam Photogrammetry", apiKeyType: "POLYCAM_API_KEY", isFree: false },
] as const

function getApiKeyForProvider(providerId: string, apiKeys: Record<string, string>): string | undefined {
  const provider = ANALYSIS_PROVIDERS.find((p) => p.id === providerId)
  if (!provider || !provider.apiKeyType) return undefined

  // First check if there's a key stored by apiKeyType (shared keys)
  if (apiKeys[provider.apiKeyType]) {
    return apiKeys[provider.apiKeyType]
  }

  // Fallback to provider id for backwards compatibility
  return apiKeys[providerId]
}

function hasApiKeyForProvider(providerId: string, apiKeys: Record<string, string>): boolean {
  return !!getApiKeyForProvider(providerId, apiKeys)
}

export function AnnotationCanvas({
  frame,
  annotations,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onAnalysisComplete,
  onOpenFrameAnalysisPanel,
  onFrameAnalysisComplete,
  isReadOnly = false,
  horizonLinePercent = 50,
  onHorizonLineChange,
  showHorizonLine = true,
  vanishingPointPercent = 50,
  onVanishingPointChange,
  hFov = 60,
  onLiftTo3DComplete,
  cameraAttributes,
}: AnnotationCanvasProps): React.ReactElement {
  const [selectedAnnotation, setSelectedAnnotation] = useState<string | null>(null)
  const [isAddingAnnotation, setIsAddingAnnotation] = useState(false)
  const [newAnnotation, setNewAnnotation] = useState<{
    x: number
    y: number
    label?: string
    text?: string
    depth?: number
  } | null>(null)

  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [isDraggingHorizon, setIsDraggingHorizon] = useState(false)
  const [isDraggingVanishingPoint, setIsDraggingVanishingPoint] = useState(false)
  const canvasRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const [imageBounds, setImageBounds] = useState<{ left: number; top: number; width: number; height: number } | null>(
    null,
  )

  const [analysisProvider, setAnalysisProvider] = useState<string>("v0-mock-testing")
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [isLifting, setIsLifting] = useState(false)
  const [showApiKeyDialog, setShowApiKeyDialog] = useState(false)
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({})
  const [envApiKeys, setEnvApiKeys] = useState<Record<string, boolean>>({})
  const [pendingApiKey, setPendingApiKey] = useState("")
  const [pendingProvider, setPendingProvider] = useState<string | null>(null)

  const [cacheStats, setCacheStats] = useState<{ entries: number; size: string } | null>(null)
  const [showCacheDialog, setShowCacheDialog] = useState(false)
  const [cachedAnalyses, setCachedAnalyses] = useState<
    Array<{
      key: string
      analysis: SceneAnalysis
      provider: string
      timestamp: number
    }>
  >([])

  const updateImageBounds = useCallback(() => {
    if (imageRef.current && canvasRef.current) {
      const img = imageRef.current
      const container = canvasRef.current.getBoundingClientRect()

      const imgAspect = img.naturalWidth / img.naturalHeight
      const containerAspect = container.width / container.height

      let width: number, height: number, left: number, top: number

      if (imgAspect > containerAspect) {
        width = container.width
        height = container.width / imgAspect
        left = 0
        top = (container.height - height) / 2
      } else {
        height = container.height
        width = container.height * imgAspect
        left = (container.width - width) / 2
        top = 0
      }

      setImageBounds({ left, top, width, height })
      console.log("[v0] Image bounds updated:", { left, top, width, height })
    }
  }, [])

  useEffect(() => {
    updateImageBounds()
    window.addEventListener("resize", updateImageBounds)
    return () => window.removeEventListener("resize", updateImageBounds)
  }, [updateImageBounds])

  useEffect(() => {
    if (frame?.imageUrl) {
      const img = new Image()
      img.onload = updateImageBounds
      img.src = frame.imageUrl
    }
  }, [frame?.imageUrl, updateImageBounds])

  useEffect(() => {
    const stats = getCacheStats()
    setCacheStats(stats)
  }, [])

  useEffect(() => {
    checkConfiguredApiKeys().then(setEnvApiKeys)
  }, [])

  useEffect(() => {
    const savedKeys = localStorage.getItem("analysis-api-keys")
    if (savedKeys) {
      try {
        setApiKeys(JSON.parse(savedKeys))
      } catch (e) {
        console.error("[v0] Failed to parse saved API keys")
      }
    }
  }, [])

  const getImageRelativeY = useCallback(
    (clientY: number): number | null => {
      const bounds = imageBounds
      if (!bounds || !canvasRef.current) {
        return null
      }

      const container = canvasRef.current.getBoundingClientRect()
      const relativeY = clientY - container.top - bounds.top
      const y = (relativeY / bounds.height) * 100
      return Math.max(0, Math.min(100, y))
    },
    [imageBounds],
  )

  const getImageRelativeX = useCallback(
    (clientX: number): number | null => {
      const bounds = imageBounds
      if (!bounds || !canvasRef.current) {
        return null
      }
      const container = canvasRef.current.getBoundingClientRect()
      const relativeX = clientX - container.left - bounds.left
      const x = (relativeX / bounds.width) * 100
      return Math.max(0, Math.min(100, x))
    },
    [imageBounds],
  )

  const getImageRelativePosition = (clientX: number, clientY: number): { x: number; y: number } | null => {
    if (!imageBounds || !canvasRef.current) return null

    const container = canvasRef.current.getBoundingClientRect()
    const relativeX = clientX - container.left - imageBounds.left
    const relativeY = clientY - container.top - imageBounds.top

    if (relativeX < 0 || relativeX > imageBounds.width || relativeY < 0 || relativeY > imageBounds.height) {
      return null
    }

    const x = (relativeX / imageBounds.width) * 100
    const y = (relativeY / imageBounds.height) * 100

    return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) }
  }

  const getScreenPosition = (xPercent: number, yPercent: number): { left: string; top: string } => {
    if (!imageBounds || !canvasRef.current) {
      return { left: `${xPercent}%`, top: `${yPercent}%` }
    }

    const container = canvasRef.current.getBoundingClientRect()
    const screenX = imageBounds.left + (xPercent / 100) * imageBounds.width
    const screenY = imageBounds.top + (yPercent / 100) * imageBounds.height

    const leftPercent = (screenX / container.width) * 100
    const topPercent = (screenY / container.height) * 100

    return { left: `${leftPercent}%`, top: `${topPercent}%` }
  }

  const getHorizonScreenPosition = (): { top: string; left: string; width: string } => {
    if (!imageBounds || !canvasRef.current) {
      return { top: `${horizonLinePercent}%`, left: "0%", width: "100%" }
    }

    const container = canvasRef.current.getBoundingClientRect()
    const screenY = imageBounds.top + (horizonLinePercent / 100) * imageBounds.height
    const topPercent = (screenY / container.height) * 100
    const leftPercent = (imageBounds.left / container.width) * 100
    const widthPercent = (imageBounds.width / container.width) * 100

    return { top: `${topPercent}%`, left: `${leftPercent}%`, width: `${widthPercent}%` }
  }

  const getVanishingPointScreenPosition = (): { top: string; left: string } => {
    if (!imageBounds || !canvasRef.current) {
      return { top: `${horizonLinePercent}%`, left: `${vanishingPointPercent}%` }
    }

    const container = canvasRef.current.getBoundingClientRect()
    const screenY = imageBounds.top + (horizonLinePercent / 100) * imageBounds.height
    const screenX = imageBounds.left + (vanishingPointPercent / 100) * imageBounds.width

    const topPercent = (screenY / container.height) * 100
    const leftPercent = (screenX / container.width) * 100

    return { top: `${topPercent}%`, left: `${leftPercent}%` }
  }

  const calculateVPAngle = (vpPercent: number, horizontalFov: number): number => {
    const offsetFromCenter = (vpPercent - 50) / 50
    return offsetFromCenter * (horizontalFov / 2)
  }

  const vpAngle = calculateVPAngle(vanishingPointPercent, hFov)
  const vpAngleAbs = Math.abs(vpAngle)
  const vpDirection = vpAngle > 0.1 ? "R" : vpAngle < -0.1 ? "L" : ""

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingId || isDraggingHorizon || isDraggingVanishingPoint || isReadOnly) return

    const pos = getImageRelativePosition(e.clientX, e.clientY)
    if (!pos) return

    if (isAddingAnnotation) {
      setNewAnnotation({ x: pos.x, y: pos.y })
      setIsAddingAnnotation(false)
    }
  }

  const handleAnnotationMouseDown = (e: React.MouseEvent, annotationId: string) => {
    if (isReadOnly) return
    e.stopPropagation()
    setDraggingId(annotationId)
    setSelectedAnnotation(annotationId)
    setNewAnnotation(null)
  }

  const handleHorizonMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    console.log("[v0] Horizon mousedown - starting drag")
    setIsDraggingHorizon(true)
  }

  const handleVanishingPointMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    console.log("[v0] VP mousedown - starting drag")
    setIsDraggingVanishingPoint(true)
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDraggingVanishingPoint) {
      const x = getImageRelativeX(e.clientX)
      if (x !== null && onVanishingPointChange) {
        onVanishingPointChange(x)
      }
      return
    }

    if (isDraggingHorizon) {
      const y = getImageRelativeY(e.clientY)
      if (y !== null && onHorizonLineChange) {
        onHorizonLineChange(y)
      }
      return
    }

    if (!draggingId || isReadOnly) return

    const pos = getImageRelativePosition(e.clientX, e.clientY)
    if (pos) {
      onUpdateAnnotation(draggingId, { x: pos.x, y: pos.y })
    }
  }

  const handleMouseUp = () => {
    setDraggingId(null)
    setIsDraggingHorizon(false)
    setIsDraggingVanishingPoint(false)
  }

  const saveApiKey = (provider: string, key: string) => {
    const providerConfig = ANALYSIS_PROVIDERS.find((p) => p.id === provider)
    const keyName = providerConfig?.apiKeyType || provider
    const newKeys = { ...apiKeys, [keyName]: key }
    setApiKeys(newKeys)
    localStorage.setItem("analysis-api-keys", JSON.stringify(newKeys))
    toast.success(`API key saved for ${providerConfig?.name || provider}`)
  }

  const handleProviderChange = (provider: string) => {
    setAnalysisProvider(provider)
    if (provider !== "v0-mock-testing" && !hasApiKeyForProvider(provider, apiKeys)) {
      setPendingProvider(provider)
      setShowApiKeyDialog(true)
    }
  }

  const handleAnalyzeFrame = async () => {
    if (!frame?.imageUrl || isReadOnly) return

    if (analysisProvider !== "v0-mock-testing" && !hasApiKeyForProvider(analysisProvider, apiKeys)) {
      setPendingProvider(analysisProvider)
      setShowApiKeyDialog(true)
      return
    }

    setIsAnalyzing(true)

    try {
      const keyToUse = getApiKeyForProvider(analysisProvider, apiKeys)
      console.log(`[v0] Analyzing with provider: ${analysisProvider}`)
      console.log(`[v0] API key present: ${!!keyToUse}`)
      console.log(`[v0] API key starts with: ${keyToUse?.substring(0, 10)}...`)

      const result = await analyzeWithProvider(frame.imageUrl, analysisProvider, keyToUse || undefined)

      if (result.analysis) {
        onAnalysisComplete?.(result.analysis)
        onFrameAnalysisComplete?.(result.analysis)
        toast.success(`Analysis complete using ${analysisProvider}`)

        const stats = getCacheStats()
        setCacheStats(stats)
      } else if (result.error) {
        toast.error(result.error)
        if (result.error.includes("API key")) {
          setPendingProvider(analysisProvider)
          setShowApiKeyDialog(true)
        }
      }
    } catch (error) {
      console.error("[v0] Analysis error:", error)
      toast.error("Failed to analyze frame")
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleLiftTo3D = async () => {
    if (!frame?.imageUrl || isReadOnly || !cameraAttributes) {
      if (!cameraAttributes) {
        toast.error("Camera attributes not available. Please analyze the frame first.")
      }
      return
    }

    setIsLifting(true)
    toast.info("Starting 2D-to-3D lift pipeline...")

    try {
      console.log("[v0] Starting 2D-to-3D lift with:", {
        horizonPercent: horizonLinePercent,
        vanishingPointPercent: vanishingPointPercent,
        cameraFocalLength: cameraAttributes.focalLength,
      })

      const scene3D = await lift2DFrameTo3D(frame.imageUrl, cameraAttributes, horizonLinePercent, vanishingPointPercent)

      console.log("[v0] 3D lift complete:", {
        objects: scene3D.objects.length,
        pointCloudPoints: scene3D.pointCloud.points.length,
        groundPlane: scene3D.groundPlane,
        cameraPose: scene3D.cameraPose,
      })

      onLiftTo3DComplete?.(scene3D)
      toast.success(`3D scene created: ${scene3D.objects.length} objects, ${scene3D.pointCloud.points.length} points`)
    } catch (error) {
      console.error("[v0] 3D lift error:", error)
      const errorMessage = error instanceof Error ? error.message : "Unknown error"
      toast.error(`Failed to lift frame to 3D: ${errorMessage}`)
    } finally {
      setIsLifting(false)
    }
  }

  const handleClearCache = () => {
    clearAnalysisCache()
    setCacheStats({ entries: 0, size: "0 B" })
    setCachedAnalyses([])
    toast.success("Analysis cache cleared")
  }

  const handleShowCache = () => {
    const analyses = getAllCachedAnalyses()
    setCachedAnalyses(analyses)
    setShowCacheDialog(true)
  }

  const handleUseCachedAnalysis = (analysis: SceneAnalysis) => {
    onAnalysisComplete?.(analysis)
    onFrameAnalysisComplete?.(analysis)
    setShowCacheDialog(false)
    toast.success("Loaded cached analysis")
  }

  const handleSaveAnnotation = () => {
    if (!newAnnotation || !frame) return
    onAddAnnotation({
      frameId: frame.id,
      x: newAnnotation.x,
      y: newAnnotation.y,
      label: newAnnotation.label || "Untitled",
      text: newAnnotation.text || "",
    })
    setNewAnnotation(null)
  }

  const horizonPos = getHorizonScreenPosition()
  const vanishingPointPos = getVanishingPointScreenPosition()

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      const bounds = imageBounds
      if (!bounds || !canvasRef.current) return

      const container = canvasRef.current.getBoundingClientRect()

      if (isDraggingHorizon) {
        const relativeY = e.clientY - container.top - bounds.top
        const y = Math.max(0, Math.min(100, (relativeY / bounds.height) * 100))
        console.log("[v0] Horizon drag move, y:", y)
        onHorizonLineChange?.(y)
      }

      if (isDraggingVanishingPoint) {
        const relativeX = e.clientX - container.left - bounds.left
        const x = Math.max(0, Math.min(100, (relativeX / bounds.width) * 100))
        console.log("[v0] VP drag move, x:", x)
        onVanishingPointChange?.(x)
      }
    }

    const handleGlobalMouseUp = () => {
      if (isDraggingHorizon || isDraggingVanishingPoint) {
        console.log("[v0] Global mouseup - ending drag")
      }
      setIsDraggingHorizon(false)
      setIsDraggingVanishingPoint(false)
    }

    if (isDraggingHorizon || isDraggingVanishingPoint) {
      console.log("[v0] Adding global mouse listeners")
      document.addEventListener("mousemove", handleGlobalMouseMove)
      document.addEventListener("mouseup", handleGlobalMouseUp)
    }

    return () => {
      document.removeEventListener("mousemove", handleGlobalMouseMove)
      document.removeEventListener("mouseup", handleGlobalMouseUp)
    }
  }, [isDraggingHorizon, isDraggingVanishingPoint])

  useEffect(() => {
    console.log("[v0] imageBounds updated:", imageBounds)
  }, [imageBounds])

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center bg-black/90 rounded-lg overflow-hidden">
      <div className="absolute top-4 left-4 z-30 flex items-center gap-2 bg-background/80 backdrop-blur-sm rounded-lg p-2 border border-border/50">
        <Select value={analysisProvider} onValueChange={handleProviderChange}>
          <SelectTrigger className="h-8 w-[200px] text-xs">
            <SelectValue placeholder="Select provider" />
          </SelectTrigger>
          <SelectContent>
            {ANALYSIS_PROVIDERS.map((provider) => (
              <SelectItem key={provider.id} value={provider.id}>
                <div className="flex items-center gap-2">
                  {provider.id === "v0-mock-testing" ? (
                    <Sparkles className="h-3 w-3 text-yellow-500" />
                  ) : hasApiKeyForProvider(provider.id, apiKeys) ? (
                    <Check className="h-3 w-3 text-green-500" />
                  ) : (
                    <span className="w-3" />
                  )}
                  <span>{provider.name}</span>
                  {provider.isFree && (
                    <span className="text-[10px] px-1 py-0.5 rounded bg-green-500/20 text-green-400 font-medium">
                      FREE
                    </span>
                  )}
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1 bg-transparent"
          onClick={() => setShowApiKeyDialog(true)}
        >
          <Key className="h-3 w-3" />
          API Keys
        </Button>

        <Button
          variant="default"
          size="sm"
          className="h-8 gap-1"
          onClick={handleAnalyzeFrame}
          disabled={isAnalyzing || !frame || isReadOnly}
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" />
              Analyzing...
            </>
          ) : (
            <>
              <Sparkles className="h-3 w-3" />
              Analyze Frame
            </>
          )}
        </Button>

        <Button
          variant="default"
          size="sm"
          className="h-8 gap-1 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700"
          onClick={handleLiftTo3D}
          disabled={isLifting || !frame || isReadOnly || !cameraAttributes}
        >
          {isLifting ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" />
              Lifting...
            </>
          ) : (
            <>
              <Box className="h-3 w-3" />
              Lift to 3D
            </>
          )}
        </Button>

        {cacheStats && cacheStats.entries > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-xs text-muted-foreground"
            onClick={handleShowCache}
          >
            <History className="h-3 w-3" />
            {cacheStats.entries} cached
          </Button>
        )}
      </div>

      <div
        ref={canvasRef}
        className={cn(
          "relative h-full w-full",
          draggingId
            ? "cursor-grabbing"
            : isDraggingHorizon
              ? "cursor-ns-resize"
              : isDraggingVanishingPoint
                ? "cursor-ns-resize"
                : isAddingAnnotation
                  ? "cursor-crosshair"
                  : "cursor-default",
        )}
        onClick={handleCanvasClick}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <img
          ref={imageRef}
          src={frame?.imageUrl || "/placeholder.svg?height=720&width=1280"}
          alt={`Frame at ${frame?.timestamp || 0}s`}
          className="h-full w-full object-contain"
          onLoad={updateImageBounds}
          onError={(e) => {
            e.currentTarget.src = "/placeholder.svg?height=720&width=1280"
          }}
        />

        {showHorizonLine && imageBounds && (
          <div
            className={cn("absolute z-20 group", isDraggingHorizon ? "cursor-ns-resize" : "cursor-ns-resize")}
            style={{
              top: horizonPos.top,
              left: horizonPos.left,
              width: horizonPos.width,
              transform: "translateY(-50%)",
            }}
            onMouseDown={handleHorizonMouseDown}
          >
            <div className="relative w-full h-[3px] bg-gradient-to-r from-cyan-500/80 via-cyan-400 to-cyan-500/80 shadow-[0_0_8px_rgba(0,255,255,0.5)]">
              <div
                className={cn(
                  "absolute top-1/2 -translate-y-1/2 z-30 cursor-ew-resize",
                  isDraggingVanishingPoint && "cursor-ew-resize",
                )}
                style={{
                  left: `${vanishingPointPercent}%`,
                  transform: "translateX(-50%) translateY(-50%)",
                }}
                onMouseDown={handleVanishingPointMouseDown}
              >
                <div className="relative">
                  <div className="w-4 h-4 rotate-45 bg-orange-500 border-2 border-white shadow-[0_0_10px_rgba(255,165,0,0.8)]" />
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-[1px] bg-orange-400/60" />
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1px] h-8 bg-orange-400/60" />
                </div>
                <div className="absolute top-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-0.5">
                  <div className="px-1.5 py-0.5 bg-orange-500/90 rounded text-[9px] font-mono text-white whitespace-nowrap shadow-lg flex items-center gap-1">
                    <Target className="h-2.5 w-2.5" />
                    VP
                  </div>
                  <div className="px-1.5 py-0.5 bg-black/80 rounded text-[8px] text-muted-foreground text-orange-300 whitespace-nowrap">
                    {vpAngleAbs < 0.1 ? (
                      "90° (center)"
                    ) : (
                      <>
                        {(90 - vpAngleAbs).toFixed(1)}° {vpDirection}
                        <span className="text-orange-400/70 ml-1">
                          ({vpAngle > 0 ? "+" : ""}
                          {vpAngle.toFixed(1)}°)
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {vpAngleAbs > 0.5 && (
                  <svg
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    width="60"
                    height="60"
                    viewBox="-30 -30 60 60"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="-25"
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="1"
                      strokeDasharray="2,2"
                    />
                    <line
                      x1="0"
                      y1="0"
                      x2={Math.sin((vpAngle * Math.PI) / 180) * 25}
                      y2={-Math.cos((vpAngle * Math.PI) / 180) * 25}
                      stroke="rgba(255,165,0,0.8)"
                      strokeWidth="1.5"
                    />
                    <path
                      d={`M 0 -15 A 15 15 0 0 ${vpAngle > 0 ? 1 : 0} ${Math.sin((vpAngle * Math.PI) / 180) * 15} ${-Math.cos((vpAngle * Math.PI) / 180) * 15}`}
                      fill="none"
                      stroke="rgba(255,165,0,0.5)"
                      strokeWidth="2"
                    />
                  </svg>
                )}
              </div>

              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1px] h-3 bg-white/40" />

              <div className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] font-medium text-cyan-300 bg-black/60 px-1 rounded">
                HORIZON
              </div>
              <div className="absolute left-[15%] top-1/2 -translate-y-1/2 flex items-center gap-1 px-2 py-0.5 bg-cyan-500/90 rounded text-[10px] font-mono text-white whitespace-nowrap shadow-lg">
                <Minus className="h-3 w-3" />
                HL {horizonLinePercent.toFixed(1)}%
              </div>
              <div className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-medium text-cyan-300 bg-black/60 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                ↕ DRAG
              </div>
            </div>
            <div className="absolute inset-0 -top-4 -bottom-4" />
          </div>
        )}

        {!isReadOnly && imageBounds && (
          <div
            className={cn("absolute z-30 group", isDraggingVanishingPoint ? "cursor-ns-resize" : "cursor-ns-resize")}
            style={{
              top: vanishingPointPos.top,
              left: vanishingPointPos.left,
              transform: "translate(-50%, -50%)",
            }}
            onMouseDown={handleVanishingPointMouseDown}
          >
            <div className="relative w-6 h-6 bg-gradient-to-r from-red-500/80 via-red-400 to-red-500/80 shadow-[0_0_8px_rgba(255,0,0,0.5)]">
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 px-2 py-0.5 bg-red-500/90 rounded text-[10px] font-mono text-white whitespace-nowrap shadow-lg">
                <Target className="h-3 w-3" />
                VP {vanishingPointPercent.toFixed(1)}% ({vpAngleAbs.toFixed(1)}°{vpDirection})
              </div>
            </div>
          </div>
        )}

        {annotations.map((ann) => {
          const pos = getScreenPosition(ann.x, ann.y)
          return (
            <div
              key={ann.id}
              className={cn(
                "absolute group -translate-x-1/2 -translate-y-1/2 transition-all",
                draggingId === ann.id ? "z-50" : "z-10",
              )}
              style={{ left: pos.left, top: pos.top }}
              onMouseDown={(e) => handleAnnotationMouseDown(e, ann.id)}
            >
              <button
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all",
                  selectedAnnotation === ann.id
                    ? "border-blue-400 bg-blue-500 shadow-lg shadow-blue-500/50 scale-110"
                    : "border-blue-300 bg-blue-400 hover:scale-110",
                  draggingId === ann.id ? "cursor-grabbing" : isReadOnly ? "cursor-default" : "cursor-grab",
                )}
              >
                <MessageCircle className="h-4 w-4 text-white" />
              </button>

              {selectedAnnotation === ann.id && !draggingId && !isReadOnly && (
                <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs text-white/70 flex items-center gap-1">
                  <Move className="h-3 w-3" />
                  <span>Drag to move</span>
                </div>
              )}

              <div
                className={cn(
                  "absolute left-10 top-1/2 -translate-y-1/2 bg-background/95 backdrop-blur rounded-lg border border-border shadow-xl",
                  "transition-all duration-200 origin-left",
                  selectedAnnotation === ann.id
                    ? "opacity-100 scale-100 pointer-events-auto"
                    : "opacity-0 scale-95 pointer-events-none",
                )}
              >
                <div className="p-3 min-w-[200px] max-w-[300px]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm">{ann.label || "Annotation"}</span>
                    {!isReadOnly && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={(e) => {
                          e.stopPropagation()
                          onDeleteAnnotation(ann.id)
                          setSelectedAnnotation(null)
                        }}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                  {ann.text && <p className="text-xs text-muted-foreground">{ann.text}</p>}
                  <div className="mt-2 text-[10px] text-muted-foreground/70 font-mono">
                    Position: ({ann.x.toFixed(1)}%, {ann.y.toFixed(1)}%)
                  </div>
                </div>
              </div>
            </div>
          )
        })}

        {newAnnotation && !isReadOnly && (
          <div
            className="absolute z-50 -translate-x-1/2 -translate-y-1/2"
            style={getScreenPosition(newAnnotation.x, newAnnotation.y)}
          >
            <div className="bg-background/95 backdrop-blur rounded-lg border border-border shadow-xl p-4 min-w-[280px]">
              <h3 className="font-medium mb-3">New Annotation</h3>
              <div className="space-y-3">
                <div>
                  <Label htmlFor="label" className="text-xs">
                    Label
                  </Label>
                  <Input
                    id="label"
                    placeholder="e.g., Main Subject"
                    value={newAnnotation.label || ""}
                    onChange={(e) => setNewAnnotation({ ...newAnnotation, label: e.target.value })}
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="text" className="text-xs">
                    Notes
                  </Label>
                  <Textarea
                    id="text"
                    placeholder="Add description..."
                    value={newAnnotation.text || ""}
                    onChange={(e) => setNewAnnotation({ ...newAnnotation, text: e.target.value })}
                    className="text-sm min-h-[60px]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setNewAnnotation(null)}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={handleSaveAnnotation}>
                    Save
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="absolute right-4 top-1/2 -translate-y-1/2 bg-background/80 backdrop-blur-sm rounded-lg p-4 border border-border/50 w-[220px]">
        <div className="text-center text-sm text-muted-foreground">
          {annotations.length === 0 ? (
            <>
              <MessageCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>Click on the image to add an annotation</p>
              <p className="text-xs mt-1">Drag existing annotations to move them</p>
            </>
          ) : (
            <>
              <p className="font-medium text-foreground mb-2">{annotations.length} Annotations</p>
              <div className="text-left space-y-1 max-h-[200px] overflow-y-auto">
                {annotations.map((ann) => (
                  <button
                    key={ann.id}
                    className={cn(
                      "w-full text-left px-2 py-1 rounded text-xs hover:bg-muted/50 transition-colors",
                      selectedAnnotation === ann.id && "bg-muted",
                    )}
                    onClick={() => setSelectedAnnotation(ann.id)}
                  >
                    {ann.label || "Untitled"}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <Dialog open={showApiKeyDialog} onOpenChange={setShowApiKeyDialog}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Key className="h-5 w-5" />
              Configure API Keys
            </DialogTitle>
            <DialogDescription>
              Enter your API keys for the analysis providers you want to use. Keys are stored locally in your browser.
              Keys configured as environment variables are shown with a green checkmark.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {ANALYSIS_PROVIDERS.filter((p) => p.apiKeyType !== null).map((provider) => {
              const hasKey = provider.apiKeyType ? !!apiKeys[provider.apiKeyType] : false
              const hasEnvKey = provider.apiKeyType ? envApiKeys[provider.apiKeyType] : false

              return (
                <div key={provider.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm flex items-center gap-2">
                      {provider.name}
                      {provider.isFree && (
                        <span className="text-[10px] px-1 py-0.5 rounded bg-green-500/20 text-green-400 font-medium">
                          FREE
                        </span>
                      )}
                      {hasEnvKey && (
                        <span className="text-[10px] px-1 py-0.5 rounded bg-blue-500/20 text-blue-400 font-medium flex items-center gap-1">
                          <Check className="h-3 w-3" />
                          ENV
                        </span>
                      )}
                      {hasKey && !hasEnvKey && <Check className="h-3 w-3 text-green-500" />}
                    </Label>
                    <span className="text-xs text-muted-foreground">{provider.apiKeyType}</span>
                  </div>
                  {hasEnvKey ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Input type="password" value="••••••••••••••••" disabled className="text-sm font-mono" />
                      <Button size="sm" disabled>
                        Configured
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Input
                        type="password"
                        placeholder={`Enter your ${provider.apiKeyType}...`}
                        value={pendingProvider === provider.id ? pendingApiKey : hasKey ? "••••••••••••••••" : ""}
                        onChange={(e) => {
                          setPendingProvider(provider.id)
                          setPendingApiKey(e.target.value)
                        }}
                        onFocus={() => {
                          setPendingProvider(provider.id)
                          setPendingApiKey("")
                        }}
                        className="text-sm font-mono"
                      />
                      <Button
                        size="sm"
                        onClick={() => {
                          if (pendingProvider === provider.id && pendingApiKey) {
                            saveApiKey(provider.id, pendingApiKey)
                            setPendingApiKey("")
                            setPendingProvider(null)
                          }
                        }}
                        disabled={pendingProvider !== provider.id || !pendingApiKey}
                      >
                        Save
                      </Button>
                    </div>
                  )}
                  {hasEnvKey && (
                    <p className="text-xs text-blue-400/80">
                      This API key is configured in your environment variables and will be used automatically.
                    </p>
                  )}
                  {provider.helpUrl && !hasEnvKey && (
                    <p className="text-xs text-muted-foreground">
                      Get your free API key at{" "}
                      <a
                        href={provider.helpUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        {provider.helpUrl.replace("https://", "")}
                      </a>
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showCacheDialog} onOpenChange={setShowCacheDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Cached Analyses
            </DialogTitle>
            <DialogDescription>Previously analyzed frames. Click to reuse an analysis.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4 max-h-[400px] overflow-y-auto">
            {cachedAnalyses.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No cached analyses</p>
            ) : (
              cachedAnalyses.map((item, idx) => (
                <button
                  key={idx}
                  className="w-full text-left p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors"
                  onClick={() => handleUseCachedAnalysis(item.analysis)}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium">{item.provider}</span>
                    <span className="text-xs text-muted-foreground">{new Date(item.timestamp).toLocaleString()}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {item.analysis.spatialFeatures?.length || 0} features detected
                  </div>
                </button>
              ))
            )}
          </div>
          <div className="flex justify-between">
            <Button variant="destructive" size="sm" onClick={handleClearCache}>
              <Trash2 className="h-4 w-4 mr-2" />
              Clear Cache
            </Button>
            <Button variant="outline" onClick={() => setShowCacheDialog(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
