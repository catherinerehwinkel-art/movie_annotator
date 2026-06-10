# 2D-to-3D Scene Lifting Implementation Guide

## Executive Summary

This document describes the **bare minimum and maximal feature set** required to lift a 2D scene frame into 3D analysis using your enabled Google Cloud Platform APIs and the Hugging Face Depth Anything v3 API. This 3D scene understanding will feed into your existing Scene Camera Delta functions for camera calibration and rectification.

---

## Problem Statement

**Current State:**
- You have a 2D image/video frame
- You have camera parameters (focal length, aperture, sensor size, position, rotation)
- You have horizon line and vanishing point detection for camera calibration
- You need to convert this 2D data into a 3D scene representation

**Goal:**
- Generate depth maps from 2D images
- Detect and localize objects in 3D space
- Create 3D point clouds or mesh representations
- Position objects relative to camera and ground plane
- Feed this data into your Scene Camera Delta system

---

## Available APIs & Capabilities

### 1. Cloud Vision API (vision.googleapis.com)
**Enabled Features:**
- ✅ Object detection and localization (2D bounding boxes)
- ✅ Label detection (semantic understanding)
- ✅ Face detection with landmarks (3D positions for facial features)
- ✅ Logo detection
- ✅ Text detection (OCR)
- ✅ Image properties (dominant colors)
- ✅ Safe search detection
- ❌ NO depth estimation
- ❌ NO 3D reconstruction

**Use Case:**
- Detect objects in the scene (people, cars, furniture, etc.)
- Get 2D bounding boxes (x, y, width, height)
- Understand scene semantics (labels, categories)
- Extract text from scene

### 2. Cloud Video Intelligence API (videointelligence.googleapis.com)
**Enabled Features:**
- ✅ Object tracking across frames
- ✅ Shot change detection
- ✅ Scene labeling
- ✅ Speech transcription
- ✅ Explicit content detection
- ✅ Logo recognition in video
- ✅ Face detection in video
- ❌ NO depth estimation per frame
- ❌ NO 3D reconstruction

**Use Case:**
- Track objects across multiple frames
- Detect shot boundaries
- Understand temporal scene changes
- Analyze video sequences for motion patterns

### 3. Vertex AI API (aiplatform.googleapis.com)
**Enabled Features:**
- ✅ Gemini multimodal AI (images, videos, text)
- ✅ Custom ML model deployment
- ✅ Semantic scene understanding
- ✅ Visual question answering
- ⚠️ Limited depth estimation (can estimate relative depth from context)
- ❌ NO true monocular depth estimation

**Use Case:**
- High-level scene understanding
- Spatial relationship analysis ("person in front of car")
- Object identification and description
- Camera angle and cinematography analysis

### 4. Hugging Face Depth Anything v3 API
**Enabled Features:**
- ✅ Monocular depth estimation (2D image → depth map)
- ✅ State-of-the-art depth prediction
- ✅ Per-pixel depth values
- ✅ Relative depth (not metric/absolute)

**Use Case:**
- **PRIMARY DEPTH SOURCE** - This is your only true depth estimation API
- Generate depth maps from single images
- Create disparity maps for 3D reconstruction
- Estimate depth for every pixel in the image

### 5. Cloud Natural Language API
**Not relevant for 3D lifting**

### 6. Timeseries Insights API
**Not relevant for 3D lifting**

---

## 2D-to-3D Lifting Architecture

### Pipeline Overview

