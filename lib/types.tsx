export interface VideoFrame {
  id: string
  timestamp: number
  thumbnailUrl: string
  imageUrl: string
}

export interface Annotation {
  id: string
  frameId: string
  x: number // percentage
  y: number // percentage
  label?: string
  text?: string
  depth?: number // meters - inferred or user-defined distance from camera
  inferredHeight?: number // meters - estimated real-world height of annotated feature
  inferredWidth?: number // meters - estimated real-world width
  inferredDepth?: number // meters - estimated real-world depth/thickness
  heightOverride?: number // meters - user override for height
  widthOverride?: number // meters - user override for width
  depthZone?: "foreground" | "midground" | "background" // which depth zone this annotation belongs to
  confidence?: number // 0-1, confidence of depth/size inference
}

export interface CutPoint {
  frameIndex: number
  timestamp: number
  pixelDifference: number // 0-100 percentage
}

export interface Shot {
  id: string
  startFrame: number
  endFrame: number
  startTime: number
  endTime: number
  frames: VideoFrame[]
}

export interface SceneAnalysis {
  cinematography: string
  cameraAngle: string
  depthRange: string
  perspective: string
  lighting: string
  spatialFeatures: SpatialFeature[]
  fovAttributes: {
    horizontalFOV: number
    verticalFOV: number
    groundPlane: number
    horizon: number
  }
  cameraAttributes?: CameraAttributes
}

export interface CameraAttributes {
  // Lens properties
  focalLength: number // mm (e.g., 24, 35, 50, 85, 135)
  sensorWidth: number // mm (e.g., 36 for full frame, 23.5 for APS-C)
  sensorHeight: number // mm (e.g., 24 for full frame, 15.6 for APS-C)

  // Aperture and focus
  aperture: number // f-stop (e.g., 1.4, 2.8, 5.6)
  focusDistance: number // meters - where the focus plane is (affects DOF)

  // Depth of field (derived or overridden)
  dofNear: number // meters
  dofFar: number // meters

  // Camera position/orientation
  heightFromGround: number // meters
  tiltAngle: number // degrees (-90 to 90, negative = looking down)

  rectifyToGTFrame?: boolean // When true, camera rotation is derived from HL/VP values

  cameraDistance?: number // meters - DEPRECATED, use position.z

  position?: {
    x: number // meters - lateral offset
    y: number // meters - vertical offset (camera height adjustment)
    z: number // meters - forward/back offset (controls camera distance from ground truth frame)
  }

  rotation?: {
    pan: number // degrees (-180 to 180, horizontal rotation/yaw)
    tilt: number // degrees (-90 to 90, vertical rotation/pitch)
    roll: number // degrees (-180 to 180, rotation around optical axis)
    // Orbit controls - rotation around a target point
    orbitAzimuth: number // degrees (0-360, horizontal orbit angle)
    orbitElevation: number // degrees (-90 to 90, vertical orbit angle)
    orbitDistance: number // meters (distance from orbit center)
  }

  // Derived FOV (calculated from focal length and sensor size)
  calculatedHFov?: number
  calculatedVFov?: number

  groundTruthFrame?: {
    // Inferred dimensions from initial analysis - set once and don't change with camera settings
    inferredWidth?: number // meters - calculated from initial focal length, FOV, and focus distance
    inferredHeight?: number // meters - calculated from initial focal length, FOV, and focus distance
    // Override automatic focal plane dimensions
    widthOverride?: number // meters - if set, uses this instead of inferred
    heightOverride?: number // meters - if set, uses this instead of inferred
    // Subject scale factor (1.0 = full focal plane, 0.5 = half size, etc.)
    subjectScale?: number // 0.1 to 2.0, default 1.0
    // Vertical offset from camera center ray
    verticalOffset?: number // meters
    // Center ray tilt angle - adjusts where the frustum's optical axis points
    centerRayTilt?: number // degrees (-45 to 45, negative = looking down toward ground)
    frameHorizonPercent?: number // 0-100, where 0 = bottom, 50 = center, 100 = top of frame
    vanishingPointPercent?: number // 0-100, horizontal position where 0 = left, 50 = center, 100 = right
    vanishingPointVerticalPercent?: number // 0-100, vertical position where 0 = bottom, 50 = center, 100 = top (defaults to frameHorizonPercent if not set)
  }

