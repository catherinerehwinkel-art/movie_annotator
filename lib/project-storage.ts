import type { VideoFrame, Annotation, CutPoint, Shot, SceneAnalysis } from "./types"

export interface Project {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  codebaseVersion: string // Track which codebase version created this

  // Video/Image data
  sourceType: "video" | "images"
  frames: VideoFrame[]
  cutPoints: CutPoint[]
  shots: Shot[]

  // User annotations
  annotations: Annotation[]

  // Frame analyses (keyed by frameId)
  frameAnalyses: Record<string, SceneAnalysis>

  // Scene description (if available)
  sceneDescription?: {
    provider: string
    analysis: SceneAnalysis
    timestamp: number
  }

  // Metadata
  totalFrames: number
  totalAnnotations: number
  lastViewedFrameId?: string
}

interface ProjectStore {
  projects: Project[]
  version: number
}

const PROJECT_STORE_KEY = "movie-annotator-projects"
const STORE_VERSION = 1
const CURRENT_CODEBASE_VERSION = "v69" // Update this when making breaking changes
const MAX_PROJECTS = 20

// Get all projects from storage
export function getProjectStore(): ProjectStore {
  if (typeof window === "undefined") {
    return { projects: [], version: STORE_VERSION }
  }

  try {
    const stored = localStorage.getItem(PROJECT_STORE_KEY)
    if (!stored) {
      return { projects: [], version: STORE_VERSION }
    }

    const store = JSON.parse(stored) as ProjectStore

    // Handle version migration if needed
    if (store.version !== STORE_VERSION) {
      console.log("[v0] Migrating project store from version", store.version, "to", STORE_VERSION)
      return { projects: store.projects || [], version: STORE_VERSION }
    }

    return store
  } catch (error) {
    console.error("[v0] Failed to load project store:", error)
    return { projects: [], version: STORE_VERSION }
  }
}

// Save project store
function saveProjectStore(store: ProjectStore): void {
  if (typeof window === "undefined") return

  try {
    // Limit number of projects
    if (store.projects.length > MAX_PROJECTS) {
      store.projects.sort((a, b) => b.updatedAt - a.updatedAt)
      store.projects = store.projects.slice(0, MAX_PROJECTS)
    }

    localStorage.setItem(PROJECT_STORE_KEY, JSON.stringify(store))
  } catch (error) {
    console.error("[v0] Failed to save project store:", error)

    // If storage is full, try to remove oldest project and retry
    if (error instanceof DOMException && error.name === "QuotaExceededError") {
      store.projects.sort((a, b) => b.updatedAt - a.updatedAt)
      store.projects = store.projects.slice(0, Math.floor(store.projects.length / 2))
      try {
        localStorage.setItem(PROJECT_STORE_KEY, JSON.stringify(store))
      } catch {
        console.error("[v0] Failed to save even after reducing projects")
      }
    }
  }
}

// Get all projects (sorted by most recent)
export function getAllProjects(): Project[] {
  const store = getProjectStore()
  return store.projects.sort((a, b) => b.updatedAt - a.updatedAt)
}

// Get a specific project by ID
export function getProject(projectId: string): Project | null {
  const store = getProjectStore()
  return store.projects.find((p) => p.id === projectId) || null
}

// Create a new project
export function createProject(
  name: string,
  sourceType: "video" | "images",
  frames: VideoFrame[],
  cutPoints: CutPoint[],
  shots: Shot[],
  annotations: Annotation[] = [],
): Project {
  const now = Date.now()
  const project: Project = {
    id: `project-${now}-${Math.random().toString(36).substr(2, 9)}`,
    name,
    createdAt: now,
    updatedAt: now,
    codebaseVersion: CURRENT_CODEBASE_VERSION,
    sourceType,
    frames,
    cutPoints,
    shots,
    annotations,
    frameAnalyses: {},
    totalFrames: frames.length,
    totalAnnotations: annotations.length,
  }

  const store = getProjectStore()
  store.projects.push(project)
  saveProjectStore(store)

  console.log("[v0] Created new project:", project.id, project.name)
  return project
}

