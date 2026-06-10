import type { Project } from "./project-storage"

export interface DemoProjectMeta {
  id: string
  name: string
  description: string
  file: string
  thumbnail: string
  frameCount: number
  annotationCount: number
  hasAnalysis: boolean
}

export interface DemoProjectIndex {
  demoProjects: DemoProjectMeta[]
  version: number
}

// Fetch the demo projects index
export async function fetchDemoProjectIndex(): Promise<DemoProjectIndex | null> {
  try {
    const response = await fetch("/demo-projects/index.json")
    if (!response.ok) {
      return null
    }
    const contentType = response.headers.get("content-type")
    if (!contentType || !contentType.includes("application/json")) {
      return null
    }
    return await response.json()
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.log("[v0] Demo projects not available:", error)
    }
    return null
  }
}

// Fetch a specific demo project
export async function fetchDemoProject(filename: string): Promise<Project | null> {
  try {
    const response = await fetch(`/demo-projects/${filename}`)
    if (!response.ok) {
      console.error("[v0] Failed to fetch demo project:", filename)
      return null
    }
    return await response.json()
  } catch (error) {
    console.error("[v0] Failed to fetch demo project:", error)
    return null
  }
}

// Fork a demo project into local storage (creates a copy with new ID)
export function forkDemoProject(demoProject: Project): Project {
  const now = Date.now()
  return {
    ...demoProject,
    id: `project-${now}-${Math.random().toString(36).substr(2, 9)}`,
    name: demoProject.name.replace(" - Demo", "").trim() + " (My Copy)",
    createdAt: now,
    updatedAt: now,
  }
}
