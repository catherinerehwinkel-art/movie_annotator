"use server"

import type { SceneAnalysis, SceneDescription, ScenePrompts } from "@/lib/types"

// Generate mock data for a SINGLE FRAME only (Frame Analysis panel)
export async function analyzeMockFrame(): Promise<SceneAnalysis> {
  // Simulate API delay
  await new Promise((resolve) => setTimeout(resolve, 800))

  console.log("[v0] Mock API: Generating FRAME-SPECIFIC analysis (not scene)...")

  return {
    cinematography: "Close-up shot with shallow depth of field. Subject fills frame with soft background separation.",
    cameraAngle: "Eye-level, frontal",
    depthRange: "Near: 1.5m, Far: 8m",
    perspective: "Minimal perspective distortion, subject-focused composition.",
    lighting: "Side lighting from left, creating soft shadows. Ambient fill from environment.",
    // Only objects visible in THIS specific frame
    spatialFeatures: [
      {
        id: "frame-subject-1",
        label: "Face (Primary)",
        position: { x: 0.5, y: 0.4, z: 1.8 },
        size: { width: 0.25, height: 0.3, depth: 0.2 },
        confidence: 0.96,
      },
      {
        id: "frame-shoulder-1",
        label: "Shoulder",
        position: { x: 0.35, y: 0.65, z: 2.0 },
        size: { width: 0.2, height: 0.15, depth: 0.15 },
        confidence: 0.88,
      },
    ],
    fovAttributes: {
      horizontalFOV: 45,
      verticalFOV: 30,
      groundPlane: 0.95,
      horizon: 0.5,
    },
  }
}

// Generate realistic mock SCENE analysis data (used by annotation canvas)
export async function analyzeMockScene(): Promise<SceneAnalysis> {
  // Simulate API delay
  await new Promise((resolve) => setTimeout(resolve, 1500))

  console.log("[v0] Mock API: Generating SCENE analysis (multi-object)...")

  return {
    cinematography:
      "Medium close-up shot with shallow depth of field. Subject is positioned using rule of thirds, slightly off-center left. Background exhibits bokeh effect with urban lighting elements.",
    cameraAngle: "Eye-level with slight Dutch angle (approximately 5 degrees)",
    depthRange: "Near: 1.2m, Mid: 3-5m, Far: 15-25m (urban background)",
    perspective:
      "Single-point perspective with vanishing point at upper right. Strong leading lines from architectural elements guide viewer's eye toward subject.",
    lighting:
      "Low-key lighting with high contrast. Primary light source from upper left (possibly neon signage). Fill light from ambient city glow. Rim lighting on subject's right shoulder.",
    spatialFeatures: [
      {
        id: "mock-person-1",
        label: "Person (Primary Subject)",
        position: { x: 0.35, y: 0.45, z: 2.5 },
        size: { width: 0.4, height: 0.8, depth: 0.3 },
        confidence: 0.94,
      },
      {
        id: "mock-building-1",
        label: "Building (Background)",
        position: { x: 0.7, y: 0.3, z: 18 },
        size: { width: 3.0, height: 8.0, depth: 2.0 },
        confidence: 0.87,
      },
      {
        id: "mock-vehicle-1",
        label: "Vehicle",
        position: { x: 0.15, y: 0.75, z: 8 },
        size: { width: 2.0, height: 1.5, depth: 4.5 },
        confidence: 0.76,
      },
      {
        id: "mock-light-1",
        label: "Neon Sign",
        position: { x: 0.85, y: 0.25, z: 12 },
        size: { width: 1.2, height: 0.4, depth: 0.1 },
        confidence: 0.82,
      },
      {
        id: "mock-ground-1",
        label: "Ground Plane (Street)",
        position: { x: 0.5, y: 0.9, z: 5 },
        size: { width: 10, height: 0.1, depth: 20 },
        confidence: 0.91,
      },
    ],
    fovAttributes: {
      horizontalFOV: 55,
      verticalFOV: 35,
      groundPlane: 0.85,
      horizon: 0.42,
    },
  }
}