// Update an existing project
export function updateProject(projectId: string, updates: Partial<Project>): Project | null {
  const store = getProjectStore()
  const index = store.projects.findIndex((p) => p.id === projectId)

  if (index === -1) {
    console.error("[v0] Project not found:", projectId)
    return null
  }

  const project = store.projects[index]
  const updated: Project = {
    ...project,
    ...updates,
    updatedAt: Date.now(),
    totalFrames: updates.frames?.length ?? project.totalFrames,
    totalAnnotations: updates.annotations?.length ?? project.totalAnnotations,
  }

  store.projects[index] = updated
  saveProjectStore(store)

  console.log("[v0] Updated project:", projectId)
  return updated
}

// Save annotations for a project
export function saveProjectAnnotations(projectId: string, annotations: Annotation[]): void {
  updateProject(projectId, { annotations, totalAnnotations: annotations.length })
}

// Save frame analysis for a project
export function saveProjectFrameAnalysis(projectId: string, frameId: string, analysis: SceneAnalysis): void {
  const project = getProject(projectId)
  if (!project) return

  const frameAnalyses = { ...project.frameAnalyses, [frameId]: analysis }
  updateProject(projectId, { frameAnalyses })
}

// Save scene description for a project
export function saveProjectSceneDescription(projectId: string, provider: string, analysis: SceneAnalysis): void {
  updateProject(projectId, {
    sceneDescription: {
      provider,
      analysis,
      timestamp: Date.now(),
    },
  })
}

// Delete a project
export function deleteProject(projectId: string): boolean {
  const store = getProjectStore()
  const index = store.projects.findIndex((p) => p.id === projectId)

  if (index === -1) return false

  store.projects.splice(index, 1)
  saveProjectStore(store)

  console.log("[v0] Deleted project:", projectId)
  return true
}