  annotationSettings?: {
    globalDepthScale: number // multiplier for all annotation depths (default 1.0)
    globalSizeScale: number // multiplier for all annotation sizes (default 1.0)
    foregroundDepth: number // meters - default depth for foreground zone
    midgroundDepth: number // meters - default depth for midground zone
    backgroundDepth: number // meters - default depth for background zone
    showDepthConnectors: boolean // show lines connecting annotations to their depth
    snapToGroundTruth: boolean // align annotations to Ground Truth Frame plane
  }
}

export interface CameraAttributesDifferential {
  focalLength: { original: number; current: number; delta: number; deltaPercent: number }
  aperture: { original: number; current: number; delta: number; deltaPercent: number }
  focusDistance: { original: number; current: number; delta: number; deltaPercent: number }
  position: {
    x: { original: number; current: number; delta: number }
    y: { original: number; current: number; delta: number }
    z: { original: number; current: number; delta: number }
  }
  rotation: {
    pan: { original: number; current: number; delta: number }
    tilt: { original: number; current: number; delta: number }
    roll: { original: number; current: number; delta: number }
    orbitAzimuth: { original: number; current: number; delta: number }
    orbitElevation: { original: number; current: number; delta: number }
    orbitDistance: { original: number; current: number; delta: number; deltaPercent: number }
  }
  sensorWidth: { original: number; current: number; delta: number; deltaPercent: number }
  sensorHeight: { original: number; current: number; delta: number; deltaPercent: number }
}

export function calculateFOV(focalLength: number, sensorSize: number): number {
  // FOV = 2 * arctan(sensorSize / (2 * focalLength))
  return 2 * Math.atan(sensorSize / (2 * focalLength)) * (180 / Math.PI)
}

export function calculateDOF(
  focalLength: number, // mm
  aperture: number, // f-stop (N)
  focusDistance: number, // meters (s)
  circleOfConfusion = 0.03, // mm, standard for full frame
): { near: number; far: number; total: number } {
  // Standard optical physics formulas:
  // Hyperfocal distance: H = f² / (N × c)
  // where f = focal length in mm, N = f-number, c = CoC in mm
  // Result in mm, divide by 1000 to get meters

  const hyperfocalMm = (focalLength * focalLength) / (aperture * circleOfConfusion)
  const hyperfocal = hyperfocalMm / 1000 // Convert to meters

  // Near DoF limit: Dn = s × H / (H + s)
  // This is the simplified formula valid for practical photography where s >> f
  const near = (focusDistance * hyperfocal) / (hyperfocal + focusDistance)

  // Far DoF limit: Df = s × H / (H - s) when H > s, else infinity
  let far: number
  if (hyperfocal <= focusDistance) {
    far = Number.POSITIVE_INFINITY
  } else {
    far = (focusDistance * hyperfocal) / (hyperfocal - focusDistance)
  }

  return {
    near: Math.max(0.1, Number.isFinite(near) ? near : focusDistance * 0.9),
    far: far === Number.POSITIVE_INFINITY ? 1000 : Math.min(1000, Number.isFinite(far) ? far : focusDistance * 1.5),
    total: far === Number.POSITIVE_INFINITY ? Number.POSITIVE_INFINITY : far - near,
  }
}