```
┌─────────────────┐
│  Input: 2D      │
│  Frame/Image    │
└────────┬────────┘
         │
         ├──────────────────────────────────────┐
         │                                       │
         ▼                                       ▼
┌────────────────────┐              ┌──────────────────────┐
│  Depth Estimation  │              │  Object Detection    │
│  (Depth Anything)  │              │  (Cloud Vision API)  │
└────────┬───────────┘              └──────────┬───────────┘
         │                                      │
         │  Depth Map                          │  Bounding Boxes
         │  (H×W array)                        │  + Labels
         │                                      │
         └──────────────┬───────────────────────┘
                        │
                        ▼
         ┌──────────────────────────────┐
         │  3D Scene Reconstruction     │
         │  (Combine Depth + Objects)   │
         └──────────────┬───────────────┘
                        │
                        │  3D Point Cloud
                        │  Object 3D Positions
                        │
                        ▼
         ┌──────────────────────────────┐
         │  Camera Calibration          │
         │  (Your Existing System)      │
         │  - Horizon Line              │
         │  - Vanishing Point           │
         │  - Focal Length              │
         │  - Position/Rotation         │
         └──────────────┬───────────────┘
                        │
                        ▼
         ┌──────────────────────────────┐
         │  3D Scene with Calibrated    │
         │  Camera (Delta Functions)    │
         └──────────────────────────────┘
```

---

## Bare Minimum Implementation

### Step 1: Depth Map Generation

```typescript
// Use Hugging Face Depth Anything v3 API
async function generateDepthMap(imageDataUrl: string): Promise<DepthMap> {
  const response = await fetch('https://api-inference.huggingface.co/models/depth-anything/Depth-Anything-V2-Large', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.Hugging_Face_Depth_Anything_3_API_Key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      inputs: imageDataUrl,
      options: { wait_for_model: true }
    })
  });

  const depthImageBlob = await response.blob();
  
  // Convert depth image to array of depth values
  const depthArray = await parseDepthImage(depthImageBlob);
  
  return {
    width: imageWidth,
    height: imageHeight,
    data: depthArray, // Float32Array of normalized depth values (0-1)
    min: minDepth,
    max: maxDepth,
  };
}
```

### Step 2: Object Detection

```typescript
// Use Cloud Vision API for object detection
async function detectObjects(imageDataUrl: string): Promise<DetectedObject[]> {
  const visionClient = new ImageAnnotatorClient({
    credentials: JSON.parse(
      Buffer.from(process.env.GOOGLE_SA_KEY_BASE64!, 'base64').toString('utf-8')
    ),
  });

  const [result] = await visionClient.objectLocalization({
    image: { content: imageDataUrl.split(',')[1] } // Remove data:image/jpeg;base64, prefix
  });

  return result.localizedObjectAnnotations?.map((obj, index) => ({
    id: `obj-${index}`,
    name: obj.name || 'Unknown',
    confidence: obj.score || 0,
    boundingBox: {
      x: obj.boundingPoly?.normalizedVertices?.[0]?.x || 0,
      y: obj.boundingPoly?.normalizedVertices?.[0]?.y || 0,
      width: (obj.boundingPoly?.normalizedVertices?.[2]?.x || 1) - (obj.boundingPoly?.normalizedVertices?.[0]?.x || 0),
      height: (obj.boundingPoly?.normalizedVertices?.[2]?.y || 1) - (obj.boundingPoly?.normalizedVertices?.[0]?.y || 0),
      normalizedVertices: obj.boundingPoly?.normalizedVertices || [],
    },
    estimatedDepth: 0, // Will be filled in next step
    estimatedSize: { width: 0, height: 0, depth: 0 },
  })) || [];
}
```

### Step 3: Combine Depth + Objects → 3D Positions

