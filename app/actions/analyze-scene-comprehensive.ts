"use server"

import type {
  SceneDescription,
  DetectedObject,
  DetectedFace,
  DetectedText,
  DetectedLogo,
  DetectedLabel,
  DominantColor,
  BoundingBox,
  ScenePrompts,
} from "@/lib/types"

export async function analyzeSceneComprehensive(
  imageDataUrl: string,
  apiKey?: string,
): Promise<{
  success: boolean
  sceneDescription?: SceneDescription
  error?: string
}> {
  try {
    console.log("[v0] Starting comprehensive Google Vision analysis...")

    const key = apiKey || process.env.GOOGLE_CLOUD_API_KEY

    if (!key) {
      return {
        success: false,
        error: "Google Cloud API key not configured. Please add it in API Keys settings.",
      }
    }

    const base64Image = imageDataUrl.split(",")[1] || imageDataUrl

    // Call Google Cloud Vision API with ALL available features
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
              { type: "LABEL_DETECTION", maxResults: 20 },
              { type: "OBJECT_LOCALIZATION", maxResults: 20 },
              { type: "FACE_DETECTION", maxResults: 10 },
              { type: "TEXT_DETECTION", maxResults: 20 },
              { type: "LOGO_DETECTION", maxResults: 10 },
              { type: "IMAGE_PROPERTIES" },
              { type: "SAFE_SEARCH_DETECTION" },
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

        if (response.status === 403) {
          return {
            success: false,
            error: `API access denied: ${errorMessage}. Please check your API key and ensure Cloud Vision API is enabled.`,
          }
        }

        return {
          success: false,
          error: `Google Vision API error: ${errorMessage}`,
        }
      } catch {
        return {
          success: false,
          error: `Google Vision API failed with status ${response.status}`,
        }
      }
    }

    const data = await response.json()
    const result = data.responses[0]

    // Parse all detection results
    const sceneDescription = parseGoogleVisionResults(result)

    console.log("[v0] Comprehensive scene analysis complete")
    return {
      success: true,
      sceneDescription,
    }
  } catch (error) {
    console.error("[v0] Comprehensive analysis error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to analyze scene",
    }
  }
}

