"use client"

import type React from "react"
import { useState, useEffect } from "react"
import {
  Box,
  Eye,
  Users,
  Type,
  ImageIcon,
  Palette,
  Sparkles,
  Loader2,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Edit3,
  RefreshCw,
  Layers,
  Camera,
  Sun,
  Move3d,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { analyzeSceneAction } from "@/app/actions/analyze-scene"
import type { SceneAnalysis } from "@/lib/types"
import { checkGCPServices } from "@/app/actions/check-env-vars"

interface SceneDescriptionPanelProps {
  frame: string | null
  onSceneAnalysisComplete?: (analysis: SceneAnalysis) => void
}

export function SceneDescriptionPanel({ frame, onSceneAnalysisComplete }: SceneDescriptionPanelProps) {
  const [sceneDescription, setSceneDescription] = useState<SceneAnalysis | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [selectedProvider, setSelectedProvider] = useState<string>("v0-mock-testing")
  const [availableServices, setAvailableServices] = useState<
    Array<{
      id: string
      name: string
      description: string
      configured: boolean
    }>
  >([])

  useEffect(() => {
    checkGCPServices().then(setAvailableServices)
  }, [])

  const handleAnalyze = async () => {
    if (!frame) return

    setIsAnalyzing(true)
    console.log("[v0] SceneDescriptionPanel starting analysis with provider:", selectedProvider)

    try {
      const result = await analyzeSceneAction(frame, selectedProvider)

      if (result.success && result.analysis) {
        console.log("[v0] Analysis successful:", result.analysis)
        setSceneDescription(result.analysis)
        onSceneAnalysisComplete?.(result.analysis)
      } else {
        console.error("[v0] Analysis failed:", result.error)
        alert(`Analysis failed: ${result.error}`)
      }
    } catch (error) {
      console.error("[v0] Analysis error:", error)
      alert("Failed to analyze scene")
    } finally {
      setIsAnalyzing(false)
    }
  }

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev)
      if (next.has(section)) {
        next.delete(section)
      } else {
        next.add(section)
      }
      return next
    })
  }

  const copyToClipboard = async (text: string, section: string) => {
    await navigator.clipboard.writeText(text)
    setCopiedSection(section)
    setTimeout(() => setCopiedSection(null), 2000)
    toast.success("Copied to clipboard")
  }

  const generateFullPrompt = () => {
    if (!sceneDescription) return ""

    return `SCENE ANALYSIS FOR 3D RECONSTRUCTION

## Context
${sceneDescription.prompts.sceneContext}

## Detected Objects
${sceneDescription.prompts.objectDescriptions}

## Spatial Layout
${sceneDescription.prompts.spatialLayout}

## Depth Estimation
${sceneDescription.prompts.depthEstimation}

## Lighting
${sceneDescription.prompts.lightingDescription}

## Camera
${sceneDescription.prompts.cameraParameters}

## 3D Reconstruction Instructions
Generate a 3D point cloud/depth map with the following considerations:
1. Place objects at their estimated depth positions
2. Maintain relative spatial relationships (left/center/right)
3. Apply depth-based scaling (farther objects appear smaller)
4. Use lighting information for shading
5. Consider occlusion based on object overlap`
  }

  const handleUseForGeneration = () => {
    const fullPrompt = generateFullPrompt()
    if (onSceneAnalysisComplete) {
      onSceneAnalysisComplete(fullPrompt)
    }
    copyToClipboard(fullPrompt, "full")
  }

  const renderSection = (
    id: string,
    title: string,
    icon: React.ReactNode,
    content: React.ReactNode,
    badge?: string,
  ) => {
    const isExpanded = expandedSections.has(id)

    return (
      <Collapsible open={isExpanded} onOpenChange={() => toggleSection(id)}>
        <CollapsibleTrigger asChild>
          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg cursor-pointer hover:bg-muted transition-colors">
            <div className="flex items-center gap-2">
              {icon}
              <span className="font-medium text-sm">{title}</span>
              {badge && (
                <Badge variant="secondary" className="text-xs">
                  {badge}
                </Badge>
              )}
            </div>
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </div>
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">{content}</CollapsibleContent>
      </Collapsible>
    )
  }

  const renderEditablePromptSection = (
    id: string,
    title: string,
    icon: React.ReactNode,
    value: string,
    onChange: (value: string) => void,
  ) => {
    const isEditing = editingSection === id

    return (
      <div className="space-y-2 p-3 border border-border rounded-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {icon}
            <span className="font-medium text-sm">{title}</span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => setEditingSection(isEditing ? null : id)}
            >
              <Edit3 className="h-3 w-3" />
            </Button>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => copyToClipboard(value, id)}>
              {copiedSection === id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            </Button>
          </div>
        </div>
        {isEditing ? (
          <Textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="min-h-[100px] text-xs font-mono"
          />
        ) : (
          <p className="text-xs text-muted-foreground whitespace-pre-wrap">{value}</p>
        )}
      </div>
    )
  }

  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(["prompts"]))
  const [copiedSection, setCopiedSection] = useState<string | null>(null)
  const [editingSection, setEditingSection] = useState<string | null>(null)

  return (
    <div className="h-full flex flex-col bg-background">
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold flex items-center gap-2">
            <Layers className="h-4 w-4" />
            Scene Description
          </h3>
        </div>

        <div className="flex items-center gap-2 mb-3">
          <Select value={selectedProvider} onValueChange={setSelectedProvider}>
            <SelectTrigger className="flex-1 h-9 text-xs">
              <SelectValue placeholder="Select provider" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="v0-mock-testing">
                <span className="flex items-center gap-2">
                  <span className="text-purple-500">★</span> v0 MakeBelieve Testing
                </span>
              </SelectItem>
              {availableServices.map((service) => (
                <SelectItem key={service.id} value={service.id} disabled={!service.configured}>
                  <span className="flex items-center gap-2">
                    {service.configured ? (
                      <span className="text-green-500">✓</span>
                    ) : (
                      <span className="text-gray-400">○</span>
                    )}
                    {service.name}
                    {!service.configured && <span className="text-xs text-muted-foreground">(not configured)</span>}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={handleAnalyze} disabled={isAnalyzing || !frame}>
            {isAnalyzing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}
            Analyze Scene
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          {selectedProvider === "v0-mock-testing"
            ? "Using mock data for UI testing - no API key required."
            : availableServices.find((s) => s.id === selectedProvider)?.description ||
              "Select a configured API service for scene analysis."}
        </p>
      </div>

      <ScrollArea className="flex-1 p-4">
        {!sceneDescription ? (
          <div className="flex flex-col items-center justify-center h-[300px] text-center text-muted-foreground">
            <Eye className="h-12 w-12 mb-4 opacity-50" />
            <p className="text-sm">
              Click "Analyze Scene" to detect objects, faces, text, and generate 3D reconstruction prompts.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {renderSection(
              "objects",
              "Objects",
              <Box className="h-4 w-4" />,
              <div className="space-y-2">
                {sceneDescription.objects.map((obj, i) => (
                  <div key={obj.id} className="flex items-center justify-between p-2 bg-background rounded border">
                    <span className="text-sm">{obj.name}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        {Math.round(obj.confidence * 100)}%
                      </Badge>
                      <Badge variant="secondary" className="text-xs">
                        ~{obj.estimatedDepth.toFixed(1)}m
                      </Badge>
                    </div>
                  </div>
                ))}
                {sceneDescription.objects.length === 0 && (
                  <p className="text-xs text-muted-foreground">No objects detected</p>
                )}
              </div>,
              `${sceneDescription.objects.length}`,
            )}

            {renderSection(
              "labels",
              "Labels",
              <ImageIcon className="h-4 w-4" />,
              <div className="flex flex-wrap gap-1">
                {sceneDescription.labels.slice(0, 10).map((label, i) => (
                  <Badge key={i} variant="secondary" className="text-xs">
                    {label.description} ({Math.round(label.confidence * 100)}%)
                  </Badge>
                ))}
              </div>,
              `${sceneDescription.labels.length}`,
            )}

            {sceneDescription.faces.length > 0 &&
              renderSection(
                "faces",
                "Faces",
                <Users className="h-4 w-4" />,
                <div className="space-y-2">
                  {sceneDescription.faces.map((face, i) => (
                    <div key={face.id} className="p-2 bg-background rounded border text-xs">
                      <p>Person {i + 1}</p>
                      <p className="text-muted-foreground">
                        Emotions: Joy ({face.emotions.joy}), Surprise ({face.emotions.surprise})
                      </p>
                    </div>
                  ))}
                </div>,
                `${sceneDescription.faces.length}`,
              )}

            {sceneDescription.textAnnotations.length > 0 &&
              renderSection(
                "text",
                "Text (OCR)",
                <Type className="h-4 w-4" />,
                <div className="space-y-1">
                  {sceneDescription.textAnnotations.slice(0, 5).map((text, i) => (
                    <p key={i} className="text-xs p-2 bg-background rounded border">
                      "{text.text}"
                    </p>
                  ))}
                </div>,
                `${sceneDescription.textAnnotations.length}`,
              )}

            {sceneDescription.logos.length > 0 &&
              renderSection(
                "logos",
                "Logos",
                <ImageIcon className="h-4 w-4" />,
                <div className="flex flex-wrap gap-1">
                  {sceneDescription.logos.map((logo, i) => (
                    <Badge key={i} variant="outline" className="text-xs">
                      {logo.description}
                    </Badge>
                  ))}
                </div>,
                `${sceneDescription.logos.length}`,
              )}

            {renderSection(
              "colors",
              "Dominant Colors",
              <Palette className="h-4 w-4" />,
              <div className="flex gap-2">
                {sceneDescription.dominantColors.map((color, i) => (
                  <div
                    key={i}
                    className="w-8 h-8 rounded border"
                    style={{
                      backgroundColor: `rgb(${color.color.red}, ${color.color.green}, ${color.color.blue})`,
                    }}
                    title={`RGB(${color.color.red}, ${color.color.green}, ${color.color.blue})`}
                  />
                ))}
              </div>,
            )}

            <div className="pt-4 border-t">
              <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                <Move3d className="h-4 w-4" />
                3D Reconstruction Prompts
              </h4>
              <p className="text-xs text-muted-foreground mb-3">
                Edit these sections to refine the prompt for depth map/point cloud generation.
              </p>

              <div className="space-y-3">
                {sceneDescription && (
                  <>
                    {renderEditablePromptSection(
                      "context",
                      "Scene Context",
                      <Eye className="h-3 w-3" />,
                      sceneDescription.prompts.sceneContext,
                      (v) =>
                        setSceneDescription((prev) =>
                          prev ? { ...prev, prompts: { ...prev.prompts, sceneContext: v } } : null,
                        ),
                    )}

                    {renderEditablePromptSection(
                      "objects-prompt",
                      "Object Descriptions",
                      <Box className="h-3 w-3" />,
                      sceneDescription.prompts.objectDescriptions,
                      (v) =>
                        setSceneDescription((prev) =>
                          prev ? { ...prev, prompts: { ...prev.prompts, objectDescriptions: v } } : null,
                        ),
                    )}

                    {renderEditablePromptSection(
                      "spatial",
                      "Spatial Layout",
                      <Layers className="h-3 w-3" />,
                      sceneDescription.prompts.spatialLayout,
                      (v) =>
                        setSceneDescription((prev) =>
                          prev ? { ...prev, prompts: { ...prev.prompts, spatialLayout: v } } : null,
                        ),
                    )}

                    {renderEditablePromptSection(
                      "depth",
                      "Depth Estimation",
                      <Move3d className="h-3 w-3" />,
                      sceneDescription.prompts.depthEstimation,
                      (v) =>
                        setSceneDescription((prev) =>
                          prev ? { ...prev, prompts: { ...prev.prompts, depthEstimation: v } } : null,
                        ),
                    )}

                    {renderEditablePromptSection(
                      "lighting",
                      "Lighting",
                      <Sun className="h-3 w-3" />,
                      sceneDescription.prompts.lightingDescription,
                      (v) =>
                        setSceneDescription((prev) =>
                          prev ? { ...prev, prompts: { ...prev.prompts, lightingDescription: v } } : null,
                        ),
                    )}

                    {renderEditablePromptSection(
                      "camera",
                      "Camera Parameters",
                      <Camera className="h-3 w-3" />,
                      sceneDescription.prompts.cameraParameters,
                      (v) =>
                        setSceneDescription((prev) =>
                          prev ? { ...prev, prompts: { ...prev.prompts, cameraParameters: v } } : null,
                        ),
                    )}
                  </>
                )}
              </div>

              {sceneDescription && (
                <div className="mt-4 flex gap-2">
                  <Button className="flex-1" onClick={handleUseForGeneration}>
                    <Copy className="h-4 w-4 mr-2" />
                    Copy Full Prompt for 3D Generation
                  </Button>
                  <Button variant="outline" onClick={handleAnalyze} disabled={isAnalyzing}>
                    <RefreshCw className={cn("h-4 w-4", isAnalyzing && "animate-spin")} />
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </ScrollArea>
    </div>
  )
}
