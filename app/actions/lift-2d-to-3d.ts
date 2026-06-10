"use server"

import { getGCPServiceKey } from "@/lib/gcp-api-config"
import type { CameraAttributes } from "@/lib/types"

// ============================================================================
// DATA STRUCTURES
// ============================================================================

export interface DepthMap {
  width: number
  height: number
  data: Float32Array
  min: number
  max: number
}

export interface Point3D {
  position: { x: number; y: number; z: number }
  color: { r: number; g: number; b: number }
  normal: { x: number; y: number; z: number }
}

export interface PointCloud {
  points: Point3D[]
}

export interface Plane {
  normal: { x: number; y: number; z: number }
  point: { x: number; y: number; z: number }
  equation: { a: number; b: number; c: number; d: number }
}

export interface DetectedObject3D {
  id: string
  name: string
  confidence: number
  boundingBox: {
    x: number
    y: number
    width: number
    height: number
  }
  position3D: { x: number; y: number; z: number }
  estimatedDepth: number
  estimatedSize: { width: number; height: number; depth: number }
}

export interface CameraPose {
  position: { x: number; y: number; z: number }
  rotation: { tilt: number; pan: number; roll: number }
  confidence: number
}

export interface Scene3D {
  objects: DetectedObject3D[]
  pointCloud: PointCloud
  depthMap: DepthMap
  groundPlane: Plane
  cameraPose: CameraPose
}

// ============================================================================
// STEP 1: DEPTH MAP GENERATION (Hugging Face Depth Anything v3)
// ============================================================================

export async function generateDepthMap(imageDataUrl: string): Promise<DepthMap> {
  const apiKey = process.env.Hugging_Face_Depth_Anything_3_API_Key

  if (!apiKey) {
    throw new Error("Hugging Face API key not configured")
  }

  try {
    // Convert data URL to blob
    const base64Data = imageDataUrl.split(",")[1]
    const binaryData = Buffer.from(base64Data, "base64")

    const response = await fetch("https://api-inference.huggingface.co/models/depth-anything/Depth-Anything-V2-Large", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: imageDataUrl,
        options: { wait_for_model: true },
      }),
    })

    if (!response.ok) {
      throw new Error(`Depth API error: ${response.statusText}`)
    }

    const depthImageBlob = await response.blob()

    // TODO: Parse depth image blob to Float32Array
    // For now, return mock data
    const width = 512
    const height = 512
    const data = new Float32Array(width * height)

    // Fill with sample gradient depth
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        data[y * width + x] = y / height // Simple gradient
      }
    }

    return {
      width,
      height,
      data,
      min: 0.5,
      max: 20.0,
    }
  } catch (error) {
    console.error("[v0] Depth generation error:", error)
    throw error
  }
}

// ============================================================================
// STEP 2: OBJECT DETECTION (Google Cloud Vision API)
// ============================================================================

export async function detectObjects(imageDataUrl: string): Promise<DetectedObject3D[]> {
  const apiKey = getGCPServiceKey("cloud-vision")

  if (!apiKey) {
    throw new Error("Google Cloud API key not configured")
  }

  try {
    const base64Data = imageDataUrl.split(",")[1] || imageDataUrl

    // Call Google Cloud Vision API directly via REST
    const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [
          {
            image: {
              content: base64Data,
            },
            features: [{ type: "OBJECT_LOCALIZATION", maxResults: 20 }],
          },
        ],
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error("[v0] Google Vision API error:", errorText)
      throw new Error(`Vision API request failed: ${response.status} ${response.statusText}`)
    }

    const data = await response.json()
    const result = data.responses[0]

    const objects =
      result.localizedObjectAnnotations?.map((obj: any, index: number) => {
        const vertices = obj.boundingPoly?.normalizedVertices || []
        const x = vertices[0]?.x || 0
        const y = vertices[0]?.y || 0
        const width = (vertices[2]?.x || 1) - x
        const height = (vertices[2]?.y || 1) - y

        return {
          id: `obj-${index}`,
          name: obj.name || "Unknown",
          confidence: obj.score || 0,
          boundingBox: { x, y, width, height },
          position3D: { x: 0, y: 0, z: 0 }, // Will be filled by liftObjectsTo3D
          estimatedDepth: 0,
          estimatedSize: { width: 0, height: 0, depth: 0 },
        }
      }) || []

    console.log(`[v0] Detected ${objects.length} objects`)
    return objects
  } catch (error) {
    console.error("[v0] Object detection error:", error)
    throw error
  }
}