function parseGoogleVisionResults(result: any): SceneDescription {
  // Parse Objects
  const objects: DetectedObject[] = (result.localizedObjectAnnotations || []).map((obj: any, index: number) => {
    const vertices = obj.boundingPoly?.normalizedVertices || []
    const bounds = parseBoundingBox(vertices)

    // Estimate depth based on object size (larger = closer)
    const objectArea = bounds.width * bounds.height
    const estimatedDepth = Math.max(1, 10 - objectArea * 15)

    return {
      id: `obj-${index}`,
      name: obj.name,
      confidence: obj.score,
      boundingBox: bounds,
      estimatedDepth,
      estimatedSize: {
        width: bounds.width * 10,
        height: bounds.height * 10,
        depth: bounds.width * 5,
      },
    }
  })

  // Parse Labels
  const labels: DetectedLabel[] = (result.labelAnnotations || []).map((label: any) => ({
    description: label.description,
    confidence: label.score,
    topicality: label.topicality || 0,
  }))

  // Parse Faces
  const faces: DetectedFace[] = (result.faceAnnotations || []).map((face: any, index: number) => {
    const vertices = face.boundingPoly?.vertices || []

    return {
      id: `face-${index}`,
      boundingBox: parseBoundingBoxPixels(vertices),
      landmarks: (face.landmarks || []).map((lm: any) => ({
        type: lm.type,
        position: lm.position,
      })),
      emotions: {
        joy: face.joyLikelihood || "UNKNOWN",
        sorrow: face.sorrowLikelihood || "UNKNOWN",
        anger: face.angerLikelihood || "UNKNOWN",
        surprise: face.surpriseLikelihood || "UNKNOWN",
      },
      headPose: {
        roll: face.rollAngle || 0,
        pan: face.panAngle || 0,
        tilt: face.tiltAngle || 0,
      },
    }
  })

  // Parse Text
  const textAnnotations: DetectedText[] = (result.textAnnotations || []).slice(1).map((text: any, index: number) => {
    const vertices = text.boundingPoly?.vertices || []

    return {
      text: text.description,
      boundingBox: parseBoundingBoxPixels(vertices),
      confidence: 0.9, // Google doesn't provide confidence for text
    }
  })

  // Parse Logos
  const logos: DetectedLogo[] = (result.logoAnnotations || []).map((logo: any) => {
    const vertices = logo.boundingPoly?.vertices || []

    return {
      description: logo.description,
      confidence: logo.score,
      boundingBox: parseBoundingBoxPixels(vertices),
    }
  })

  // Parse Colors
  const dominantColors: DominantColor[] = (result.imagePropertiesAnnotation?.dominantColors?.colors || [])
    .slice(0, 5)
    .map((color: any) => ({
      color: color.color || { red: 0, green: 0, blue: 0 },
      score: color.score,
      pixelFraction: color.pixelFraction,
    }))

  // Parse Safe Search
  const safeSearch = result.safeSearchAnnotation
    ? {
        adult: result.safeSearchAnnotation.adult,
        spoof: result.safeSearchAnnotation.spoof,
        medical: result.safeSearchAnnotation.medical,
        violence: result.safeSearchAnnotation.violence,
        racy: result.safeSearchAnnotation.racy,
      }
    : undefined

  // Generate prompts for 3D lifting
  const prompts = generateScenePrompts(objects, labels, faces, textAnnotations, logos, dominantColors)

  return {
    objects,
    labels,
    faces,
    textAnnotations,
    logos,
    dominantColors,
    safeSearch,
    prompts,
  }
}

function parseBoundingBox(vertices: { x: number; y: number }[]): BoundingBox {
  if (vertices.length < 4) {
    return { x: 0, y: 0, width: 0, height: 0, normalizedVertices: vertices }
  }

  const minX = Math.min(...vertices.map((v) => v.x || 0))
  const maxX = Math.max(...vertices.map((v) => v.x || 0))
  const minY = Math.min(...vertices.map((v) => v.y || 0))
  const maxY = Math.max(...vertices.map((v) => v.y || 0))

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    normalizedVertices: vertices,
  }
}

function parseBoundingBoxPixels(vertices: { x: number; y: number }[]): BoundingBox {
  if (vertices.length < 4) {
    return { x: 0, y: 0, width: 0, height: 0, normalizedVertices: [] }
  }

  const minX = Math.min(...vertices.map((v) => v.x || 0))
  const maxX = Math.max(...vertices.map((v) => v.x || 0))
  const minY = Math.min(...vertices.map((v) => v.y || 0))
  const maxY = Math.max(...vertices.map((v) => v.y || 0))

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    normalizedVertices: vertices.map((v) => ({ x: v.x / 1000, y: v.y / 1000 })), // Normalize
  }
}