```typescript
function liftObjectsTo3D(
  objects: DetectedObject[],
  depthMap: DepthMap,
  camera: CameraAttributes
): DetectedObject[] {
  return objects.map(obj => {
    // Get depth at object's center
    const centerX = Math.floor((obj.boundingBox.x + obj.boundingBox.width / 2) * depthMap.width);
    const centerY = Math.floor((obj.boundingBox.y + obj.boundingBox.height / 2) * depthMap.height);
    const depthIndex = centerY * depthMap.width + centerX;
    const normalizedDepth = depthMap.data[depthIndex]; // 0-1
    
    // Convert normalized depth to metric depth
    // Depth Anything outputs relative depth, need to scale to metric
    // Use focus distance as scale reference
    const minMetricDepth = camera.focusDistance * 0.5; // Nearest objects
    const maxMetricDepth = camera.focusDistance * 3.0; // Farthest objects
    const metricDepth = minMetricDepth + (normalizedDepth * (maxMetricDepth - minMetricDepth));
    
    // Calculate 3D position using camera parameters
    const fovHRad = THREE.MathUtils.degToRad(camera.calculatedHFov || 54);
    const fovVRad = THREE.MathUtils.degToRad(camera.calculatedVFov || 37);
    
    // Object position in normalized screen space (-0.5 to 0.5)
    const screenX = obj.boundingBox.x + obj.boundingBox.width / 2 - 0.5;
    const screenY = -(obj.boundingBox.y + obj.boundingBox.height / 2 - 0.5); // Flip Y
    
    // Convert to 3D world space
    const worldX = Math.tan(fovHRad / 2) * metricDepth * screenX * 2;
    const worldY = Math.tan(fovVRad / 2) * metricDepth * screenY * 2;
    const worldZ = -metricDepth; // Negative Z for OpenGL convention
    
    // Estimate object size from bounding box and depth
    const widthMeters = obj.boundingBox.width * Math.tan(fovHRad / 2) * metricDepth * 2;
    const heightMeters = obj.boundingBox.height * Math.tan(fovVRad / 2) * metricDepth * 2;
    
    // Estimate depth (thickness) - assume 30% of width as heuristic
    const depthMeters = widthMeters * 0.3;
    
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
      }
    };
  });
}
```

### Step 4: Create 3D Point Cloud

```typescript
function createPointCloud(
  depthMap: DepthMap,
  imageData: ImageData,
  camera: CameraAttributes,
  stride: number = 4 // Sample every Nth pixel for performance
): PointCloud {
  const points: Point3D[] = [];
  const fovHRad = THREE.MathUtils.degToRad(camera.calculatedHFov || 54);
  const fovVRad = THREE.MathUtils.degToRad(camera.calculatedVFov || 37);
  
  for (let y = 0; y < depthMap.height; y += stride) {
    for (let x = 0; x < depthMap.width; x += stride) {
      const depthIndex = y * depthMap.width + x;
      const normalizedDepth = depthMap.data[depthIndex];
      
      // Convert to metric depth
      const minMetricDepth = camera.focusDistance * 0.5;
      const maxMetricDepth = camera.focusDistance * 3.0;
      const metricDepth = minMetricDepth + (normalizedDepth * (maxMetricDepth - minMetricDepth));
      
      // Screen space position
      const screenX = (x / depthMap.width) - 0.5;
      const screenY = -((y / depthMap.height) - 0.5);
      
      // World space position
      const worldX = Math.tan(fovHRad / 2) * metricDepth * screenX * 2;
      const worldY = Math.tan(fovVRad / 2) * metricDepth * screenY * 2;
      const worldZ = -metricDepth;
      
      // Get color from image
      const imageIndex = (y * depthMap.width + x) * 4;
      const r = imageData.data[imageIndex] / 255;
      const g = imageData.data[imageIndex + 1] / 255;
      const b = imageData.data[imageIndex + 2] / 255;
      
      points.push({
        position: { x: worldX, y: worldY, z: worldZ },
        color: { r, g, b },
        normal: { x: 0, y: 0, z: 1 }, // Will be calculated later
      });
    }
  }
  
  return { points };
}
```

### Step 5: Ground Plane Detection