// ============================================================================
// STEP 3: LIFT OBJECTS TO 3D (Combine Depth + Objects)
// ============================================================================

export async function liftObjectsTo3D(
  objects: DetectedObject3D[],
  depthMap: DepthMap,
  camera: CameraAttributes,
): DetectedObject3D[] {
  const fovHRad = (camera.calculatedHFov || 54) * (Math.PI / 180)
  const fovVRad = (camera.calculatedVFov || 37) * (Math.PI / 180)

  return objects.map((obj) => {
    // Get depth at object's center
    const centerX = Math.floor((obj.boundingBox.x + obj.boundingBox.width / 2) * depthMap.width)
    const centerY = Math.floor((obj.boundingBox.y + obj.boundingBox.height / 2) * depthMap.height)
    const depthIndex = centerY * depthMap.width + centerX
    const normalizedDepth = depthMap.data[depthIndex] || 0.5

    // Convert normalized depth (0-1) to metric depth using camera focus
    const minMetricDepth = camera.focusDistance * 0.5
    const maxMetricDepth = camera.focusDistance * 3.0
    const metricDepth = minMetricDepth + normalizedDepth * (maxMetricDepth - minMetricDepth)

    // Object position in normalized screen space (-0.5 to 0.5)
    const screenX = obj.boundingBox.x + obj.boundingBox.width / 2 - 0.5
    const screenY = -(obj.boundingBox.y + obj.boundingBox.height / 2 - 0.5) // Flip Y

    // Convert to 3D world space
    const worldX = Math.tan(fovHRad / 2) * metricDepth * screenX * 2
    const worldY = Math.tan(fovVRad / 2) * metricDepth * screenY * 2
    const worldZ = -metricDepth // Negative Z for OpenGL convention

    // Estimate object size from bounding box and depth
    const widthMeters = obj.boundingBox.width * Math.tan(fovHRad / 2) * metricDepth * 2
    const heightMeters = obj.boundingBox.height * Math.tan(fovVRad / 2) * metricDepth * 2
    const depthMeters = widthMeters * 0.3 // Assume 30% of width

    return {
      ...obj,
      estimatedDepth: metricDepth,
      estimatedSize: {
        width: widthMeters,
        height: heightMeters,
        depth: depthMeters,
      },
      position3D: {
        x: worldX,
        y: worldY,
        z: worldZ,
      },
    }
  })
}

// ============================================================================
// STEP 4: CREATE POINT CLOUD
// ============================================================================

export async function createPointCloud(
  depthMap: DepthMap,
  camera: CameraAttributes,
  stride = 8, // Sample every 8th pixel for performance
): PointCloud {
  const points: Point3D[] = []
  const fovHRad = (camera.calculatedHFov || 54) * (Math.PI / 180)
  const fovVRad = (camera.calculatedVFov || 37) * (Math.PI / 180)

  for (let y = 0; y < depthMap.height; y += stride) {
    for (let x = 0; x < depthMap.width; x += stride) {
      const depthIndex = y * depthMap.width + x
      const normalizedDepth = depthMap.data[depthIndex]

      // Convert to metric depth
      const minMetricDepth = camera.focusDistance * 0.5
      const maxMetricDepth = camera.focusDistance * 3.0
      const metricDepth = minMetricDepth + normalizedDepth * (maxMetricDepth - minMetricDepth)

      // Screen space position
      const screenX = x / depthMap.width - 0.5
      const screenY = -(y / depthMap.height - 0.5)

      // World space position
      const worldX = Math.tan(fovHRad / 2) * metricDepth * screenX * 2
      const worldY = Math.tan(fovVRad / 2) * metricDepth * screenY * 2
      const worldZ = -metricDepth

      // Color based on depth (gradient from blue to red)
      const r = normalizedDepth
      const g = 0.5
      const b = 1 - normalizedDepth

      points.push({
        position: { x: worldX, y: worldY, z: worldZ },
        color: { r, g, b },
        normal: { x: 0, y: 0, z: 1 },
      })
    }
  }

  console.log(`[v0] Created point cloud with ${points.length} points`)
  return { points }
}