function generateScenePrompts(
  objects: DetectedObject[],
  labels: DetectedLabel[],
  faces: DetectedFace[],
  texts: DetectedText[],
  logos: DetectedLogo[],
  colors: DominantColor[],
): ScenePrompts {
  // Scene Context
  const topLabels = labels
    .slice(0, 5)
    .map((l) => l.description)
    .join(", ")
  const sceneContext = `A scene depicting ${topLabels || "an environment"}. ${
    faces.length > 0 ? `Contains ${faces.length} person(s).` : ""
  } ${texts.length > 0 ? `Visible text elements present.` : ""}`

  // Object Descriptions
  const objectDescriptions = objects
    .map(
      (obj) =>
        `${obj.name} (${Math.round(obj.confidence * 100)}% confidence) at position (${Math.round(obj.boundingBox.x * 100)}%, ${Math.round(obj.boundingBox.y * 100)}%), estimated depth: ${obj.estimatedDepth.toFixed(1)}m`,
    )
    .join("\n")

  // Spatial Layout
  const leftObjects = objects.filter((o) => o.boundingBox.x < 0.33)
  const centerObjects = objects.filter((o) => o.boundingBox.x >= 0.33 && o.boundingBox.x <= 0.66)
  const rightObjects = objects.filter((o) => o.boundingBox.x > 0.66)

  const spatialLayout = `Spatial distribution:
- Left region: ${leftObjects.map((o) => o.name).join(", ") || "empty"}
- Center region: ${centerObjects.map((o) => o.name).join(", ") || "empty"}
- Right region: ${rightObjects.map((o) => o.name).join(", ") || "empty"}
- Foreground objects: ${
    objects
      .filter((o) => o.estimatedDepth < 3)
      .map((o) => o.name)
      .join(", ") || "none"
  }
- Background objects: ${
    objects
      .filter((o) => o.estimatedDepth >= 5)
      .map((o) => o.name)
      .join(", ") || "none"
  }`

  // Depth Estimation
  const depthEstimation =
    objects.length > 0
      ? `Depth range: ${Math.min(...objects.map((o) => o.estimatedDepth)).toFixed(1)}m to ${Math.max(...objects.map((o) => o.estimatedDepth)).toFixed(1)}m
Depth layers:
- Near (0-3m): ${objects.filter((o) => o.estimatedDepth < 3).length} objects
- Mid (3-7m): ${objects.filter((o) => o.estimatedDepth >= 3 && o.estimatedDepth < 7).length} objects
- Far (7m+): ${objects.filter((o) => o.estimatedDepth >= 7).length} objects`
      : "No depth information available - no objects detected"

  // Lighting Description
  const avgBrightness =
    colors.reduce((sum, c) => {
      const rgb = c.color
      return sum + ((rgb.red + rgb.green + rgb.blue) / 3) * c.pixelFraction
    }, 0) / (colors.reduce((sum, c) => sum + c.pixelFraction, 0) || 1)

  const colorPalette = colors
    .slice(0, 3)
    .map((c) => `RGB(${c.color.red}, ${c.color.green}, ${c.color.blue})`)
    .join(", ")

  const lightingDescription = `Lighting analysis:
- Overall brightness: ${avgBrightness > 180 ? "High-key (bright)" : avgBrightness > 100 ? "Natural/Medium" : "Low-key (dark)"}
- Dominant colors: ${colorPalette}
- Color mood: ${avgBrightness > 150 ? "Warm and inviting" : avgBrightness > 80 ? "Neutral" : "Dramatic and moody"}`

  // Camera Parameters
  const cameraParameters = `Estimated camera parameters:
- Field of View: ~60° horizontal
- Camera height: ~1.6m (eye level)
- Viewing angle: Frontal perspective
- Depth of field: ${objects.length > 3 ? "Wide (multiple depth planes)" : "Narrow (focused)"}`

  // Full Combined Prompt
  const fullPrompt = `SCENE ANALYSIS FOR 3D RECONSTRUCTION

## Context
${sceneContext}

## Detected Objects
${objectDescriptions || "No specific objects detected"}

## Spatial Layout
${spatialLayout}

## Depth Estimation
${depthEstimation}

## Lighting
${lightingDescription}

## Camera
${cameraParameters}

## 3D Reconstruction Instructions
Generate a 3D point cloud/depth map with the following considerations:
1. Place objects at their estimated depth positions
2. Maintain relative spatial relationships (left/center/right)
3. Apply depth-based scaling (farther objects appear smaller)
4. Use lighting information for shading
5. Consider occlusion based on object overlap`

  return {
    sceneContext,
    objectDescriptions,
    spatialLayout,
    depthEstimation,
    lightingDescription,
    cameraParameters,
    fullPrompt,
  }
}