```typescript
function detectGroundPlane(
  pointCloud: PointCloud,
  horizonPercent: number
): Plane {
  // Use RANSAC to fit plane to bottom points
  // Assume ground plane is where horizon intersects frame
  
  // Filter points below horizon line
  const groundPoints = pointCloud.points.filter(p => {
    // Convert 3D point back to screen space to check if below horizon
    const screenY = -p.position.y / (Math.tan(fovVRad / 2) * Math.abs(p.position.z)) / 2 + 0.5;
    return screenY > (horizonPercent / 100);
  });
  
  // Fit plane using RANSAC or least squares
  // For simplicity, assume horizontal plane at average Y of ground points
  const avgY = groundPoints.reduce((sum, p) => sum + p.position.y, 0) / groundPoints.length;
  
  return {
    normal: { x: 0, y: 1, z: 0 }, // Pointing up
    point: { x: 0, y: avgY, z: 0 },
    equation: { a: 0, b: 1, c: 0, d: -avgY }, // 0x + 1y + 0z = avgY
  };
}
```

---

## Maximal Implementation (Advanced Features)

### 1. Multi-Frame Temporal Tracking

Use Video Intelligence API to track objects across frames:

```typescript
async function trackObjectsInVideo(
  videoUrl: string
): Promise<ObjectTrack[]> {
  const videoClient = new VideoIntelligenceServiceClient({
    credentials: JSON.parse(
      Buffer.from(process.env.GOOGLE_SA_KEY_BASE64!, 'base64').toString('utf-8')
    ),
  });

  const [operation] = await videoClient.annotateVideo({
    inputUri: videoUrl, // gs:// Cloud Storage URL
    features: ['OBJECT_TRACKING'],
  });

  const [response] = await operation.promise();
  
  return response.annotationResults[0].objectAnnotations.map(track => ({
    entity: track.entity.description,
    confidence: track.confidence,
    frames: track.frames.map(frame => ({
      timestamp: frame.timeOffset.seconds + frame.timeOffset.nanos / 1e9,
      boundingBox: frame.normalizedBoundingBox,
    })),
  }));
}
```

### 2. Semantic Scene Understanding with Gemini

Use Vertex AI Gemini for high-level spatial reasoning:

```typescript
async function analyzeSceneSpatially(
  imageDataUrl: string
): Promise<SceneSpatialAnalysis> {
  const prompt = `Analyze this image and provide:
1. Spatial relationships between objects (e.g., "person in front of car")
2. Estimated camera height from ground
3. Estimated distances between key objects
4. Ground plane orientation (flat, sloped, uneven)
5. Depth layers (foreground, midground, background)
6. Occlusion relationships

Provide response in JSON format.`;

  // Use Gemini multimodal
  const response = await generateText({
    model: 'gemini-2.0-flash-exp',
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image', image: imageDataUrl }
        ]
      }
    ]
  });

  return JSON.parse(response.text);
}
```

### 3. Camera Pose Estimation from Vanishing Points

Enhance your existing horizon/VP system:

```typescript
function estimateCameraPoseFromVanishingPoints(
  horizonLinePercent: number,
  vanishingPointPercent: number,
  verticalVanishingPoint: { x: number, y: number } | null,
  camera: CameraAttributes
): CameraPose {
  const vFov = camera.calculatedVFov || 37;
  const hFov = camera.calculatedHFov || 54;
  
  // Tilt from horizon position
  const horizonOffsetFromCenter = (horizonLinePercent - 50) / 100; // -0.5 to 0.5
  const tiltDeg = -horizonOffsetFromCenter * vFov;
  
  // Pan from horizontal VP
  const vpOffsetFromCenter = (vanishingPointPercent - 50) / 100;
  const panDeg = -vpOffsetFromCenter * hFov;
  
  // Roll from vertical VP (if available)
  let rollDeg = 0;
  if (verticalVanishingPoint) {
    // Calculate roll angle from vertical VP position
    const dx = verticalVanishingPoint.x - 0.5;
    const dy = verticalVanishingPoint.y - 0.5;
    rollDeg = Math.atan2(dx, dy) * (180 / Math.PI);
  }
  
  // Height from ground can be estimated from horizon position
  // Lower horizon = higher camera
  const estimatedHeightMeters = (100 - horizonLinePercent) / 100 * 3.0; // 0-3m range
  
  return {
    position: {
      x: camera.position?.x || 0,
      y: estimatedHeightMeters,
      z: camera.position?.z || 5,
    },
    rotation: {
      tilt: tiltDeg,
      pan: panDeg,
      roll: rollDeg,
    },
    confidence: verticalVanishingPoint ? 0.9 : 0.7,
  };
}
```