// Generate comprehensive scene description for Scene Description panel
export async function analyzeMockSceneComprehensive(): Promise<{
  success: boolean
  sceneDescription?: SceneDescription
  error?: string
}> {
  // Simulate API delay
  await new Promise((resolve) => setTimeout(resolve, 2000))

  console.log("[v0] Mock API: Generating comprehensive scene description...")

  const sceneDescription: SceneDescription = {
    objects: [
      {
        id: "obj-1",
        name: "Person",
        confidence: 0.94,
        boundingBox: {
          x: 0.25,
          y: 0.15,
          width: 0.3,
          height: 0.7,
          normalizedVertices: [
            { x: 0.25, y: 0.15 },
            { x: 0.55, y: 0.15 },
            { x: 0.55, y: 0.85 },
            { x: 0.25, y: 0.85 },
          ],
        },
        estimatedDepth: 2.5,
        estimatedSize: { width: 0.5, height: 1.75, depth: 0.3 },
      },
      {
        id: "obj-2",
        name: "Car",
        confidence: 0.87,
        boundingBox: {
          x: 0.6,
          y: 0.55,
          width: 0.35,
          height: 0.25,
          normalizedVertices: [
            { x: 0.6, y: 0.55 },
            { x: 0.95, y: 0.55 },
            { x: 0.95, y: 0.8 },
            { x: 0.6, y: 0.8 },
          ],
        },
        estimatedDepth: 8.0,
        estimatedSize: { width: 2.0, height: 1.5, depth: 4.5 },
      },
      {
        id: "obj-3",
        name: "Building",
        confidence: 0.91,
        boundingBox: {
          x: 0.0,
          y: 0.0,
          width: 0.2,
          height: 0.6,
          normalizedVertices: [
            { x: 0.0, y: 0.0 },
            { x: 0.2, y: 0.0 },
            { x: 0.2, y: 0.6 },
            { x: 0.0, y: 0.6 },
          ],
        },
        estimatedDepth: 15.0,
        estimatedSize: { width: 12.0, height: 25.0, depth: 8.0 },
      },
    ],
    labels: [
      { description: "Urban", confidence: 0.95, topicality: 0.92 },
      { description: "Night", confidence: 0.89, topicality: 0.85 },
      { description: "Cityscape", confidence: 0.87, topicality: 0.83 },
      { description: "Noir", confidence: 0.82, topicality: 0.78 },
      { description: "Cyberpunk", confidence: 0.79, topicality: 0.75 },
      { description: "Rain", confidence: 0.76, topicality: 0.72 },
      { description: "Neon", confidence: 0.74, topicality: 0.7 },
      { description: "Street", confidence: 0.71, topicality: 0.68 },
    ],
    faces: [
      {
        id: "face-1",
        boundingBox: {
          x: 0.32,
          y: 0.18,
          width: 0.12,
          height: 0.15,
          normalizedVertices: [
            { x: 0.32, y: 0.18 },
            { x: 0.44, y: 0.18 },
            { x: 0.44, y: 0.33 },
            { x: 0.32, y: 0.33 },
          ],
        },
        landmarks: [
          { type: "LEFT_EYE", position: { x: 0.36, y: 0.23, z: 0.02 } },
          { type: "RIGHT_EYE", position: { x: 0.4, y: 0.23, z: 0.02 } },
          { type: "NOSE_TIP", position: { x: 0.38, y: 0.27, z: 0.04 } },
        ],
        emotions: {
          joy: "UNLIKELY",
          sorrow: "POSSIBLE",
          anger: "UNLIKELY",
          surprise: "VERY_UNLIKELY",
        },
        headPose: {
          roll: -2.5,
          pan: 15.3,
          tilt: -5.2,
        },
      },
    ],
    textAnnotations: [
      {
        text: "TYRELL",
        boundingBox: {
          x: 0.75,
          y: 0.12,
          width: 0.18,
          height: 0.05,
          normalizedVertices: [
            { x: 0.75, y: 0.12 },
            { x: 0.93, y: 0.12 },
            { x: 0.93, y: 0.17 },
            { x: 0.75, y: 0.17 },
          ],
        },
        confidence: 0.92,
      },
      {
        text: "2049",
        boundingBox: {
          x: 0.05,
          y: 0.88,
          width: 0.08,
          height: 0.04,
          normalizedVertices: [
            { x: 0.05, y: 0.88 },
            { x: 0.13, y: 0.88 },
            { x: 0.13, y: 0.92 },
            { x: 0.05, y: 0.92 },
          ],
        },
        confidence: 0.88,
      },
    ],
    logos: [
      {
        description: "Atari",
        confidence: 0.72,
        boundingBox: {
          x: 0.82,
          y: 0.35,
          width: 0.06,
          height: 0.04,
          normalizedVertices: [
            { x: 0.82, y: 0.35 },
            { x: 0.88, y: 0.35 },
            { x: 0.88, y: 0.39 },
            { x: 0.82, y: 0.39 },
          ],
        },
      },
    ],
    dominantColors: [
      { color: { red: 45, green: 52, blue: 78 }, score: 0.32, pixelFraction: 0.28 },
      { color: { red: 255, green: 147, blue: 41 }, score: 0.24, pixelFraction: 0.15 },
      { color: { red: 18, green: 22, blue: 35 }, score: 0.21, pixelFraction: 0.35 },
      { color: { red: 180, green: 85, blue: 65 }, score: 0.12, pixelFraction: 0.08 },
      { color: { red: 95, green: 158, blue: 160 }, score: 0.11, pixelFraction: 0.14 },
    ],
    safeSearch: {
      adult: "VERY_UNLIKELY",
      spoof: "UNLIKELY",
      medical: "VERY_UNLIKELY",
      violence: "POSSIBLE",
      racy: "UNLIKELY",
    },
    prompts: generateMockPrompts(),
  }

  return {
    success: true,
    sceneDescription,
  }
}