// ============================================================================
// STEP 5: DETECT GROUND PLANE
// ============================================================================

export async function detectGroundPlane(pointCloud: PointCloud, horizonPercent: number): Promise<Plane> {
  // Filter points that are likely on the ground (bottom portion of image)
  const groundPoints = pointCloud.points.filter((p) => {
    // Simple heuristic: points with Y below a threshold are ground
    return p.position.y < -0.5
  })

  if (groundPoints.length === 0) {
    // Default ground plane at y = -1.5
    return {
      normal: { x: 0, y: 1, z: 0 },
      point: { x: 0, y: -1.5, z: 0 },
      equation: { a: 0, b: 1, c: 0, d: 1.5 },
    }
  }

  // Calculate average Y position of ground points
  const avgY = groundPoints.reduce((sum, p) => sum + p.position.y, 0) / groundPoints.length

  console.log(`[v0] Ground plane detected at Y = ${avgY.toFixed(2)}m`)

  return {
    normal: { x: 0, y: 1, z: 0 }, // Pointing up
    point: { x: 0, y: avgY, z: 0 },
    equation: { a: 0, b: 1, c: 0, d: -avgY },
  }
}

// ============================================================================
// STEP 6: ESTIMATE CAMERA POSE FROM VANISHING POINTS
// ============================================================================

export async function estimateCameraPoseFromVanishingPoints(
  horizonPercent: number,
  vanishingPointPercent: number,
  camera: CameraAttributes,
): Promise<CameraPose> {
  const vFov = camera.calculatedVFov || 37
  const hFov = camera.calculatedHFov || 54

  // Tilt from horizon position (lower horizon = camera tilted down)
  const horizonOffsetFromCenter = (horizonPercent - 50) / 100 // -0.5 to 0.5
  const tiltDeg = -horizonOffsetFromCenter * vFov

  // Pan from horizontal VP
  const vpOffsetFromCenter = (vanishingPointPercent - 50) / 100
  const panDeg = -vpOffsetFromCenter * hFov

  // Height estimation: lower horizon typically means higher camera
  const estimatedHeightMeters = ((100 - horizonPercent) / 100) * 3.0 // 0-3m range

  console.log(
    `[v0] Camera pose estimated: tilt=${tiltDeg.toFixed(1)}°, pan=${panDeg.toFixed(1)}°, height=${estimatedHeightMeters.toFixed(2)}m`,
  )

  return {
    position: {
      x: camera.position?.x || 0,
      y: estimatedHeightMeters,
      z: camera.position?.z || 5,
    },
    rotation: {
      tilt: tiltDeg,
      pan: panDeg,
      roll: camera.rotation?.roll || 0,
    },
    confidence: 0.7,
  }
}

// ============================================================================
// COMPLETE PIPELINE: 2D → 3D LIFT
// ============================================================================

export async function lift2DFrameTo3D(
  imageDataUrl: string,
  camera: CameraAttributes,
  horizonPercent: number,
  vanishingPointPercent: number,
): Promise<Scene3D> {
  console.log("[v0] Starting 2D-to-3D lift pipeline...")

  // Step 1: Generate depth map
  console.log("[v0] Step 1/6: Generating depth map...")
  const depthMap = await generateDepthMap(imageDataUrl)

  // Step 2: Detect objects
  console.log("[v0] Step 2/6: Detecting objects...")
  const objects2D = await detectObjects(imageDataUrl)

  // Step 3: Lift objects to 3D
  console.log("[v0] Step 3/6: Lifting objects to 3D...")
  const objects3D = liftObjectsTo3D(objects2D, depthMap, camera)

  // Step 4: Create point cloud
  console.log("[v0] Step 4/6: Creating point cloud...")
  const pointCloud = createPointCloud(depthMap, camera, 8)

  // Step 5: Detect ground plane
  console.log("[v0] Step 5/6: Detecting ground plane...")
  const groundPlane = detectGroundPlane(pointCloud, horizonPercent)

  // Step 6: Estimate camera pose
  console.log("[v0] Step 6/6: Estimating camera pose...")
  const cameraPose = estimateCameraPoseFromVanishingPoints(horizonPercent, vanishingPointPercent, camera)

  console.log("[v0] 2D-to-3D lift complete!")

  return {
    objects: objects3D,
    pointCloud,
    depthMap,
    groundPlane,
    cameraPose,
  }
}