### 4. Depth Map Refinement with Object Constraints

Improve depth estimation using object detection:

```typescript
function refineDepthWithObjects(
  depthMap: DepthMap,
  objects: DetectedObject[],
  knownObjectSizes: Map<string, number> // e.g., "Person" -> 1.7m height
): DepthMap {
  const refinedDepth = new Float32Array(depthMap.data);
  
  objects.forEach(obj => {
    // If we know the real-world size of an object
    const knownHeight = knownObjectSizes.get(obj.name);
    if (!knownHeight) return;
    
    // Calculate what the depth should be given the object's pixel height
    const pixelHeight = obj.boundingBox.height * depthMap.height;
    const fovVRad = THREE.MathUtils.degToRad(37); // From camera
    
    // Reverse projection: depth = realHeight / (2 * tan(fov/2) * pixelHeight / imageHeight)
    const refinedDepth = knownHeight / (2 * Math.tan(fovVRad / 2) * (pixelHeight / depthMap.height));
    
    // Update depth map pixels within object bounding box
    for (let y = Math.floor(obj.boundingBox.y * depthMap.height);
         y < Math.ceil((obj.boundingBox.y + obj.boundingBox.height) * depthMap.height);
         y++) {
      for (let x = Math.floor(obj.boundingBox.x * depthMap.width);
           x < Math.ceil((obj.boundingBox.x + obj.boundingBox.width) * depthMap.width);
           x++) {
        const idx = y * depthMap.width + x;
        refinedDepth[idx] = refinedDepth; // Override with refined depth
      }
    }
  });
  
  return { ...depthMap, data: refinedDepth };
}
```

### 5. 3D Mesh Generation (Optional)

Convert point cloud to mesh using Marching Cubes or Poisson Surface Reconstruction:

```typescript
function generateMeshFromPointCloud(
  pointCloud: PointCloud
): Mesh {
  // Use a library like three.js or implement Poisson reconstruction
  // This is computationally intensive, consider doing server-side
  
  // Simplified: Create triangles from neighboring points
  const vertices: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];
  
  // ... mesh generation algorithm ...
  
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
    normals: new Float32Array(normals),
  };
}
```

---

## Integration with Scene Camera Delta

Once you have 3D scene data, integrate with your camera calibration system:

```typescript
function integrateWithCameraDeltas(
  scene3D: Scene3D,
  cameraOriginal: CameraAttributes,
  cameraCurrent: CameraAttributes
): IntegratedScene {
  // Calculate camera differential
  const differential = computeCameraDifferential(cameraOriginal, cameraCurrent);
  
  // Transform 3D objects based on camera movement
  const transformedObjects = scene3D.objects.map(obj => {
    // Apply rotation matrix for camera pan/tilt/roll changes
    const rotated = applyRotation(
      obj.position3D,
      differential.rotation.pan.delta,
      differential.rotation.tilt.delta,
      differential.rotation.roll.delta
    );
    
    // Apply translation for camera position changes
    const translated = {
      x: rotated.x - differential.position.x.delta,
      y: rotated.y - differential.position.y.delta,
      z: rotated.z - differential.position.z.delta,
    };
    
    // Scale based on focal length change
    const focalLengthScale = cameraCurrent.focalLength / cameraOriginal.focalLength;
    const scaled = {
      x: translated.x * focalLengthScale,
      y: translated.y * focalLengthScale,
      z: translated.z,
    };
    
    return {
      ...obj,
      position3D: scaled,
    };
  });
  
  // Update ground truth frame position based on new camera
  const gtFrame = updateGroundTruthFrame(
    cameraOriginal.groundTruthFrame,
    differential
  );
  
  return {
    objects: transformedObjects,
    pointCloud: scene3D.pointCloud,
    groundPlane: scene3D.groundPlane,
    camera: cameraCurrent,
    groundTruthFrame: gtFrame,
  };
}
```

