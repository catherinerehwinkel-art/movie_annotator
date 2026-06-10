"use client"

/**
 * Video processing utilities for frame extraction and cut detection
 */

export interface FrameExtractionResult {
  frames: Array<{
    timestamp: number
    canvas: HTMLCanvasElement
    imageData: ImageData
  }>
}

async function checkVideoCodecSupport(videoFile: File): Promise<{
  supported: boolean
  detectedCodec?: string
  recommendations: string[]
}> {
  const video = document.createElement("video")
  const canPlayType = video.canPlayType(videoFile.type)

  const recommendations: string[] = []

  if (canPlayType === "") {
    recommendations.push("Your browser doesn't support this video format")
    recommendations.push("Try converting to MP4 with H.264 codec (widely supported)")
    return { supported: false, recommendations }
  }

  if (canPlayType === "maybe") {
    recommendations.push("Video format may have limited support")
    recommendations.push("For best compatibility, use MP4 with H.264 codec")
  }

  return {
    supported: canPlayType !== "",
    detectedCodec: videoFile.type,
    recommendations,
  }
}

async function loadVideoWithFallbacks(video: HTMLVideoElement, objectUrl: string, fileName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let attempts = 0
    const maxAttempts = 2

    const tryLoad = () => {
      attempts++
      console.log(`[v0] Loading video attempt ${attempts}/${maxAttempts}`)

      // Reset video element for retry
      video.removeAttribute("src")
      video.load()

      // Configure video element
      video.src = objectUrl
      video.preload = "auto" // Changed from "metadata" to "auto" for better loading
      video.muted = true
      video.playsInline = true

      // Don't set crossOrigin for local blob URLs - this can cause issues
      // video.crossOrigin = "anonymous"

      const onLoadedData = () => {
        console.log("[v0] Video data loaded successfully")
        cleanup()
        resolve()
      }

      const onError = (e: Event) => {
        cleanup()
        const error = video.error

        console.error(`[v0] Video load attempt ${attempts} failed:`, {
          errorCode: error?.code,
          errorMessage: error?.message,
          fileName,
        })

        if (attempts < maxAttempts) {
          console.log("[v0] Retrying video load...")
          setTimeout(tryLoad, 500)
        } else {
          reject(createVideoError(error, fileName))
        }
      }

      const cleanup = () => {
        video.removeEventListener("loadeddata", onLoadedData)
        video.removeEventListener("error", onError)
      }

      video.addEventListener("loadeddata", onLoadedData)
      video.addEventListener("error", onError)
    }

    tryLoad()
  })
}

function createVideoError(error: MediaError | null, fileName: string): Error {
  let errorMessage = "Failed to load video"
  const troubleshooting: string[] = []

  if (error) {
    switch (error.code) {
      case MediaError.MEDIA_ERR_ABORTED:
        errorMessage = "Video loading was aborted"
        break
      case MediaError.MEDIA_ERR_NETWORK:
        errorMessage = "Network error while loading video"
        troubleshooting.push("Check your internet connection")
        break
      case MediaError.MEDIA_ERR_DECODE:
        errorMessage = "Video decode error"
        troubleshooting.push("The video codec may not be supported")
        troubleshooting.push("This can happen with H.265/HEVC videos even in Chrome on macOS")
        troubleshooting.push("")
        troubleshooting.push("Solutions:")
        troubleshooting.push("1. Convert to H.264 codec using FFmpeg:")
        troubleshooting.push("   ffmpeg -i input.mp4 -c:v libx264 -preset fast -crf 22 -c:a aac output.mp4")
        troubleshooting.push("")
        troubleshooting.push("2. Use HandBrake (free GUI tool):")
        troubleshooting.push("   - Open video, select 'H.264' under Video Codec")
        troubleshooting.push("")
        troubleshooting.push("3. Try Firefox browser (better codec support)")
        break
      case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
        errorMessage = "Video format not supported"
        troubleshooting.push("Try converting to MP4 with H.264 codec")
        break
    }
    if (error.message) {
      errorMessage += `: ${error.message}`
    }
  }

  const fullError =
    troubleshooting.length > 0 ? `${errorMessage}\n\nTroubleshooting:\n${troubleshooting.join("\n")}` : errorMessage

  return new Error(fullError)
}

