"use server"

import type { AnalysisProvider, SceneAnalysis } from "@/lib/types"
import { analyzeWithGemini } from "./analyze-with-gemini"
import { analyzeSingleFrame } from "./analyze-with-google-vision"
import { analyzeMockFrame } from "./analyze-mock"
import { getGCPServiceKey } from "@/lib/gcp-api-config"

export async function analyzeWithProvider(
  imageDataUrl: string,
  provider: AnalysisProvider,
  apiKey?: string,
): Promise<SceneAnalysis> {
  console.log(`[v0] Analyzing with provider: ${provider}`)

  try {
    switch (provider) {
      case "v0-mock-testing":
        return await analyzeMockFrame()

      case "gemini":
        return await analyzeGeminiSpatial(imageDataUrl, apiKey)

      case "cloud-vision":
        return await analyzeGoogleVision(imageDataUrl, apiKey)

      case "video-intelligence":
        return await analyzeGoogleVideoIntelligence(imageDataUrl, apiKey)

      case "natural-language":
        throw new Error("Natural Language API is for text analysis, not image analysis")

      case "vertex-ai":
        return await analyzeGeminiSpatial(imageDataUrl, apiKey)

      // Legacy provider names (kept for backwards compatibility)
      case "fal-depth":
        return await analyzeFalDepth(imageDataUrl, apiKey)

      case "google-vision":
        return await analyzeGoogleVision(imageDataUrl, apiKey)

      case "google-video-intelligence":
        return await analyzeGoogleVideoIntelligence(imageDataUrl, apiKey)

      case "gpt4o-vision":
        return await analyzeGPT4oVision(imageDataUrl, apiKey)

      case "gemini-spatial":
        return await analyzeGeminiSpatial(imageDataUrl, apiKey)

      case "huggingface-dpt":
      case "huggingface-midas":
      case "huggingface-zoedepth":
        return await analyzeHuggingFace(imageDataUrl, provider, apiKey)

      case "replicate-depth":
        return await analyzeReplicateDepth(imageDataUrl, apiKey)

      case "luma-nerf":
        return await analyzeLumaNeRF(imageDataUrl, apiKey)

      case "polycam":
        return await analyzePolyCam(imageDataUrl, apiKey)

      case "instantmesh":
      case "triposr":
        return await analyze3DMesh(imageDataUrl, provider, apiKey)

      default:
        throw new Error(`Unknown provider: ${provider}`)
    }
  } catch (error) {
    console.error(`[v0] Analysis error with ${provider}:`, error)
    throw error
  }
}

async function analyzeFalDepth(imageDataUrl: string, apiKey?: string): Promise<SceneAnalysis> {
  const key = apiKey || process.env.FAL_KEY
  if (!key) {
    throw new Error("Fal AI requires an API key. Please configure it in API Keys settings.")
  }
  // TODO: Implement Fal AI depth estimation API call
  throw new Error("Fal AI integration not yet implemented.")
}

async function analyzeGoogleVision(imageDataUrl: string, apiKey?: string): Promise<SceneAnalysis> {
  const key = apiKey || getGCPServiceKey("cloud-vision")

  if (!key) {
    throw new Error("Google Vision requires GOOGLE_CLOUD_API_KEY. Please configure it in environment variables.")
  }

  const result = await analyzeSingleFrame(imageDataUrl, key)
  if (!result.success || !result.analysis) {
    throw new Error(result.error || "Google Vision analysis failed")
  }
  return result.analysis
}

async function analyzeGPT4oVision(imageDataUrl: string, apiKey?: string): Promise<SceneAnalysis> {
  // GPT-4o uses Vercel AI Gateway, no API key needed from user
  throw new Error("GPT-4o Vision integration requires OpenAI API access through Vercel AI Gateway.")
}

async function analyzeGeminiSpatial(imageDataUrl: string, apiKey?: string): Promise<SceneAnalysis> {
  const key = apiKey || getGCPServiceKey("gemini")

  const result = await analyzeWithGemini(imageDataUrl, key)

  if (result.error) {
    throw new Error(result.error)
  }

  return result.analysis
}

async function analyzeHuggingFace(imageDataUrl: string, model: string, apiKey?: string): Promise<SceneAnalysis> {
  const key = apiKey || process.env.HUGGINGFACE_API_KEY
  if (!key) {
    throw new Error(`HuggingFace ${model} requires an API key. Please configure it in API Keys settings.`)
  }
  throw new Error(`HuggingFace ${model} integration not yet implemented.`)
}

async function analyzeReplicateDepth(imageDataUrl: string, apiKey?: string): Promise<SceneAnalysis> {
  const key = apiKey || process.env.REPLICATE_API_KEY
  if (!key) {
    throw new Error("Replicate requires an API key. Please configure it in API Keys settings.")
  }
  throw new Error("Replicate integration not yet implemented.")
}

async function analyzeLumaNeRF(imageDataUrl: string, apiKey?: string): Promise<SceneAnalysis> {
  const key = apiKey || process.env.LUMA_API_KEY
  if (!key) {
    throw new Error("Luma AI requires an API key. Please configure it in API Keys settings.")
  }
  throw new Error("Luma AI integration not yet implemented.")
}

async function analyzePolyCam(imageDataUrl: string, apiKey?: string): Promise<SceneAnalysis> {
  const key = apiKey || process.env.POLYCAM_API_KEY
  if (!key) {
    throw new Error("PolyCam requires an API key. Please configure it in API Keys settings.")
  }
  throw new Error("PolyCam integration not yet implemented.")
}

async function analyze3DMesh(
  imageDataUrl: string,
  model: "instantmesh" | "triposr",
  apiKey?: string,
): Promise<SceneAnalysis> {
  if (!apiKey) {
    throw new Error(`${model} requires an API key. Please configure it in API Keys settings.`)
  }
  throw new Error(`${model} integration not yet implemented.`)
}

async function analyzeGoogleVideoIntelligence(imageDataUrl: string, apiKey?: string): Promise<SceneAnalysis> {
  const key = apiKey || getGCPServiceKey("video-intelligence")

  const result = await analyzeSingleFrame(imageDataUrl, key)

  if (!result.success || !result.analysis) {
    throw new Error(result.error || "Google Video Intelligence analysis failed")
  }

  return result.analysis
}