---

## Complete End-to-End Pipeline

```typescript
async function lift2DFrameTo3D(
  imageDataUrl: string,
  camera: CameraAttributes,
  horizonPercent: number,
  vanishingPointPercent: number
): Promise<Scene3D> {
  // Step 1: Generate depth map (Hugging Face)
  console.log('[v0] Generating depth map...');
  const depthMap = await generateDepthMap(imageDataUrl);
  
  // Step 2: Detect objects (Cloud Vision API)
  console.log('[v0] Detecting objects...');
  const objects2D = await detectObjects(imageDataUrl);
  
  // Step 3: Optional - Semantic understanding (Gemini)
  console.log('[v0] Analyzing scene spatially...');
  const semanticAnalysis = await analyzeSceneSpatially(imageDataUrl);
  
  // Step 4: Lift objects to 3D using depth map
  console.log('[v0] Lifting objects to 3D...');
  const objects3D = liftObjectsTo3D(objects2D, depthMap, camera);
  
  // Step 5: Create point cloud
  console.log('[v0] Creating point cloud...');
  const imageData = await loadImageData(imageDataUrl);
  const pointCloud = createPointCloud(depthMap, imageData, camera, 8);
  
  // Step 6: Detect ground plane
  console.log('[v0] Detecting ground plane...');
  const groundPlane = detectGroundPlane(pointCloud, horizonPercent);
  
  // Step 7: Refine depths with known object sizes
  console.log('[v0] Refining depth estimates...');
  const knownSizes = new Map([
    ['Person', 1.7],
    ['Car', 1.5],
    ['Door', 2.0],
  ]);
  const refinedDepthMap = refineDepthWithObjects(depthMap, objects3D, knownSizes);
  
  // Step 8: Estimate camera pose from vanishing points
  console.log('[v0] Estimating camera pose...');
  const cameraPose = estimateCameraPoseFromVanishingPoints(
    horizonPercent,
    vanishingPointPercent,
    null, // No vertical VP yet
    camera
  );
  
  return {
    objects: objects3D,
    pointCloud,
    depthMap: refinedDepthMap,
    groundPlane,
    cameraPose,
    semanticAnalysis,
  };
}
```

---

## Data Structures

```typescript
interface DepthMap {
  width: number;
  height: number;
  data: Float32Array; // Normalized depth values 0-1
  min: number; // Minimum metric depth in meters
  max: number; // Maximum metric depth in meters
}

interface Point3D {
  position: { x: number; y: number; z: number };
  color: { r: number; g: number; b: number };
  normal: { x: number; y: number; z: number };
}

interface PointCloud {
  points: Point3D[];
}

interface Plane {
  normal: { x: number; y: number; z: number };
  point: { x: number; y: number; z: number };
  equation: { a: number; b: number; c: number; d: number };
}

interface DetectedObject3D extends DetectedObject {
  position3D: { x: number; y: number; z: number };
  estimatedDepth: number; // Metric depth in meters
  estimatedSize: { width: number; height: number; depth: number };
}

interface Scene3D {
  objects: DetectedObject3D[];
  pointCloud: PointCloud;
  depthMap: DepthMap;
  groundPlane: Plane;
  cameraPose: CameraPose;
  semanticAnalysis?: SceneSpatialAnalysis;
}

interface CameraPose {
  position: { x: number; y: number; z: number };
  rotation: { tilt: number; pan: number; roll: number };
  confidence: number; // 0-1
}
```

---

## Environment Variable Setup

Ensure these are configured in Vercel:

