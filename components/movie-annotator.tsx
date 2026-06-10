"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Upload, Loader2, ImageIcon, Save } from "lucide-react"
import { VideoViewer } from "./video-viewer"
import { ProjectSelector } from "./project-selector"
import type { VideoFrame, Annotation, CutPoint, Shot, SceneAnalysis } from "@/lib/types"
import { extractFrames, detectCutPoints, groupIntoShots } from "@/lib/video-processor"
import { createProject, saveProjectAnnotations, saveProjectFrameAnalysis, type Project } from "@/lib/project-storage"

export default function MovieAnnotator() {
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [frames, setFrames] = useState<VideoFrame[]>([])
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [cutPoints, setCutPoints] = useState<CutPoint[]>([])
  const [shots, setShots] = useState<Shot[]>([])
  const [frameAnalyses, setFrameAnalyses] = useState<Record<string, SceneAnalysis>>({})
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingStatus, setProcessingStatus] = useState<string>("")

  const [currentProject, setCurrentProject] = useState<Project | null>(null)
  const [isReadOnlyProject, setIsReadOnlyProject] = useState(false)
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [projectName, setProjectName] = useState("")
  const [pendingSourceType, setPendingSourceType] = useState<"video" | "images">("video")

  useEffect(() => {
    if (currentProject && annotations.length > 0 && !isReadOnlyProject) {
      saveProjectAnnotations(currentProject.id, annotations)
    }
  }, [annotations, currentProject, isReadOnlyProject])

  const handleLoadProject = (project: Project, isReadOnly = false) => {
    setCurrentProject(project)
    setIsReadOnlyProject(isReadOnly)
    setFrames(project.frames)
    setAnnotations(project.annotations)
    setCutPoints(project.cutPoints)
    setShots(project.shots)
    setFrameAnalyses(project.frameAnalyses || {})
    setVideoUrl(project.sourceType === "video" ? "loaded" : "images")
    console.log(
      "[v0] Loaded project:",
      project.name,
      "with",
      project.totalFrames,
      "frames",
      Object.keys(project.frameAnalyses || {}).length,
      "frame analyses",
      isReadOnly ? "(read-only)" : "",
    )
  }

  const handleFrameAnalysisComplete = (frameId: string, analysis: SceneAnalysis) => {
    setFrameAnalyses((prev) => ({
      ...prev,
      [frameId]: analysis,
    }))
    if (currentProject && !isReadOnlyProject) {
      saveProjectFrameAnalysis(currentProject.id, frameId, analysis)
    }
  }

  const handleCreateProject = () => {
    if (!projectName.trim()) return

    const project = createProject(
      projectName.trim(),
      pendingSourceType,
      frames,
      cutPoints,
      shots,
      annotations,
      frameAnalyses,
    )

    setCurrentProject(project)
    setShowSaveDialog(false)
    setProjectName("")
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    setIsProcessing(true)
    setProcessingStatus("Loading images...")

    try {
      const videoFrames: VideoFrame[] = []

      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        if (!file.type.startsWith("image/")) continue

        setProcessingStatus(`Processing image ${i + 1} of ${files.length}...`)

        const imageUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = reject
          reader.readAsDataURL(file)
        })

        videoFrames.push({
          id: `frame-${i}`,
          timestamp: i,
          thumbnailUrl: imageUrl,
          imageUrl: imageUrl,
        })
      }

      if (videoFrames.length === 0) {
        alert("No valid images found")
        return
      }

      const newShots: Shot[] = [
        {
          id: "shot-0",
          startFrame: 0,
          endFrame: videoFrames.length - 1,
          startTime: 0,
          endTime: videoFrames.length - 1,
          frames: videoFrames,
        },
      ]

      setFrames(videoFrames)
      setVideoUrl("images")
      setCutPoints([])
      setShots(newShots)

      setPendingSourceType("images")
      setProjectName(`Image Set - ${new Date().toLocaleDateString()}`)
      setShowSaveDialog(true)

      console.log(`[v0] Image processing complete: ${videoFrames.length} images loaded`)
      setProcessingStatus("")
    } catch (error) {
      console.error("[v0] Image processing error:", error)
      alert("Failed to process images")
    } finally {
      setIsProcessing(false)
    }
  }

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("video/")) {
      console.error("[v0] Invalid file type:", file.type)
      alert("Please upload a valid video file")
      return
    }

    const fileSizeMB = file.size / 1024 / 1024
    if (fileSizeMB > 100) {
      console.warn("[v0] Large video file detected:", `${fileSizeMB.toFixed(2)}MB`)
      if (!confirm(`This video is ${fileSizeMB.toFixed(0)}MB. Processing may take a while. Continue?`)) {
        return
      }
    }

    setIsProcessing(true)
    setProcessingStatus("Loading video...")

    try {
      const url = URL.createObjectURL(file)
      setVideoUrl(url)

      setProcessingStatus("Extracting frames...")
      const { frames: extractedFrames } = await extractFrames(file, 0.5)

      setProcessingStatus("Analyzing cuts...")
      const detectedCuts = detectCutPoints(extractedFrames, 30)

      setProcessingStatus("Grouping shots...")
      const detectedShots = groupIntoShots(extractedFrames, detectedCuts)

      setProcessingStatus("Processing frames...")
      const videoFrames: VideoFrame[] = await Promise.all(
        extractedFrames.map(async (frame, index) => {
          const thumbnailUrl = frame.canvas.toDataURL("image/jpeg", 0.3)
          const imageUrl = frame.canvas.toDataURL("image/jpeg", 0.8)

          return {
            id: `frame-${index}`,
            timestamp: frame.timestamp,
            thumbnailUrl,
            imageUrl,
          }
        }),
      )

      const processedCutPoints: CutPoint[] = detectedCuts.map((cut) => ({
        frameIndex: cut.frameIndex,
        timestamp: cut.timestamp,
        pixelDifference: cut.pixelDifference,
      }))

      const processedShots: Shot[] = detectedShots.map((shot) => ({
        id: shot.id,
        startFrame: shot.startFrame,
        endFrame: shot.endFrame,
        startTime: shot.startTime,
        endTime: shot.endTime,
        frames: videoFrames.slice(shot.startFrame, shot.endFrame + 1),
      }))

      setFrames(videoFrames)
      setCutPoints(processedCutPoints)
      setShots(processedShots)

      const fileName = file.name.replace(/\.[^/.]+$/, "") // Remove extension
      setPendingSourceType("video")
      setProjectName(fileName || `Video - ${new Date().toLocaleDateString()}`)
      setShowSaveDialog(true)

      console.log(
        `[v0] Video processing complete: ${videoFrames.length} frames, ${detectedCuts.length} cuts, ${detectedShots.length} shots`,
      )
      setProcessingStatus("")
    } catch (error) {
      console.error("[v0] Video processing error:", error)
      const errorMessage = error instanceof Error ? error.message : "Unknown error"
      setProcessingStatus("")

      const formattedError = errorMessage.split("\n").slice(0, 8).join("\n")
      alert(
        `Failed to process video:\n\n${formattedError}\n\n${errorMessage.split("\n").length > 8 ? "...(see console for full details)" : ""}`,
      )

      setVideoUrl(null)
      setFrames([])
    } finally {
      setIsProcessing(false)
    }
  }

  const handleNewVideo = () => {
    if (currentProject && annotations.length > 0 && !isReadOnlyProject) {
      // Auto-save before closing
      saveProjectAnnotations(currentProject.id, annotations)
    }

    setCurrentProject(null)
    setIsReadOnlyProject(false)
    setVideoUrl(null)
    setFrames([])
    setAnnotations([])
    setCutPoints([])
    setShots([])
    setFrameAnalyses({})
  }

  if (isProcessing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <Loader2 className="mx-auto mb-4 h-12 w-12 animate-spin text-primary" />
          <h2 className="mb-2 text-xl font-semibold text-foreground">Processing</h2>
          <p className="text-sm text-muted-foreground">{processingStatus}</p>
        </div>
      </div>
    )
  }

  if (!videoUrl) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center max-w-md w-full px-4">
          <div className="mb-6 flex items-center justify-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-primary-foreground">
                <path d="M8 5L16 12L8 19V5Z" fill="currentColor" />
              </svg>
            </div>
            <div className="text-left">
              <h1 className="text-2xl font-semibold text-foreground">Movie Annotator</h1>
              <p className="text-sm text-muted-foreground">Extract key frames and add annotations</p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <label htmlFor="video-upload">
              <Button className="cursor-pointer w-full" asChild>
                <span>
                  <Upload className="mr-2 h-4 w-4" />
                  Upload Video
                </span>
              </Button>
            </label>
            <input id="video-upload" type="file" accept="video/*" className="hidden" onChange={handleVideoUpload} />

            <div className="text-xs text-muted-foreground">or</div>

            <label htmlFor="image-upload">
              <Button variant="outline" className="cursor-pointer w-full bg-transparent" asChild>
                <span>
                  <ImageIcon className="mr-2 h-4 w-4" />
                  Upload Images
                </span>
              </Button>
            </label>
            <input
              id="image-upload"
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleImageUpload}
            />

            <p className="mt-2 text-xs text-muted-foreground max-w-xs mx-auto">
              Tip: If your video has codec issues (H.265/HEVC), try uploading screenshots or frames as images instead.
            </p>
          </div>

          <ProjectSelector onLoadProject={handleLoadProject} />
        </div>
      </div>
    )
  }

  return (
    <>
      <VideoViewer
        frames={frames}
        annotations={annotations}
        onAnnotationsChange={setAnnotations}
        cutPoints={cutPoints}
        shots={shots}
        onNewVideo={handleNewVideo}
        currentProject={currentProject}
        onFrameAnalysisComplete={handleFrameAnalysisComplete}
        isReadOnly={isReadOnlyProject}
        initialFrameAnalyses={frameAnalyses}
      />

      <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Save className="h-5 w-5 text-primary" />
              Save Project
            </DialogTitle>
            <DialogDescription>
              Give your project a name to save it for later. You can access saved projects from the home screen.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Enter project name..."
            onKeyDown={(e) => e.key === "Enter" && handleCreateProject()}
            autoFocus
          />
          <div className="text-xs text-muted-foreground">
            {frames.length} frames | {pendingSourceType === "video" ? "Video" : "Images"}
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setShowSaveDialog(false)
                setCurrentProject(null)
              }}
            >
              Skip
            </Button>
            <Button onClick={handleCreateProject} disabled={!projectName.trim()}>
              <Save className="mr-2 h-4 w-4" />
              Save Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
