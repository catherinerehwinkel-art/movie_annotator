"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Sparkles, X, Loader2, Box, Camera } from "lucide-react"
import type { VideoFrame, SceneAnalysis } from "@/lib/types"
import { analyzeScene } from "@/app/actions/analyze-scene"
import { analyzeSingleFrame } from "@/app/actions/analyze-with-google-vision"

interface SceneAnalysisPanelProps {
  frame: VideoFrame
  onClose: () => void
  onAnalysisComplete?: (analysis: SceneAnalysis) => void
}

export function SceneAnalysisPanel({ frame, onClose, onAnalysisComplete }: SceneAnalysisPanelProps) {
  const [analysis, setAnalysis] = useState<SceneAnalysis | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [analysisMethod, setAnalysisMethod] = useState<"gpt4o" | "google">("google")
  const [googleApiKey, setGoogleApiKey] = useState<string | null>(null)

  useEffect(() => {
    const savedKeys = localStorage.getItem("analysis-api-keys")
    if (savedKeys) {
      try {
        const parsed = JSON.parse(savedKeys)
        const key = parsed["google-video-intelligence"] || parsed["googleVideoIntelligence"]
        if (key) {
          setGoogleApiKey(key)
        }
      } catch (e) {
        console.error("[v0] Failed to parse saved API keys:", e)
      }
    }
  }, [])

  const generateAnalysis = async () => {
    setIsLoading(true)
    setError(null)

    try {
      let result
      if (analysisMethod === "google") {
        if (!googleApiKey) {
          setError("Google Cloud API key not configured. Please add it in API Keys settings.")
          setIsLoading(false)
          return
        }
        result = await analyzeSingleFrame(frame.imageUrl, googleApiKey)
      } else {
        result = await analyzeScene(frame.imageUrl)
      }

      if (result.success && result.analysis) {
        setAnalysis(result.analysis)
        onAnalysisComplete?.(result.analysis)
      } else {
        setError(result.error || "Failed to analyze scene")
      }
    } catch (err) {
      console.error("[v0] Analysis error:", err)
      setError("An error occurred during analysis")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="w-96 border-l border-border/50 bg-[#0f1419] p-6 overflow-y-auto">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Sparkles className="h-4 w-4 text-primary-foreground" />
            </div>
            <h2 className="text-sm font-semibold text-foreground">Scene Analysis</h2>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="mb-4 rounded-lg border border-border/50 bg-background/50 p-3">
        <div className="mb-2 text-xs font-medium text-muted-foreground">Analysis Method</div>
        <div className="flex gap-2">
          <Button
            variant={analysisMethod === "google" ? "default" : "outline"}
            size="sm"
            onClick={() => setAnalysisMethod("google")}
            className="flex-1 text-xs"
          >
            Google Vision
          </Button>
          <Button
            variant={analysisMethod === "gpt4o" ? "default" : "outline"}
            size="sm"
            onClick={() => setAnalysisMethod("gpt4o")}
            className="flex-1 text-xs"
          >
            GPT-4o
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {analysisMethod === "google"
            ? "Uses Google Cloud Vision API for object detection and labeling"
            : "Uses GPT-4o Vision for semantic understanding"}
        </p>
      </div>

      <Button className="mb-4 w-full" onClick={generateAnalysis} disabled={isLoading}>
        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
        Analyze Frame
      </Button>

      {analysisMethod === "google" && !googleApiKey && !isLoading && !error && (
        <div className="mb-4 rounded-lg border border-yellow-500/50 bg-yellow-950/30 p-3">
          <p className="text-xs text-yellow-400">
            Google Cloud API key not configured. Please add it in API Keys settings.
          </p>
        </div>
      )}

      {isLoading && (
        <div className="flex h-64 items-center justify-center">
          <div className="text-center">
            <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">
              {analysisMethod === "google"
                ? "Analyzing with Google Vision API..."
                : "Analyzing cinematography and spatial features..."}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-500/50 bg-red-950/30 p-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {analysis && !isLoading && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border/50 bg-background/50 p-4">
            <div className="mb-2 flex items-center gap-2">
              <Camera className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">Cinematography</h3>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">{analysis.cinematography}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border/50 bg-background/50 p-3">
              <div className="text-xs text-muted-foreground">Camera Angle</div>
              <div className="mt-1 text-sm font-medium text-foreground">{analysis.cameraAngle}</div>
            </div>
            <div className="rounded-lg border border-border/50 bg-background/50 p-3">
              <div className="text-xs text-muted-foreground">Depth Range</div>
              <div className="mt-1 text-sm font-medium text-foreground">{analysis.depthRange}</div>
            </div>
            <div className="rounded-lg border border-border/50 bg-background/50 p-3">
              <div className="text-xs text-muted-foreground">Lighting</div>
              <div className="mt-1 text-sm font-medium text-foreground">{analysis.lighting}</div>
            </div>
            <div className="rounded-lg border border-border/50 bg-background/50 p-3">
              <div className="text-xs text-muted-foreground">Horizon</div>
              <div className="mt-1 text-sm font-medium text-foreground">{analysis.fovAttributes.horizon}m</div>
            </div>
          </div>

          <div className="rounded-lg border border-border/50 bg-background/50 p-4">
            <div className="text-xs text-muted-foreground">Perspective Analysis</div>
            <p className="mt-2 text-sm leading-relaxed text-foreground">{analysis.perspective}</p>
          </div>

          <div className="rounded-lg border border-cyan-500/50 bg-cyan-950/20 p-4">
            <h3 className="mb-3 text-sm font-semibold text-cyan-300">Field of View</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-cyan-200">Horizontal FOV:</span>
                <span className="font-mono text-cyan-100">{analysis.fovAttributes.horizontalFOV}°</span>
              </div>
              <div className="flex justify-between">
                <span className="text-cyan-200">Vertical FOV:</span>
                <span className="font-mono text-cyan-100">{analysis.fovAttributes.verticalFOV}°</span>
              </div>
              <div className="flex justify-between">
                <span className="text-cyan-200">Ground Plane:</span>
                <span className="font-mono text-cyan-100">{analysis.fovAttributes.groundPlane}m</span>
              </div>
            </div>
          </div>

          {analysis.spatialFeatures && analysis.spatialFeatures.length > 0 && (
            <div className="rounded-lg border border-purple-500/50 bg-purple-950/20 p-4">
              <div className="mb-3 flex items-center gap-2">
                <Box className="h-4 w-4 text-purple-300" />
                <h3 className="text-sm font-semibold text-purple-300">
                  Spatial Features ({analysis.spatialFeatures.length})
                </h3>
              </div>
              <div className="space-y-3">
                {analysis.spatialFeatures.map((feature) => (
                  <div key={feature.id} className="rounded border border-purple-500/30 bg-purple-950/30 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-purple-100">{feature.label}</span>
                      <span className="text-xs text-purple-300">{Math.round(feature.confidence * 100)}% conf.</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-purple-300">Position:</span>
                        <div className="font-mono text-purple-200">
                          x:{feature.position.x.toFixed(1)}m y:{feature.position.y.toFixed(1)}m z:
                          {feature.position.z.toFixed(1)}m
                        </div>
                      </div>
                      <div>
                        <span className="text-purple-300">Size:</span>
                        <div className="font-mono text-purple-200">
                          {feature.size.width.toFixed(1)} × {feature.size.height.toFixed(1)} ×{" "}
                          {feature.size.depth.toFixed(1)}m
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-lg border border-green-500/50 bg-green-950/20 p-3 text-xs text-green-300">
            <strong>Note:</strong> Spatial features will be rendered as 3D box geometry in the 3D view. Switch to 3D
            mode to see the inferred spatial structure.
          </div>
        </div>
      )}
    </div>
  )
}