function generateMockPrompts(): ScenePrompts {
  const sceneContext = `A moody, rain-soaked urban nightscape in a dystopian future city. 
The scene evokes classic film noir aesthetics merged with cyberpunk elements.
Towering buildings with holographic advertisements dominate the skyline.
Wet pavement reflects neon lights creating a mirror-like effect on the ground.`

  const objectDescriptions = `PRIMARY SUBJECT: Adult human figure, standing pose, facing camera at 3/4 angle.
- Position: Left-center frame, approximately 2.5 meters from camera
- Height: ~1.75m, wearing dark coat with collar raised
- Expression: Contemplative, slight tension in brow

BACKGROUND ELEMENTS:
- High-rise buildings (15-25m distant) with illuminated windows
- Parked vehicle (sedan, dark color) at 8m distance, right of frame
- Multiple neon signs casting colored light (orange, cyan, pink)
- Rain particles visible in light beams`

  const spatialLayout = `DEPTH LAYERS:
Layer 1 (Foreground, 0-3m): Primary subject, puddles on ground
Layer 2 (Midground, 3-10m): Parked vehicles, street furniture, signage
Layer 3 (Background, 10-25m): Building facades, distant lights
Layer 4 (Far background, 25m+): City skyline silhouette, atmospheric haze

SPATIAL RELATIONSHIPS:
- Subject occupies 30% of frame width, positioned at 35% from left edge
- Ground plane visible from 85% down, horizon at 42% from top
- Strong vertical elements (buildings) frame left 20% of image
- Depth cues: atmospheric perspective, size diminution, overlapping forms`

  const depthEstimation = `ESTIMATED DEPTH MAP:
- Closest elements: Subject's forward arm (~1.8m)
- Subject center mass: 2.5m
- Street level foreground: 1.0-3.0m
- Midground vehicles: 6-10m
- Building facades: 12-18m
- Distant structures: 20-30m
- Sky/atmosphere: infinity (>50m)

DEPTH DISCONTINUITIES:
- Sharp edge at subject silhouette
- Gradual transition in ground plane
- Soft edges on atmospheric elements`

  const lightingDescription = `LIGHTING ANALYSIS:
Primary Light: High-contrast artificial lighting from upper-left (neon signage)
- Color temperature: Warm orange (~2800K)
- Intensity: High, creating strong shadows
- Quality: Hard light with defined shadow edges

Fill Light: Ambient city glow from multiple sources
- Color temperature: Mixed (cyan from signs, warm from windows)
- Intensity: Low, preserving shadow detail
- Creates subtle rim light on subject's right side

Atmospheric Effects:
- Volumetric light through rain/mist
- Light scattering creating glow around bright sources
- Reflections on wet surfaces doubling effective light sources`

  const cameraParameters = `CAMERA SPECIFICATIONS:
- Focal length: ~50mm equivalent (standard perspective)
- Aperture: f/2.0-2.8 (shallow DoF, background bokeh visible)
- Sensor: Full-frame equivalent field of view
- Horizontal FOV: ~55 degrees
- Vertical FOV: ~35 degrees

CAMERA POSITION:
- Height: ~1.6m (eye-level)
- Distance to subject: ~2.5m
- Angle: Slight Dutch tilt (~5 degrees clockwise)
- Pan: Facing subject at ~15 degree offset

LENS CHARACTERISTICS:
- Mild barrel distortion at edges
- Chromatic aberration visible in high-contrast areas
- Bokeh: Smooth, circular highlights in background`

  const fullPrompt = `${sceneContext}

${objectDescriptions}

${spatialLayout}

${depthEstimation}

${lightingDescription}

${cameraParameters}

---
Use this description to generate a 3D reconstruction with accurate depth relationships, 
proper object placement, and faithful lighting reproduction.`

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