// Duplicate a project
export function duplicateProject(projectId: string, newName?: string): Project | null {
  const original = getProject(projectId)
  if (!original) return null

  const now = Date.now()
  const duplicate: Project = {
    ...original,
    id: `project-${now}-${Math.random().toString(36).substr(2, 9)}`,
    name: newName || `${original.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
    codebaseVersion: CURRENT_CODEBASE_VERSION,
  }

  const store = getProjectStore()
  store.projects.push(duplicate)
  saveProjectStore(store)

  console.log("[v0] Duplicated project:", projectId, "->", duplicate.id)
  return duplicate
}

// Check if project needs codebase update
export function projectNeedsUpdate(project: Project): boolean {
  return project.codebaseVersion !== CURRENT_CODEBASE_VERSION
}

// Apply codebase update to a project
export function applyCodebaseUpdate(projectId: string): Project | null {
  return updateProject(projectId, { codebaseVersion: CURRENT_CODEBASE_VERSION })
}

// Get current codebase version
export function getCurrentCodebaseVersion(): string {
  return CURRENT_CODEBASE_VERSION
}

// Rename a project
export function renameProject(projectId: string, newName: string): Project | null {
  return updateProject(projectId, { name: newName })
}

// Export project as JSON (for backup/sharing)
export function exportProject(projectId: string): string | null {
  const project = getProject(projectId)
  if (!project) return null
  return JSON.stringify(project, null, 2)
}

// Import project from JSON
export function importProject(jsonString: string): Project | null {
  try {
    const project = JSON.parse(jsonString) as Project

    // Generate new ID to avoid conflicts
    const now = Date.now()
    project.id = `project-${now}-${Math.random().toString(36).substr(2, 9)}`
    project.createdAt = now
    project.updatedAt = now
    project.name = `${project.name} (Imported)`

    const store = getProjectStore()
    store.projects.push(project)
    saveProjectStore(store)

    console.log("[v0] Imported project:", project.id)
    return project
  } catch (error) {
    console.error("[v0] Failed to import project:", error)
    return null
  }
}

// Create project from import without modifying name
export function createProjectFromImport(project: Project): Project | null {
  try {
    const store = getProjectStore()
    store.projects.push(project)
    saveProjectStore(store)
    console.log("[v0] Created project from import:", project.id)
    return project
  } catch (error) {
    console.error("[v0] Failed to create project:", error)
    return null
  }
}

export interface DemoPackageFrame {
  id: string
  timestamp: number
  filename: string
  dataUrl: string // base64 image data
}

export interface DemoPackage {
  project: Project
  frames: DemoPackageFrame[]
  instructions: string
}

// Export project as demo package with frame images
export async function exportProjectAsDemo(projectId: string): Promise<DemoPackage | null> {
  const project = getProject(projectId)
  if (!project) return null

  const frames: DemoPackageFrame[] = []
  const sanitizedName = project.name.replace(/[^a-z0-9]/gi, "-").toLowerCase()

  // Process each frame
  for (let i = 0; i < project.frames.length; i++) {
    const frame = project.frames[i]
    const filename = `${sanitizedName}-frame-${i + 1}.jpg`

    frames.push({
      id: frame.id,
      timestamp: frame.timestamp,
      filename,
      dataUrl: frame.imageUrl || frame.thumbnailUrl || "",
    })
  }

  // Create modified project for demo (with updated image paths)
  const demoProject: Project = {
    ...project,
    id: `demo-${sanitizedName}`,
    frames: project.frames.map((frame, i) => ({
      ...frame,
      imageUrl: `/demo-frames/${sanitizedName}-frame-${i + 1}.jpg`,
      thumbnailUrl: `/demo-frames/${sanitizedName}-frame-${i + 1}.jpg`,
      isCached: true,
    })),
  }

  const instructions = `
# Demo Package Export Instructions

## Files included:
1. ${sanitizedName}-demo.json - Project data file
2. ${frames.length} frame images (${sanitizedName}-frame-*.jpg)

## To add this as a bundled demo project:

### Step 1: Add frame images
Copy all frame images to: public/demo-frames/

### Step 2: Add project JSON
Copy ${sanitizedName}-demo.json to: public/demo-projects/

### Step 3: Update demo index
Edit public/demo-projects/index.json and add:
{
  "id": "${demoProject.id}",
  "name": "${project.name}",
  "description": "Your description here",
  "file": "/demo-projects/${sanitizedName}-demo.json",
  "frameCount": ${project.frames.length},
  "annotationCount": ${project.annotations.length},
  "hasAnalysis": ${Object.keys(project.frameAnalyses).length > 0}
}

### Step 4: Rebuild and deploy
The demo project will now be available to all users on the published site.
`

  return {
    project: demoProject,
    frames,
    instructions,
  }
}

// Download demo package as ZIP
export async function downloadDemoPackage(projectId: string): Promise<boolean> {
  const pkg = await exportProjectAsDemo(projectId)
  if (!pkg) return false

  const sanitizedName = pkg.project.name.replace(/[^a-z0-9]/gi, "-").toLowerCase()

  // Create a simple multi-file download approach
  // First, download the project JSON
  const projectBlob = new Blob([JSON.stringify(pkg.project, null, 2)], { type: "application/json" })
  const projectUrl = URL.createObjectURL(projectBlob)
  const projectLink = document.createElement("a")
  projectLink.href = projectUrl
  projectLink.download = `${sanitizedName}-demo.json`
  projectLink.click()
  URL.revokeObjectURL(projectUrl)

  // Download instructions
  const instructionsBlob = new Blob([pkg.instructions], { type: "text/markdown" })
  const instructionsUrl = URL.createObjectURL(instructionsBlob)
  const instructionsLink = document.createElement("a")
  instructionsLink.href = instructionsUrl
  instructionsLink.download = `${sanitizedName}-README.md`
  setTimeout(() => {
    instructionsLink.click()
    URL.revokeObjectURL(instructionsUrl)
  }, 500)

  // Download frame images (with delay to prevent browser blocking)
  for (let i = 0; i < pkg.frames.length; i++) {
    const frame = pkg.frames[i]
    if (frame.dataUrl && frame.dataUrl.startsWith("data:")) {
      setTimeout(
        () => {
          const link = document.createElement("a")
          link.href = frame.dataUrl
          link.download = frame.filename
          link.click()
        },
        1000 + i * 300,
      )
    }
  }

  return true
}
