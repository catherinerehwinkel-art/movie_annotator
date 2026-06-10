import type { SceneAnalysis, AnalysisProvider } from "./types"

export interface CachedAnalysis {
  frameId: string
  imageUrl: string
  provider: AnalysisProvider | string
  analysis: SceneAnalysis
  timestamp: number
  expiresAt: number
}

interface AnalysisCacheStore {
  analyses: CachedAnalysis[]
  version: number
}

const CACHE_KEY = "movie-annotator-analysis-cache"
const CACHE_VERSION = 1
const DEFAULT_TTL = 24 * 60 * 60 * 1000 // 24 hours in milliseconds
const MAX_CACHED_ANALYSES = 50

// Initialize cache from localStorage
function getCache(): AnalysisCacheStore {
  if (typeof window === "undefined") {
    return { analyses: [], version: CACHE_VERSION }
  }

  try {
    const stored = localStorage.getItem(CACHE_KEY)
    if (!stored) {
      return { analyses: [], version: CACHE_VERSION }
    }

    const cache = JSON.parse(stored) as AnalysisCacheStore

    // Handle version migration if needed
    if (cache.version !== CACHE_VERSION) {
      return { analyses: [], version: CACHE_VERSION }
    }

    // Filter out expired entries
    const now = Date.now()
    cache.analyses = cache.analyses.filter((a) => a.expiresAt > now)

    return cache
  } catch (error) {
    console.error("[v0] Failed to load analysis cache:", error)
    return { analyses: [], version: CACHE_VERSION }
  }
}

// Save cache to localStorage
function saveCache(cache: AnalysisCacheStore): void {
  if (typeof window === "undefined") return

  try {
    // Limit cache size
    if (cache.analyses.length > MAX_CACHED_ANALYSES) {
      // Sort by timestamp and keep most recent
      cache.analyses.sort((a, b) => b.timestamp - a.timestamp)
      cache.analyses = cache.analyses.slice(0, MAX_CACHED_ANALYSES)
    }

    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch (error) {
    console.error("[v0] Failed to save analysis cache:", error)
  }
}

// Generate a simple hash for an image URL to use as a cache key
function hashImageUrl(imageUrl: string): string {
  let hash = 0
  for (let i = 0; i < imageUrl.length; i++) {
    const char = imageUrl.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return hash.toString(16)
}

// Get cached analysis for a frame
export function getCachedAnalysis(
  frameId: string,
  imageUrl: string,
  provider?: AnalysisProvider | string,
): CachedAnalysis | null {
  const cache = getCache()
  const imageHash = hashImageUrl(imageUrl)

  const match = cache.analyses.find((a) => {
    const matchesFrame = a.frameId === frameId || hashImageUrl(a.imageUrl) === imageHash
    const matchesProvider = !provider || a.provider === provider
    return matchesFrame && matchesProvider
  })

  return match || null
}

// Get all cached analyses for a frame (from different providers)
export function getAllCachedAnalyses(frameId?: string, imageUrl?: string): CachedAnalysis[] {
  const cache = getCache()

  if (!frameId && !imageUrl) {
    return cache.analyses.sort((a, b) => b.timestamp - a.timestamp)
  }

  const imageHash = imageUrl ? hashImageUrl(imageUrl) : null

  return cache.analyses.filter((a) => {
    if (frameId && a.frameId === frameId) return true
    if (imageHash && hashImageUrl(a.imageUrl) === imageHash) return true
    return false
  })
}

// Store analysis result in cache
export function cacheAnalysis(
  frameId: string,
  imageUrl: string,
  provider: AnalysisProvider | string,
  analysis: SceneAnalysis,
  ttl: number = DEFAULT_TTL,
): void {
  const cache = getCache()
  const now = Date.now()

  // Remove existing entry for same frame + provider
  const imageHash = hashImageUrl(imageUrl)
  cache.analyses = cache.analyses.filter((a) => {
    const sameFrame = a.frameId === frameId || hashImageUrl(a.imageUrl) === imageHash
    const sameProvider = a.provider === provider
    return !(sameFrame && sameProvider)
  })

  // Add new entry
  cache.analyses.push({
    frameId,
    imageUrl,
    provider,
    analysis,
    timestamp: now,
    expiresAt: now + ttl,
  })

  saveCache(cache)
}

// Clear all cached analyses
export function clearAnalysisCache(): void {
  if (typeof window === "undefined") return
  localStorage.removeItem(CACHE_KEY)
}

// Clear cached analysis for a specific frame
export function clearFrameCache(frameId: string, imageUrl?: string): void {
  const cache = getCache()
  const imageHash = imageUrl ? hashImageUrl(imageUrl) : null

  cache.analyses = cache.analyses.filter((a) => {
    if (a.frameId === frameId) return false
    if (imageHash && hashImageUrl(a.imageUrl) === imageHash) return false
    return true
  })

  saveCache(cache)
}

// Get cache statistics
export function getCacheStats(): { count: number; providers: string[]; oldestTimestamp: number | null } {
  const cache = getCache()

  const providers = [...new Set(cache.analyses.map((a) => a.provider))]
  const oldestTimestamp = cache.analyses.length > 0 ? Math.min(...cache.analyses.map((a) => a.timestamp)) : null

  return {
    count: cache.analyses.length,
    providers,
    oldestTimestamp,
  }
}

// Get most recent analysis (any frame, any provider)
export function getMostRecentAnalysis(): CachedAnalysis | null {
  const cache = getCache()
  if (cache.analyses.length === 0) return null

  return cache.analyses.reduce((latest, current) => (current.timestamp > latest.timestamp ? current : latest))
}