```bash
# Hugging Face (PRIMARY DEPTH SOURCE)
Hugging_Face_Depth_Anything_3_API_Key=hf_xxxxx

# Google Cloud Platform (Service Account JSON as base64)
GOOGLE_SA_KEY_BASE64=<base64-encoded-json>

# Or individual GCP credentials
GOOGLE_CLOUD_PROJECT_ID=your-project-id
GOOGLE_CLOUD_CLIENT_EMAIL=service-account@project.iam.gserviceaccount.com
GOOGLE_CLOUD_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYourKey\n-----END PRIVATE KEY-----"
```

---

## Performance Considerations

1. **Depth Map Resolution**: Higher resolution = better quality but slower
   - Recommended: 512x512 for real-time, 1024x1024 for high quality

2. **Point Cloud Stride**: Sample every Nth pixel
   - stride=1: ~250K points (very dense, slow)
   - stride=4: ~15K points (good balance)
   - stride=8: ~4K points (fast, lower quality)

3. **API Latency**:
   - Depth Anything: 2-5 seconds per image
   - Cloud Vision: 1-2 seconds per image
   - Gemini: 3-7 seconds per image
   - **Total: 6-14 seconds for full pipeline**

4. **Caching**: Cache depth maps and object detection results for repeated frames

---

## Known Limitations

1. **Depth Scale Ambiguity**: Monocular depth is relative, not absolute metric
   - Mitigation: Use focus distance and known object sizes to scale

2. **Occlusion Handling**: Depth maps don't handle thin structures well
   - Mitigation: Use object detection to identify occluding objects

3. **Dynamic Scenes**: Moving objects create temporal inconsistencies
   - Mitigation: Use Video Intelligence API for tracking

4. **Low Texture Areas**: Depth estimation fails on uniform surfaces (sky, walls)
   - Mitigation: Use semantic segmentation to identify and fill these regions

5. **No True 3D Geometry**: This is 2.5D (depth map), not full 3D mesh
   - Mitigation: Generate mesh using Poisson reconstruction if needed

---

## Next Steps

1. ✅ Implement `generateDepthMap()` with Hugging Face API
2. ✅ Enhance `detectObjects()` with Cloud Vision API
3. ✅ Create `liftObjectsTo3D()` function
4. ✅ Build `createPointCloud()` function
5. ✅ Integrate with existing camera delta system
6. ✅ Add UI controls for depth visualization
7. ✅ Test with sample frames
8. ⚠️ Optimize performance (caching, lower resolution, stride)
9. ⚠️ Add temporal tracking for video sequences
10. ⚠️ Refine depth with known object constraints

---

## Testing Strategy

```typescript
// Test with a simple scene
const testScene = {
  image: 'data:image/jpeg;base64,...',
  camera: {
    focalLength: 50,
    aperture: 2.8,
    focusDistance: 5,
    sensorWidth: 36,
    sensorHeight: 24,
    position: { x: 0, y: 1.6, z: 5 },
    rotation: { pan: 0, tilt: 0, roll: 0 },
  },
  groundTruth: {
    horizonPercent: 60, // Camera tilted down slightly
    vanishingPointPercent: 50, // Centered
  }
};

const scene3D = await lift2DFrameTo3D(
  testScene.image,
  testScene.camera,
  testScene.groundTruth.horizonPercent,
  testScene.groundTruth.vanishingPointPercent
);

console.log('3D Scene:', scene3D);
console.log('Objects:', scene3D.objects.map(o => ({
  name: o.name,
  depth: o.estimatedDepth.toFixed(2) + 'm',
  position: o.position3D
})));
```

---

## Summary

**Bare Minimum:**
- Depth Anything API → Depth Map
- Cloud Vision API → Object Detection
- Combine → 3D Object Positions
- Feed into Camera Delta System

**Maximal:**
- Add Gemini for semantic understanding
- Add Video Intelligence for temporal tracking
- Refine depths with known object sizes
- Generate full point clouds and meshes
- Integrate multiple frames for better accuracy

This system will give you true 3D scene understanding that feeds perfectly into your existing camera calibration and rectification functions.