/**
 * Extract frames from video at specified interval
 */
export async function extractFrames(videoFile: File, frameInterval = 0.5): Promise<FrameExtractionResult> {
  console.log("[v0] Starting video processing:", {
    fileName: videoFile.name,
    fileSize: `${(videoFile.size / 1024 / 1024).toFixed(2)}MB`,
    fileType: videoFile.type,
    browser: navigator.userAgent,
  })

  // Check codec support first
  const codecCheck = await checkVideoCodecSupport(videoFile)
  if (!codecCheck.supported) {
    console.error("[v0] Video codec not supported:", codecCheck)
    throw new Error(`Video codec not supported.\n\n` + codecCheck.recommendations.join("\n"))
  }

  if (codecCheck.recommendations.length > 0) {
    console.warn("[v0] Video compatibility warnings:", codecCheck.recommendations)
  }

  const video = document.createElement("video")
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d", { willReadFrequently: true })

  if (!ctx) {
    throw new Error("Failed to get canvas context")
  }

  const frames: FrameExtractionResult["frames"] = []
  const objectUrl = URL.createObjectURL(videoFile)

  try {
    await loadVideoWithFallbacks(video, objectUrl, videoFile.name)

    console.log("[v0] Video metadata loaded:", {
      duration: `${video.duration.toFixed(2)}s`,
      dimensions: `${video.videoWidth}x${video.videoHeight}`,
      readyState: video.readyState,
    })

    canvas.width = video.videoWidth
    canvas.height = video.videoHeight

    const duration = video.duration

    if (!duration || duration === Number.POSITIVE_INFINITY || isNaN(duration)) {
      throw new Error("Invalid video duration. Video may be corrupted or not fully uploaded.")
    }

    let currentTime = 0

    while (currentTime < duration) {
      await seekToTime(video, currentTime)

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)

      const frameCanvas = document.createElement("canvas")
      frameCanvas.width = canvas.width
      frameCanvas.height = canvas.height
      const frameCtx = frameCanvas.getContext("2d")
      frameCtx?.drawImage(canvas, 0, 0)

      frames.push({
        timestamp: currentTime,
        canvas: frameCanvas,
        imageData,
      })

      currentTime += frameInterval
    }

    console.log(`[v0] Extracted ${frames.length} frames from video`)
    return { frames }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function seekToTime(video: HTMLVideoElement, time: number, attempt = 1): Promise<void> {
  return new Promise((resolve) => {
    const maxAttempts = 2 // Reduced from 3
    const timeoutMs = 2000 // Reduced from 5000ms to 2000ms for faster processing

    const timeout = setTimeout(() => {
      cleanup()
      if (attempt < maxAttempts) {
        console.log(`[v0] Seek timeout at ${time}s, retrying (attempt ${attempt + 1}/${maxAttempts})`)
        // Try seeking to a slightly different time on retry
        const adjustedTime = time + attempt * 0.2
        seekToTime(video, Math.min(adjustedTime, video.duration - 0.1), attempt + 1).then(resolve)
      } else {
        // On final timeout, just resolve and continue - we'll use whatever frame we can get
        console.warn(`[v0] Seek timeout at ${time.toFixed(1)}s, skipping`)
        resolve()
      }
    }, timeoutMs)

    const onSeeked = () => {
      cleanup()
      resolve()
    }

    const onError = () => {
      cleanup()
      if (attempt < maxAttempts) {
        console.log(`[v0] Seek error at ${time}s, retrying (attempt ${attempt + 1}/${maxAttempts})`)
        setTimeout(() => {
          seekToTime(video, time, attempt + 1).then(resolve)
        }, 100) // Reduced retry delay from 200ms to 100ms
      } else {
        // On final error, resolve anyway to continue processing
        console.warn(`[v0] Seek failed at ${time.toFixed(1)}s, skipping`)
        resolve()
      }
    }

    const cleanup = () => {
      clearTimeout(timeout)
      video.removeEventListener("seeked", onSeeked)
      video.removeEventListener("error", onError)
    }

    video.addEventListener("seeked", onSeeked)
    video.addEventListener("error", onError)

    // Use requestAnimationFrame to ensure DOM is ready
    requestAnimationFrame(() => {
      try {
        video.currentTime = time
      } catch (err) {
        cleanup()
        if (attempt < maxAttempts) {
          setTimeout(() => {
            seekToTime(video, time, attempt + 1).then(resolve)
          }, 100)
        } else {
          resolve() // Continue anyway
        }
      }
    })
  })
}

/**
 * Calculate pixel difference between two frames
 * Returns percentage (0-100) of pixels that changed
 */
export function calculatePixelDifference(
  imageData1: ImageData,
  imageData2: ImageData,
  threshold = 30, // Threshold for considering a pixel "different"
): number {
  const data1 = imageData1.data
  const data2 = imageData2.data

  if (data1.length !== data2.length) {
    throw new Error("ImageData dimensions must match")
  }

  let differentPixels = 0
  const totalPixels = data1.length / 4 // Each pixel has 4 values (RGBA)

  for (let i = 0; i < data1.length; i += 4) {
    const r1 = data1[i]
    const g1 = data1[i + 1]
    const b1 = data1[i + 2]

    const r2 = data2[i]
    const g2 = data2[i + 1]
    const b2 = data2[i + 2]

    // Calculate euclidean distance in RGB space
    const diff = Math.sqrt(Math.pow(r2 - r1, 2) + Math.pow(g2 - g1, 2) + Math.pow(b2 - b1, 2))

    if (diff > threshold) {
      differentPixels++
    }
  }

  return (differentPixels / totalPixels) * 100
}

/**
 * Detect cut points in video based on pixel differences
 */
export function detectCutPoints(
  frames: FrameExtractionResult["frames"],
  cutThreshold = 30, // Percentage of pixels that must change to consider it a cut
): Array<{
  frameIndex: number
  timestamp: number
  pixelDifference: number
}> {
  const cutPoints: Array<{
    frameIndex: number
    timestamp: number
    pixelDifference: number
  }> = []

  console.log(`[v0] Analyzing ${frames.length} frames for cut detection...`)

  for (let i = 1; i < frames.length; i++) {
    const prevFrame = frames[i - 1]
    const currentFrame = frames[i]

    const difference = calculatePixelDifference(prevFrame.imageData, currentFrame.imageData)

    if (difference >= cutThreshold) {
      cutPoints.push({
        frameIndex: i,
        timestamp: currentFrame.timestamp,
        pixelDifference: difference,
      })
      console.log(
        `[v0] Cut detected at frame ${i} (${currentFrame.timestamp.toFixed(2)}s) - ${difference.toFixed(1)}% difference`,
      )
    }
  }

  console.log(`[v0] Detected ${cutPoints.length} cut points`)
  return cutPoints
}

/**
 * Group frames into shots based on cut points
 */
export function groupIntoShots(
  frames: FrameExtractionResult["frames"],
  cutPoints: Array<{ frameIndex: number; timestamp: number }>,
) {
  const shots: Array<{
    id: string
    startFrame: number
    endFrame: number
    startTime: number
    endTime: number
    frameCount: number
  }> = []

  let shotStart = 0

  cutPoints.forEach((cutPoint, index) => {
    shots.push({
      id: `shot-${index + 1}`,
      startFrame: shotStart,
      endFrame: cutPoint.frameIndex - 1,
      startTime: frames[shotStart].timestamp,
      endTime: frames[cutPoint.frameIndex - 1].timestamp,
      frameCount: cutPoint.frameIndex - shotStart,
    })
    shotStart = cutPoint.frameIndex
  })

  // Add final shot
  if (shotStart < frames.length) {
    shots.push({
      id: `shot-${shots.length + 1}`,
      startFrame: shotStart,
      endFrame: frames.length - 1,
      startTime: frames[shotStart].timestamp,
      endTime: frames[frames.length - 1].timestamp,
      frameCount: frames.length - shotStart,
    })
  }

  console.log(`[v0] Grouped into ${shots.length} shots`)
  return shots
}
