"use client"

import { useState, useEffect } from "react"
import {
  Sparkles,
  Loader2,
  ChevronDown,
  ChevronRight,
  Box,
  Eye,
  Camera,
  Layers,
  Sun,
  Move3D,
  Copy,
  Check,
  MapPin,
  User,
  Edit3,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { toast } from "sonner"
import type { VideoFrame, SceneAnalysis, Annotation } from "@/lib/types"
import { analyzeWithProvider } from "@/app/actions/analyze-with-provider"

interface FrameAnalysisPanelProps {
  frame: VideoFrame | null
  analysisProvider: string
  apiKey?: string
  onAddAnnotations?: (annotations: Omit<Annotation, "id">[]) => void
  externalAnalysis?: SceneAnalysis | null
  userAnnotations?: Annotation[]
  onSelectAnnotation?: (annotation: Annotation) => void
}

export function FrameAnalysisPanel({
  frame,
  analysisProvider,
  apiKey,
  onAddAnnotations,
  externalAnalysis,
  userAnnotations = [],
  onSelectAnnotation,
}: FrameAnalysisPanelProps) {
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<SceneAnalysis | null>(null)
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    userAnnotations: true,
    cinematography: true,
    spatialFeatures: true,
    camera: true,
    lighting: true,
    perspective: true,
  })
  const [copiedSection, setCopiedSection] = useState<string | null>(null)
  const [loadedApiKey, setLoadedApiKey] = useState<string>("")

  // Load API key from localStorage
  useEffect(() => {
    if (!apiKey) {
      const savedKey = localStorage.getItem(`api_key_${analysisProvider}`)
      if (savedKey) {
        setLoadedApiKey(savedKey)
      }
    }
  }, [analysisProvider, apiKey])

  useEffect(() => {
    if (externalAnalysis) {
      console.log("[v0] FrameAnalysisPanel received external analysis:", {
        hasSpatialFeatures: !!externalAnalysis.spatialFeatures,
        featureCount: externalAnalysis.spatialFeatures?.length || 0,
      })
      setAnalysis(externalAnalysis)
      // Expand all sections to show results
      setExpandedSections({
        userAnnotations: true,
        cinematography: true,
        spatialFeatures: true,
        camera: true,
        lighting: true,
        perspective: true,
      })
    }
  }, [externalAnalysis])

  const effectiveApiKey = apiKey || loadedApiKey

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => ({ ...prev, [section]: !prev[section] }))
  }

  const handleAnalyze = async () => {
    if (!frame?.imageUrl) {
      toast.error("No frame selected")
      return
    }

    if (!effectiveApiKey && analysisProvider !== "v0-mock-testing") {
      toast.error("API key not configured. Please add it in API Keys settings.")
      return
    }

    setIsAnalyzing(true)
    toast.info(`Analyzing frame with ${analysisProvider}...`)

    try {
      const result = await analyzeWithProvider(frame.imageUrl, analysisProvider as any, effectiveApiKey)

      setAnalysis(result)

      // Expand all sections to show results
      setExpandedSections({
        userAnnotations: true,
        cinematography: true,
        spatialFeatures: true,
        camera: true,
        lighting: true,
        perspective: true,
      })

      // Create annotations from spatial features
      if (result.spatialFeatures && result.spatialFeatures.length > 0 && onAddAnnotations) {
        const annotations = result.spatialFeatures.map((feature) => ({
          frameId: frame.id,
          x: feature.position.x * 100, // Convert to percentage
          y: feature.position.y * 100,
          label: feature.label,
          text: `${feature.label}\nConfidence: ${Math.round(feature.confidence * 100)}%\nDepth: ${feature.position.z}m\nSize: ${feature.size.width.toFixed(1)}×${feature.size.height.toFixed(1)}×${feature.size.depth.toFixed(1)}m`,
          depth: feature.position.z,
        }))
        onAddAnnotations(annotations)
        toast.success(`Created ${annotations.length} annotations from detected objects`)
      }

      toast.success("Frame analysis complete!")
    } catch (error) {
      console.error("[v0] Frame analysis error:", error)
      toast.error(error instanceof Error ? error.message : "Analysis failed")
    } finally {
      setIsAnalyzing(false)
    }
  }

  const copyToClipboard = async (text: string, section: string) => {
    await navigator.clipboard.writeText(text)
    setCopiedSection(section)
    toast.success("Copied to clipboard")
    setTimeout(() => setCopiedSection(null), 2000)
  }

  const SectionHeader = ({
    id,
    icon: Icon,
    title,
    count,
  }: {
    id: string
    icon: any
    title: string
    count?: number
  }) => (
    <CollapsibleTrigger
      className="flex w-full items-center justify-between py-2 hover:bg-muted/50 rounded px-2 transition-colors"
      onClick={() => toggleSection(id)}
    >
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <span className="font-medium text-sm">{title}</span>
        {count !== undefined && (
          <Badge variant="secondary" className="text-xs">
            {count}
          </Badge>
        )}
      </div>
      {expandedSections[id] ? (
        <ChevronDown className="h-4 w-4 text-muted-foreground" />
      ) : (
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      )}
    </CollapsibleTrigger>
  )

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3 border-b">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Layers className="h-5 w-5" />
            Frame Analysis
          </CardTitle>
          <Button onClick={handleAnalyze} disabled={isAnalyzing || !frame} size="sm">
            {isAnalyzing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                Analyze Frame
              </>
            )}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Detailed frame analysis with spatial features and camera parameters
        </p>
      </CardHeader>

      <ScrollArea className="flex-1">
        <CardContent className="pt-4">
          {userAnnotations.length > 0 && (
            <div className="mb-4">
              <Collapsible open={expandedSections.userAnnotations}>
                <SectionHeader
                  id="userAnnotations"
                  icon={Edit3}
                  title="User Annotations"
                  count={userAnnotations.length}
                />
                <CollapsibleContent>
                  <div className="pl-6 pr-2 py-2 space-y-2">
                    {userAnnotations.map((annotation) => (
                      <div
                        key={annotation.id}
                        className="flex items-start gap-3 p-2 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 transition-colors cursor-pointer border border-blue-500/20"
                        onClick={() => onSelectAnnotation?.(annotation)}
                      >
                        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                          <User className="h-4 w-4 text-blue-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-sm truncate text-blue-100">
                              {annotation.label || "Annotation"}
                            </span>
                            <Badge variant="outline" className="text-xs ml-2 border-blue-500/30 text-blue-300">
                              User
                            </Badge>
                          </div>
                          <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                            <div className="flex items-center gap-4">
                              <span>
                                Pos: ({annotation.x.toFixed(1)}%, {annotation.y.toFixed(1)}%)
                              </span>
                              {annotation.depth && <span>Depth: {annotation.depth}m</span>}
                            </div>
                            {annotation.text && (
                              <p className="text-xs text-muted-foreground/80 mt-1 line-clamp-2">{annotation.text}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </div>
          )}

          {!analysis && userAnnotations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Eye className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <p className="text-sm text-muted-foreground">
                Click "Analyze Frame" to detect objects,
                <br />
                estimate depth, and generate spatial data.
              </p>
            </div>
          ) : analysis ? (
            <div className="space-y-3">
              {/* Cinematography */}
              <Collapsible open={expandedSections.cinematography}>
                <SectionHeader id="cinematography" icon={Camera} title="Cinematography" />
                <CollapsibleContent>
                  <div className="pl-6 pr-2 py-2 space-y-2">
                    <div className="relative group">
                      <p className="text-sm text-muted-foreground leading-relaxed">{analysis.cinematography}</p>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute top-0 right-0 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => copyToClipboard(analysis.cinematography, "cinematography")}
                      >
                        {copiedSection === "cinematography" ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <Badge variant="outline" className="text-xs">
                        {analysis.cameraAngle}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {analysis.depthRange}
                      </Badge>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Spatial Features / Detected Objects */}
              <Collapsible open={expandedSections.spatialFeatures}>
                <SectionHeader
                  id="spatialFeatures"
                  icon={Box}
                  title="Detected Objects"
                  count={analysis.spatialFeatures?.length || 0}
                />
                <CollapsibleContent>
                  <div className="pl-6 pr-2 py-2 space-y-2">
                    {analysis.spatialFeatures?.map((feature, idx) => {
                      const posX = feature.position?.x ?? feature.boundingBox?.x ?? 0
                      const posY = feature.position?.y ?? feature.boundingBox?.y ?? 0
                      const posZ = feature.position?.z ?? feature.depth ?? 0
                      const sizeW = feature.size?.width ?? feature.boundingBox?.width ?? 0
                      const sizeH = feature.size?.height ?? feature.boundingBox?.height ?? 0
                      const sizeD = feature.size?.depth ?? 1

                      return (
                        <div
                          key={feature.id || idx}
                          className="flex items-start gap-3 p-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                        >
                          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                            <MapPin className="h-4 w-4 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-sm truncate">{feature.label}</span>
                              <Badge
                                variant={feature.confidence > 0.8 ? "default" : "secondary"}
                                className="text-xs ml-2"
                              >
                                {Math.round(feature.confidence * 100)}%
                              </Badge>
                            </div>
                            <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                              <div className="flex items-center gap-4">
                                <span>
                                  Pos: ({posX.toFixed(2)}, {posY.toFixed(2)})
                                </span>
                                <span>Depth: {posZ}m</span>
                              </div>
                              <div>
                                Size: {sizeW.toFixed(1)} × {sizeH.toFixed(1)} × {sizeD.toFixed(1)}m
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                    {(!analysis.spatialFeatures || analysis.spatialFeatures.length === 0) && (
                      <p className="text-sm text-muted-foreground italic">No objects detected</p>
                    )}
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Camera & FOV */}
              <Collapsible open={expandedSections.camera}>
                <SectionHeader id="camera" icon={Move3D} title="Camera & FOV" />
                <CollapsibleContent>
                  <div className="pl-6 pr-2 py-2">
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div className="p-2 rounded bg-muted/30">
                        <span className="text-muted-foreground text-xs">Horizontal FOV</span>
                        <p className="font-medium">{analysis.fovAttributes?.horizontalFOV || 55}°</p>
                      </div>
                      <div className="p-2 rounded bg-muted/30">
                        <span className="text-muted-foreground text-xs">Vertical FOV</span>
                        <p className="font-medium">{analysis.fovAttributes?.verticalFOV || 35}°</p>
                      </div>
                      <div className="p-2 rounded bg-muted/30">
                        <span className="text-muted-foreground text-xs">Ground Plane</span>
                        <p className="font-medium">
                          {((analysis.fovAttributes?.groundPlane || 0.85) * 100).toFixed(0)}%
                        </p>
                      </div>
                      <div className="p-2 rounded bg-muted/30">
                        <span className="text-muted-foreground text-xs">Horizon</span>
                        <p className="font-medium">{((analysis.fovAttributes?.horizon || 0.42) * 100).toFixed(0)}%</p>
                      </div>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Lighting */}
              <Collapsible open={expandedSections.lighting}>
                <SectionHeader id="lighting" icon={Sun} title="Lighting Analysis" />
                <CollapsibleContent>
                  <div className="pl-6 pr-2 py-2">
                    <p className="text-sm text-muted-foreground leading-relaxed">{analysis.lighting}</p>
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Perspective */}
              <Collapsible open={expandedSections.perspective}>
                <SectionHeader id="perspective" icon={Layers} title="Perspective & Depth" />
                <CollapsibleContent>
                  <div className="pl-6 pr-2 py-2">
                    <p className="text-sm text-muted-foreground leading-relaxed">{analysis.perspective}</p>
                    <div className="mt-2 p-2 rounded bg-muted/30">
                      <span className="text-xs text-muted-foreground">Depth Range</span>
                      <p className="text-sm font-medium">{analysis.depthRange}</p>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </div>
          ) : null}
        </CardContent>
      </ScrollArea>
    </Card>
  )
}
