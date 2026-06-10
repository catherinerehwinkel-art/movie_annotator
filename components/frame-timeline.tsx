"use client"

import { cn } from "@/lib/utils"
import type { VideoFrame, Annotation, CutPoint, Shot } from "@/lib/types"
import { Scissors } from "lucide-react"

interface FrameTimelineProps {
  frames: VideoFrame[]
  currentIndex: number
  onFrameSelect: (index: number) => void
  annotations: Annotation[]
  cutPoints?: CutPoint[]
  shots?: Shot[]
}

export function FrameTimeline({
  frames,
  currentIndex,
  onFrameSelect,
  annotations,
  cutPoints = [],
  shots = [],
}: FrameTimelineProps) {
  return (
    <div className="border-t border-border/50 bg-[#0f1419] px-6 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">Frame Timeline</h3>
        {cutPoints.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Scissors className="h-3 w-3" />
            <span>
              {cutPoints.length} cuts detected • {shots.length} shots
            </span>
          </div>
        )}
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {frames.map((frame, index) => {
          const frameAnnotations = annotations.filter((a) => a.frameId === frame.id)
          const isActive = index === currentIndex
          const isCutPoint = cutPoints.some((cut) => cut.frameIndex === index)
          const cutInfo = cutPoints.find((cut) => cut.frameIndex === index)
          const shotIndex = shots.findIndex((s) => index >= s.startFrame && index <= s.endFrame)
          const isFirstFrameOfShot = shots.some((s) => s.startFrame === index)

          return (
            <button
              key={frame.id}
              onClick={() => onFrameSelect(index)}
              className={cn(
                "group relative shrink-0 overflow-hidden rounded-lg border-2 transition-all",
                isActive ? "border-primary shadow-lg shadow-primary/20" : "border-border/50 hover:border-primary/50",
                isCutPoint && "ring-2 ring-red-500/50",
              )}
            >
              <img
                src={frame.thumbnailUrl || "/placeholder.svg"}
                alt={`Frame ${index + 1}`}
                className="h-24 w-36 object-cover"
              />

              {isCutPoint && (
                <div className="absolute left-2 top-2 flex items-center gap-1 rounded bg-red-500 px-2 py-1 text-xs font-medium text-white shadow-lg">
                  <Scissors className="h-3 w-3" />
                  {cutInfo?.pixelDifference != null ? `${cutInfo.pixelDifference.toFixed(0)}%` : "Cut"}
                </div>
              )}

              {isFirstFrameOfShot && !isCutPoint && (
                <div className="absolute left-2 top-2 rounded bg-green-500 px-2 py-1 text-xs font-medium text-white shadow-lg">
                  Shot {shotIndex + 1}
                </div>
              )}

              {frameAnnotations.length > 0 && (
                <div className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-blue-500 text-xs font-medium text-white">
                  {frameAnnotations.length}
                </div>
              )}

              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent px-2 py-1">
                <div className="text-xs font-medium text-white">Frame {index + 1}</div>
                <div className="text-xs text-white/70">{(frame.timestamp ?? 0).toFixed(2)}s</div>
              </div>

              {isActive && <div className="absolute inset-0 border-2 border-primary" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