export function computeCameraDifferential(
  original: CameraAttributes,
  current: CameraAttributes,
): CameraAttributesDifferential {
  const origPos = original.position ?? { x: 0, y: 0, z: 5 }
  const currPos = current.position ?? { x: 0, y: 0, z: 5 }
  const origRot = original.rotation ?? {
    pan: 0,
    tilt: 0,
    roll: 0,
    orbitAzimuth: 0,
    orbitElevation: 0,
    orbitDistance: 5,
  }
  const currRot = current.rotation ?? { pan: 0, tilt: 0, roll: 0, orbitAzimuth: 0, orbitElevation: 0, orbitDistance: 5 }

  const calcDelta = (orig: number, curr: number) => ({
    original: orig,
    current: curr,
    delta: curr - orig,
    deltaPercent: orig !== 0 ? ((curr - orig) / orig) * 100 : 0,
  })

  const calcDeltaSimple = (orig: number, curr: number) => ({
    original: orig,
    current: curr,
    delta: curr - orig,
  })

  return {
    focalLength: calcDelta(original.focalLength, current.focalLength),
    aperture: calcDelta(original.aperture, current.aperture),
    focusDistance: calcDelta(original.focusDistance, current.focusDistance),
    position: {
      x: calcDeltaSimple(origPos.x, currPos.x),
      y: calcDeltaSimple(origPos.y, currPos.y),
      z: calcDeltaSimple(origPos.z, currPos.z),
    },
    rotation: {
      pan: calcDeltaSimple(origRot.pan, currRot.pan),
      tilt: calcDeltaSimple(origRot.tilt, currRot.tilt),
      roll: calcDeltaSimple(origRot.roll, currRot.roll),
      orbitAzimuth: calcDeltaSimple(origRot.orbitAzimuth, currRot.orbitAzimuth),
      orbitElevation: calcDeltaSimple(origRot.orbitElevation, currRot.orbitElevation),
      orbitDistance: calcDelta(origRot.orbitDistance, currRot.orbitDistance),
    },
    sensorWidth: calcDelta(original.sensorWidth, current.sensorWidth),
    sensorHeight: calcDelta(original.sensorHeight, current.sensorHeight),
  }
}

export function formatDifferentialForPrompt(diff: CameraAttributesDifferential): string {
  const parts: string[] = []

  // Focal length changes
  if (Math.abs(diff.focalLength.delta) > 1) {
    const direction = diff.focalLength.delta > 0 ? "longer" : "wider"
    parts.push(`${direction} lens (${diff.focalLength.delta > 0 ? "+" : ""}${diff.focalLength.delta.toFixed(0)}mm)`)
  }

  // Aperture changes
  if (Math.abs(diff.aperture.delta) > 0.5) {
    const dofChange = diff.aperture.delta > 0 ? "deeper focus" : "shallower depth of field"
    parts.push(dofChange)
  }

  // Position changes
  const positionChanges: string[] = []
  if (Math.abs(diff.position.x.delta) > 0.5) {
    positionChanges.push(diff.position.x.delta > 0 ? "moved right" : "moved left")
  }
  if (Math.abs(diff.position.y.delta) > 0.5) {
    positionChanges.push(diff.position.y.delta > 0 ? "raised higher" : "lowered")
  }
  if (Math.abs(diff.position.z.delta) > 0.5) {
    positionChanges.push(diff.position.z.delta > 0 ? "pushed back" : "moved closer")
  }
  if (positionChanges.length > 0) {
    parts.push(`camera ${positionChanges.join(", ")}`)
  }

  // Rotation changes
  const rotationChanges: string[] = []
  if (Math.abs(diff.rotation.pan.delta) > 5) {
    rotationChanges.push(diff.rotation.pan.delta > 0 ? "panned right" : "panned left")
  }
  if (Math.abs(diff.rotation.tilt.delta) > 5) {
    rotationChanges.push(diff.rotation.tilt.delta > 0 ? "tilted up" : "tilted down")
  }
  if (Math.abs(diff.rotation.roll.delta) > 5) {
    rotationChanges.push(
      `Dutch angle (${diff.rotation.roll.delta > 0 ? "+" : ""}${diff.rotation.roll.delta.toFixed(0)}°)`,
    )
  }
  if (rotationChanges.length > 0) {
    parts.push(rotationChanges.join(", "))
  }

  // Orbit changes
  if (Math.abs(diff.rotation.orbitAzimuth.delta) > 10) {
    parts.push(
      `orbited ${diff.rotation.orbitAzimuth.delta > 0 ? "clockwise" : "counter-clockwise"} ${Math.abs(diff.rotation.orbitAzimuth.delta).toFixed(0)}°`,
    )
  }
  if (Math.abs(diff.rotation.orbitElevation.delta) > 10) {
    parts.push(diff.rotation.orbitElevation.delta > 0 ? "elevated higher" : "lowered orbit")
  }

  return parts.join(", ")
}

export interface SpatialFeature {
  id: string
  label: string
  position: { x: number; y: number; z: number }
  size: { width: number; height: number; depth: number }
  confidence: number
}

export interface SceneDescription {
  // Object Detection & Labeling
  objects: DetectedObject[]
  labels: DetectedLabel[]

