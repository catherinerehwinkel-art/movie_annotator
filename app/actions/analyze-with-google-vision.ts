"use server"

import { getGCPServiceKey } from "@/lib/gcp-api-config"

export async function analyzeWithGoogleVision(videoDataUrl: string, apiKey?: string) {
  try {
    console.log("[v0] Starting Google Video Intelligence analysis...")

    const key = apiKey || getGCPServiceKey("video-intelligence")

    if (!key) {
      console.error("[v0] GOOGLE_CLOUD_API_KEY not found")
      return {
        success: false,
        error: "Google Cloud API key not configured. Please add it in API Keys settings.",
      }
    }

    // Convert data URL to base64 content
    const base64Content = videoDataUrl.split(",")[1] || videoDataUrl

    console.log("[v0] Sending request to Google Video Intelligence API...")

    // Call Google Video Intelligence API
    const response = await fetch(`https://videointelligence.googleapis.com/v1/videos:annotate?key=${key}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputContent: base64Content,
        features: ["LABEL_DETECTION", "SHOT_CHANGE_DETECTION", "OBJECT_TRACKING"],
        videoContext: {
          labelDetectionConfig: {
            labelDetectionMode: "SHOT_AND_FRAME_MODE",
          },
        },
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error("[v0] Google API error:", errorText)
      throw new Error(`Google API request failed: ${response.status} ${response.statusText}`)
    }

    const operation = await response.json()
    console.log("[v0] Received operation:", operation.name)

    // Poll for operation completion
    const result = await pollOperation(operation.name, key)

    console.log("[v0] Analysis complete")
    return {
      success: true,
      result,
    }
  } catch (error) {
    console.error("[v0] Google Vision analysis error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to analyze with Google Vision",
    }
  }
}

async function pollOperation(operationName: string, apiKey: string, maxAttempts = 30): Promise<any> {
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((resolve) => setTimeout(resolve, 2000)) // Wait 2 seconds

    const response = await fetch(`https://videointelligence.googleapis.com/v1/${operationName}?key=${apiKey}`)

    if (!response.ok) {
      throw new Error(`Failed to poll operation: ${response.statusText}`)
    }

    const operation = await response.json()

    if (operation.done) {
      if (operation.error) {
        throw new Error(`Operation failed: ${JSON.stringify(operation.error)}`)
      }
      return operation.response
    }

    console.log(`[v0] Polling attempt ${i + 1}/${maxAttempts}...`)
  }

  throw new Error("Operation timed out")
}

export async function analyzeSingleFrame(imageDataUrl: string, apiKey?: string) {
  try {
    console.log("[v0] Starting Google Vision API (single image) analysis...")

    console.log(`[v0] API key provided: ${!!apiKey}`)
    console.log(`[v0] API key starts with: ${apiKey?.substring(0, 10)}...`)
    console.log(`[v0] Env key present: ${!!getGCPServiceKey("cloud-vision")}`)

    const key = apiKey || getGCPServiceKey("cloud-vision")

    console.log(`[v0] Using key that starts with: ${key?.substring(0, 10)}...`)

    if (!key) {
      return {
        success: false,
        error: "Google Cloud API key not configured. Please add it in API Keys settings.",
      }
    }

    const base64Image = imageDataUrl.split(",")[1] || imageDataUrl

    // Use Google Cloud Vision API for single image analysis
    const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${key}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [
          {
            image: {
              content: base64Image,
            },
            features: [
              { type: "LABEL_DETECTION", maxResults: 10 },
              { type: "OBJECT_LOCALIZATION", maxResults: 10 },
              { type: "IMAGE_PROPERTIES" },
            ],
          },
        ],
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error("[v0] Google Vision API error:", errorText)

      try {
        const errorData = JSON.parse(errorText)
        const errorMessage = errorData.error?.message || ""

        // Check for API not enabled error
        if (response.status === 403 && errorMessage.includes("has not been used in project")) {
          const activationUrl = errorData.error?.details?.find((d: any) => d.metadata?.activationUrl)?.metadata
            ?.activationUrl

          return {
            success: false,
            error: `Cloud Vision API is not enabled. Please enable it in Google Cloud Console: ${activationUrl || "https://console.cloud.google.com/apis/library/vision.googleapis.com"}`,
          }
        }

        // Check for invalid API key
        if (response.status === 400 && errorMessage.includes("API key")) {
          return {
            success: false,
            error: "Invalid API key. Please check your Google Cloud API key in API Keys settings.",
          }
        }

        // Check for billing issues
        if (response.status === 403 && errorMessage.includes("billing")) {
          return {
            success: false,
            error: "Billing is not enabled for this project. Please enable billing in Google Cloud Console.",
          }
        }

        return {
          success: false,
          error: `Google Vision API error (${response.status}): ${errorMessage}`,
        }
      } catch {
        throw new Error(`Google Vision API failed: ${response.status}`)
      }
    }

    const data = await response.json()
    const result = data.responses[0]

    // Convert Google Vision format to our SceneAnalysis format
    const analysis = convertGoogleVisionToSceneAnalysis(result)

    console.log("[v0] Single frame analysis complete")
    return {
      success: true,
      analysis,
    }
  } catch (error) {
    console.error("[v0] Google Vision single frame error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to analyze frame",
    }
  }
}

function convertGoogleVisionToSceneAnalysis(googleResult: any): any {
  const labels = googleResult.labelAnnotations || []
  const objects = googleResult.localizedObjectAnnotations || []
  const colors = googleResult.imagePropertiesAnnotation?.dominantColors?.colors || []

  const avgBrightness =
    colors.reduce((sum: number, c: any) => {
      const rgb = c.color
      return sum + (rgb.red + rgb.green + rgb.blue) / 3
    }, 0) / colors.length

  const lighting = avgBrightness > 180 ? "high-key" : avgBrightness > 100 ? "natural" : "low-key"

  const spatialFeatures = objects.map((obj: any, index: number) => {
    const bounds = obj.boundingPoly.normalizedVertices
    const centerX = (bounds[0].x + bounds[2].x) / 2
    const centerY = (bounds[0].y + bounds[2].y) / 2
    const width = Math.abs(bounds[2].x - bounds[0].x)
    const height = Math.abs(bounds[2].y - bounds[0].y)

    const estimatedDepth = -5 - (1 - Math.min(width, height)) * 10
    const estimatedSize = 2 * Math.max(width, height)

    return {
      id: `spatial-${Date.now()}-${index}`,
      label: obj.name,
      position: {
        x: (centerX - 0.5) * 20,
        y: (0.5 - centerY) * 15,
        z: estimatedDepth,
      },
      size: {
        width: estimatedSize,
        height: estimatedSize,
        depth: estimatedSize * 0.5,
      },
      confidence: obj.score,
    }
  })

  const topLabels = labels.slice(0, 5).map((l: any) => l.description)
  const cinematography = `Scene contains: ${topLabels.join(", ")}. Detected ${objects.length} objects with spatial positioning.`

  return {
    cinematography,
    cameraAngle: "eye-level",
    depthRange: "5-15m",
    perspective: "Standard perspective with detected vanishing points",
    lighting,
    fovAttributes: {
      horizontalFOV: 60,
      verticalFOV: 45,
      groundPlane: 1.5,
      horizon: 0,
    },
    spatialFeatures,
  }
}
