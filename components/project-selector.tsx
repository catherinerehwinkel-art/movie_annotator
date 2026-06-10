"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  FolderOpen,
  Trash2,
  Copy,
  Edit,
  AlertTriangle,
  RefreshCw,
  MoreVertical,
  Clock,
  Layers,
  MessageSquare,
  Download,
  Upload,
  Info,
  X,
  Sparkles,
  Play,
  GitFork,
} from "lucide-react"
import type { Project } from "@/lib/project-storage"
import {
  getAllProjects,
  deleteProject,
  duplicateProject,
  renameProject,
  projectNeedsUpdate,
  applyCodebaseUpdate,
  getCurrentCodebaseVersion,
  exportProject,
  importProject,
  createProjectFromImport,
  downloadDemoPackage,
} from "@/lib/project-storage"
import { fetchDemoProjectIndex, fetchDemoProject, forkDemoProject, type DemoProjectMeta } from "@/lib/demo-projects"

interface ProjectSelectorProps {
  onLoadProject: (project: Project, isReadOnly?: boolean) => void
}

export function ProjectSelector({ onLoadProject }: ProjectSelectorProps) {
  const [projects, setProjects] = useState<Project[]>([])
  const [demoProjects, setDemoProjects] = useState<DemoProjectMeta[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>("")
  const [selectedDemoId, setSelectedDemoId] = useState<string>("")
  const [showRenameDialog, setShowRenameDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [showUpdateDialog, setShowUpdateDialog] = useState(false)
  const [exportingDemo, setExportingDemo] = useState(false)
  const [newName, setNewName] = useState("")
  const [projectToAction, setProjectToAction] = useState<Project | null>(null)
  const [showStorageNotice, setShowStorageNotice] = useState(true)
  const [loadingDemo, setLoadingDemo] = useState(false)

  useEffect(() => {
    loadProjects()
    loadDemoProjects()
    const dismissed = localStorage.getItem("storage-notice-dismissed")
    if (dismissed) {
      setShowStorageNotice(false)
    }
  }, [])

  const dismissStorageNotice = () => {
    setShowStorageNotice(false)
    localStorage.setItem("storage-notice-dismissed", "true")
  }

  const loadProjects = () => {
    const allProjects = getAllProjects()
    setProjects(allProjects)
  }

  const loadDemoProjects = async () => {
    const index = await fetchDemoProjectIndex()
    if (index) {
      setDemoProjects(index.demoProjects)
    }
  }

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp)
    const now = new Date()
    const diff = now.getTime() - timestamp

    if (diff < 60000) return "Just now"
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`

    return date.toLocaleDateString()
  }

  const handleLoadProject = () => {
    const project = projects.find((p) => p.id === selectedProjectId)
    if (!project) return

    if (projectNeedsUpdate(project)) {
      setProjectToAction(project)
      setShowUpdateDialog(true)
    } else {
      onLoadProject(project)
    }
  }

  const handleLoadWithUpdate = () => {
    if (!projectToAction) return
    const updated = applyCodebaseUpdate(projectToAction.id)
    if (updated) {
      loadProjects()
      onLoadProject(updated)
    }
    setShowUpdateDialog(false)
    setProjectToAction(null)
  }

  const handleLoadWithoutUpdate = () => {
    if (!projectToAction) return
    onLoadProject(projectToAction)
    setShowUpdateDialog(false)
    setProjectToAction(null)
  }

  const handleLoadDemo = async () => {
    const demo = demoProjects.find((d) => d.id === selectedDemoId)
    if (!demo) return

    setLoadingDemo(true)
    const project = await fetchDemoProject(demo.file)
    setLoadingDemo(false)

    if (project) {
      // Load as read-only initially
      onLoadProject(project, true)
    }
  }

  const handleForkDemo = async () => {
    const demo = demoProjects.find((d) => d.id === selectedDemoId)
    if (!demo) return

    setLoadingDemo(true)
    const project = await fetchDemoProject(demo.file)
    setLoadingDemo(false)

    if (project) {
      const forkedProject = forkDemoProject(project)
      const saved = createProjectFromImport(forkedProject)
      if (saved) {
        loadProjects()
        onLoadProject(saved, false)
      }
    }
  }

  const handleRename = () => {
    if (!projectToAction || !newName.trim()) return
    renameProject(projectToAction.id, newName.trim())
    loadProjects()
    setShowRenameDialog(false)
    setProjectToAction(null)
    setNewName("")
  }

  const handleDelete = () => {
    if (!projectToAction) return
    deleteProject(projectToAction.id)
    loadProjects()
    setShowDeleteDialog(false)
    setProjectToAction(null)
    if (selectedProjectId === projectToAction.id) {
      setSelectedProjectId("")
    }
  }

  const handleDuplicate = (project: Project) => {
    duplicateProject(project.id)
    loadProjects()
  }

  const handleExport = (project: Project) => {
    const json = exportProject(project.id)
    if (!json) return

    const blob = new Blob([json], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${project.name.replace(/[^a-z0-9]/gi, "_")}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImport = async () => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = ".json"
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return

      const text = await file.text()
      const imported = importProject(text)
      if (imported) {
        loadProjects()
        setSelectedProjectId(imported.id)
      }
    }
    input.click()
  }

  const handleExportAsDemo = async (project: Project) => {
    setExportingDemo(true)
    try {
      await downloadDemoPackage(project.id)
    } finally {
      setExportingDemo(false)
    }
  }

  const selectedProject = projects.find((p) => p.id === selectedProjectId)
  const selectedDemo = demoProjects.find((d) => d.id === selectedDemoId)

  return (
    <div className="mt-6 space-y-4">
      {showStorageNotice && (
        <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-sm">
          <div className="flex items-start gap-2">
            <Info className="h-4 w-4 text-amber-500 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <p className="font-medium text-amber-500">Projects are stored locally</p>
              <p className="text-xs text-muted-foreground mt-1">
                Your projects are saved in your browser. Use <strong>Export</strong> to save as a file, or try a{" "}
                <strong>Demo Project</strong> below to explore features instantly.
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
              onClick={dismissStorageNotice}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </div>
      )}

      {/* Demo Projects Section */}
      {demoProjects.length > 0 && (
        <div className="p-4 rounded-lg border border-primary/30 bg-primary/5">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">Demo Projects</span>
            <span className="text-xs text-muted-foreground">(Try instantly)</span>
          </div>

          <div className="flex gap-2">
            <Select value={selectedDemoId} onValueChange={setSelectedDemoId}>
              <SelectTrigger className="flex-1 bg-background">
                <SelectValue placeholder="Select a demo project..." />
              </SelectTrigger>
              <SelectContent>
                {demoProjects.map((demo) => (
                  <SelectItem key={demo.id} value={demo.id}>
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-3 w-3 text-primary" />
                      <span>{demo.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button onClick={handleLoadDemo} disabled={!selectedDemoId || loadingDemo} size="sm" variant="outline">
              <Play className="mr-1 h-3 w-3" />
              Preview
            </Button>

            <Button onClick={handleForkDemo} disabled={!selectedDemoId || loadingDemo} size="sm">
              <GitFork className="mr-1 h-3 w-3" />
              Fork & Edit
            </Button>
          </div>

          {selectedDemo && (
            <div className="mt-3 p-2 rounded bg-background/50 text-xs text-muted-foreground">
              <p className="mb-1">{selectedDemo.description}</p>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1">
                  <Layers className="h-3 w-3" />
                  {selectedDemo.frameCount} frames
                </div>
                <div className="flex items-center gap-1">
                  <MessageSquare className="h-3 w-3" />
                  {selectedDemo.annotationCount} annotations
                </div>
                {selectedDemo.hasAnalysis && (
                  <div className="flex items-center gap-1 text-primary">
                    <Sparkles className="h-3 w-3" />
                    AI Analysis included
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* User Projects Section */}
      <div className="p-4 rounded-lg border border-border bg-card/50">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Your Projects</span>
            <span className="text-xs text-muted-foreground">({projects.length})</span>
          </div>
          <Button variant="ghost" size="sm" onClick={handleImport} className="h-7 text-xs">
            <Upload className="mr-1 h-3 w-3" />
            Import
          </Button>
        </div>

        {projects.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-4">
            <FolderOpen className="mx-auto h-6 w-6 mb-2 opacity-50" />
            <p className="text-xs">No saved projects yet</p>
            <p className="text-xs mt-1">Upload a video or try a demo project above</p>
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="flex-1 bg-background">
                  <SelectValue placeholder="Select a project..." />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      <div className="flex items-center gap-2">
                        <span className="truncate max-w-[180px]">{project.name}</span>
                        {projectNeedsUpdate(project) && (
                          <AlertTriangle className="h-3 w-3 text-yellow-500 flex-shrink-0" />
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button onClick={handleLoadProject} disabled={!selectedProjectId} size="sm">
                Open
              </Button>

              {selectedProject && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="px-2">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => {
                        setProjectToAction(selectedProject)
                        setNewName(selectedProject.name)
                        setShowRenameDialog(true)
                      }}
                    >
                      <Edit className="mr-2 h-4 w-4" />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDuplicate(selectedProject)}>
                      <Copy className="mr-2 h-4 w-4" />
                      Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport(selectedProject)}>
                      <Download className="mr-2 h-4 w-4" />
                      Export
                    </DropdownMenuItem>
                    {/* Export as Demo Package */}
                    <DropdownMenuItem onClick={() => handleExportAsDemo(selectedProject)} disabled={exportingDemo}>
                      <Sparkles className="mr-2 h-4 w-4" />
                      {exportingDemo ? "Exporting..." : "Export as Demo Package"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        setProjectToAction(selectedProject)
                        setShowDeleteDialog(true)
                      }}
                      className="text-red-500"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {selectedProject && (
              <div className="mt-3 p-2 rounded bg-muted/50 text-xs text-muted-foreground">
                <div className="flex items-center gap-4 flex-wrap">
                  <div className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDate(selectedProject.updatedAt)}
                  </div>
                  <div className="flex items-center gap-1">
                    <Layers className="h-3 w-3" />
                    {selectedProject.totalFrames} frames
                  </div>
                  <div className="flex items-center gap-1">
                    <MessageSquare className="h-3 w-3" />
                    {selectedProject.totalAnnotations} annotations
                  </div>
                  {projectNeedsUpdate(selectedProject) && (
                    <div className="flex items-center gap-1 text-yellow-500">
                      <AlertTriangle className="h-3 w-3" />
                      Update available
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Dialogs */}
      <Dialog open={showRenameDialog} onOpenChange={setShowRenameDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename Project</DialogTitle>
            <DialogDescription>Enter a new name for this project.</DialogDescription>
          </DialogHeader>
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Project name..."
            onKeyDown={(e) => e.key === "Enter" && handleRename()}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowRenameDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleRename} disabled={!newName.trim()}>
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Project</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{projectToAction?.name}"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowDeleteDialog(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showUpdateDialog} onOpenChange={setShowUpdateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RefreshCw className="h-5 w-5 text-primary" />
              Codebase Update Available
            </DialogTitle>
            <DialogDescription>
              This project was created with an older version ({projectToAction?.codebaseVersion}). The current version
              is {getCurrentCodebaseVersion()}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="p-3 rounded-lg bg-primary/10 border border-primary/20">
              <p className="font-medium text-primary mb-1">Apply Update</p>
              <p className="text-muted-foreground text-xs">
                Updates the project to use the latest features and fixes. Recommended for most users.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-muted border border-border">
              <p className="font-medium mb-1">Keep Original</p>
              <p className="text-muted-foreground text-xs">
                Load the project without updating. Some features may not work as expected.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowUpdateDialog(false)}>
              Cancel
            </Button>
            <Button variant="outline" onClick={handleLoadWithoutUpdate}>
              Keep Original
            </Button>
            <Button onClick={handleLoadWithUpdate}>Apply Update</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