  // Face Detection
  faces: DetectedFace[]

  // Text Detection (OCR)
  textAnnotations: DetectedText[]

  // Logo Recognition
  logos: DetectedLogo[]

  // Image Properties
  dominantColors: DominantColor[]

  // Safe Search
  safeSearch?: SafeSearchAnnotation

  // Generated prompts for 3D lifting
  prompts: ScenePrompts
}

export interface DetectedObject {
  id: string
  name: string
  confidence: number
  boundingBox: BoundingBox
  estimatedDepth: number
  estimatedSize: { width: number; height: number; depth: number }
}

export interface DetectedLabel {
  description: string
  confidence: number
  topicality: number
}

export interface DetectedFace {
  id: string
  boundingBox: BoundingBox
  landmarks: FaceLandmark[]
  emotions: {
    joy: string
    sorrow: string
    anger: string
    surprise: string
  }
  headPose: {
    roll: number
    pan: number
    tilt: number
  }
}

export interface FaceLandmark {
  type: string
  position: { x: number; y: number; z: number }
}

export interface DetectedText {
  text: string
  boundingBox: BoundingBox
  confidence: number
}

export interface DetectedLogo {
  description: string
  confidence: number
  boundingBox: BoundingBox
}

export interface DominantColor {
  color: { red: number; green: number; blue: number }
  score: number
  pixelFraction: number
}

export interface SafeSearchAnnotation {
  adult: string
  spoof: string
  medical: string
  violence: string
  racy: string
}

export interface BoundingBox {
  x: number
  y: number
  width: number
  height: number
  normalizedVertices: { x: number; y: number }[]
}

export interface ScenePrompts {
  // Editable prompt sections for 3D lifting
  sceneContext: string
  objectDescriptions: string
  spatialLayout: string
  depthEstimation: string
  lightingDescription: string
  cameraParameters: string

  // Combined prompt for generation
  fullPrompt: string
}

export interface PromptPortion {
  id: string
  category: "what" | "how"
  type: PromptPortionType
  label: string
  value: string
  enabled: boolean
  locked?: boolean // Lock content portions while editing camera
}

export type PromptPortionType =
  // WHAT - Content/Mise-en-scène
  | "subject" // Main subject(s)
  | "action" // What's happening
  | "setting" // Location/environment
  | "objects" // Supporting objects
  | "mood" // Emotional atmosphere
  | "time" // Time of day/era
  | "style" // Visual style reference
  // HOW - Camera Language/Optics
  | "shot-type" // Wide, medium, close-up, etc.
  | "angle" // High, low, eye-level, Dutch
  | "focal-length" // Wide, normal, telephoto
  | "aperture" // Shallow/deep DOF
  | "movement" // Static, pan, dolly, etc.
  | "lighting" // Key, fill, rim, etc.
  | "color-grade" // Color treatment

export interface ComposedPrompt {
  portions: PromptPortion[]
  whatPrompt: string // Combined content portions
  howPrompt: string // Combined camera portions
  fullPrompt: string // Complete prompt for generation
  platform: "midjourney" | "sora" | "dalle" | "stable-diffusion" | "runway"
  timestamp: number
}

// Helper to create default camera portions from CameraAttributes
export function cameraAttributesToPortions(attrs: CameraAttributes): PromptPortion[] {
  const portions: PromptPortion[] = []

  // Focal length description
  let focalDesc = ""
  if (attrs.focalLength <= 24) focalDesc = "ultra-wide angle lens"
  else if (attrs.focalLength <= 35) focalDesc = "wide angle lens"
  else if (attrs.focalLength <= 60) focalDesc = "normal lens"
  else if (attrs.focalLength <= 100) focalDesc = "portrait telephoto lens"
  else focalDesc = "long telephoto lens"

  portions.push({
    id: "focal-length",
    category: "how",
    type: "focal-length",
    label: "Focal Length",
    value: `${attrs.focalLength}mm ${focalDesc}`,
    enabled: true,
  })

  // Aperture/DOF description
  let dofDesc = ""
  if (attrs.aperture <= 2) dofDesc = "extremely shallow depth of field, dreamy bokeh"
  else if (attrs.aperture <= 4) dofDesc = "shallow depth of field, subject isolation"
  else if (attrs.aperture <= 8) dofDesc = "moderate depth of field"
  else dofDesc = "deep depth of field, sharp throughout"

  portions.push({
    id: "aperture",
    category: "how",
    type: "aperture",
    label: "Aperture",
    value: `f/${attrs.aperture} ${dofDesc}`,
    enabled: true,
  })

  // Camera height/angle
  let angleDesc = ""
  if (attrs.tiltAngle < -30) angleDesc = "extreme high angle, bird's eye view"
  else if (attrs.tiltAngle < -10) angleDesc = "high angle"
  else if (attrs.tiltAngle > 30) angleDesc = "extreme low angle, worm's eye view"
  else if (attrs.tiltAngle > 10) angleDesc = "low angle, heroic perspective"
  else angleDesc = "eye level"

  portions.push({
    id: "angle",
    category: "how",
    type: "angle",
    label: "Camera Angle",
    value: angleDesc,
    enabled: true,
  })

  return portions
}

export type AnalysisProvider =
  | "v0-mock-testing" // Added mock testing provider at the top
  // New standardized GCP service IDs
  | "gemini"
  | "cloud-vision"
  | "video-intelligence"
  | "natural-language"
  | "vertex-ai"
  | "timeseries-insights"
  // Legacy provider names (kept for backwards compatibility)
  | "fal-depth"
  | "google-vision"
  | "google-video-intelligence"
  | "gpt4o-vision"
  | "gemini-spatial"
  | "huggingface-dpt"
  | "huggingface-midas"
  | "huggingface-zoedepth"
  | "replicate-depth"
  | "luma-nerf"
  | "polycam"
  | "instantmesh"
  | "triposr"

export type ViewMode = "2d" | "3d"

export const CAMERA_PRESETS: Record<string, Partial<CameraAttributes>> = {
  "Full Frame 50mm": {
    focalLength: 50,
    sensorWidth: 36,
    sensorHeight: 24,
    aperture: 2.8,
  },
  "Full Frame 24mm Wide": {
    focalLength: 24,
    sensorWidth: 36,
    sensorHeight: 24,
    aperture: 4,
  },
  "Full Frame 85mm Portrait": {
    focalLength: 85,
    sensorWidth: 36,
    sensorHeight: 24,
    aperture: 1.4,
  },
  "Full Frame 135mm Telephoto": {
    focalLength: 135,
    sensorWidth: 36,
    sensorHeight: 24,
    aperture: 2,
  },
  "APS-C 35mm": {
    focalLength: 35,
    sensorWidth: 23.5,
    sensorHeight: 15.6,
    aperture: 2.8,
  },
  "Anamorphic 40mm": {
    focalLength: 40,
    sensorWidth: 36,
    sensorHeight: 24,
    aperture: 2.8,
  },
}

export interface Scene3D {
  objects: Scene3DObject[]
  pointCloud: PointCloud
  groundPlane: GroundPlane | null
  cameraPose: CameraPose
  metadata: {
    depthMapUrl?: string
    normalMapUrl?: string
    timestamp: number
  }
}

export interface Scene3DObject {
  id: string
  name: string
  boundingBox2D: {
    x: number // percentage
    y: number // percentage
    width: number // percentage
    height: number // percentage
  }
  position3D: {
    x: number // meters
    y: number // meters
    z: number // meters
  }
  estimatedSize: {
    width: number // meters
    height: number // meters
    depth: number // meters
  }
  confidence: number // 0-1
  category?: string
}

export interface PointCloud {
  points: CloudPoint[]
  density: number // points per square meter
}

export interface CloudPoint {
  position: {
    x: number // meters
    y: number // meters
    z: number // meters
  }
  color: {
    r: number // 0-1
    g: number // 0-1
    b: number // 0-1
  }
  normal?: {
    x: number
    y: number
    z: number
  }
}

export interface GroundPlane {
  point: {
    x: number
    y: number
    z: number
  }
  normal: {
    x: number
    y: number
    z: number
  }
}

export interface CameraPose {
  position: {
    x: number
    y: number
    z: number
  }
  rotation: {
    pitch: number // degrees
    yaw: number // degrees
    roll: number // degrees
  }
  fov: {
    horizontal: number // degrees
    vertical: number // degrees
  }
}
