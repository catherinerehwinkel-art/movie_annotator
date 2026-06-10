/**
 * Google Cloud Platform API Configuration
 * Maps environment variables to GCP services and their capabilities
 */

export type GCPServiceId =
  | "gemini"
  | "cloud-vision"
  | "video-intelligence"
  | "natural-language"
  | "vertex-ai"
  | "timeseries-insights"

export interface GCPServiceConfig {
  id: GCPServiceId
  name: string
  description: string
  envVarKey: string
  capabilities: string[]
  apiEndpoint?: string
  useServiceAccount?: boolean
}

/**
 * GCP Service Definitions
 * Based on your enabled APIs in Google Cloud Console
 */
export const GCP_SERVICES: Record<GCPServiceId, GCPServiceConfig> = {
  gemini: {
    id: "gemini",
    name: "Vertex AI - Gemini",
    description: "Multimodal AI model for processing images, videos, and text with spatial understanding",
    envVarKey: "GOOGLE_GEMINI_API_KEY",
    capabilities: [
      "Scene analysis",
      "Spatial object detection",
      "3D positioning estimation",
      "Cinematography analysis",
      "Multi-modal understanding",
    ],
  },

  "cloud-vision": {
    id: "cloud-vision",
    name: "Cloud Vision API",
    description: "Image analysis with OCR, object localization, face/logo/landmark detection",
    envVarKey: "GOOGLE_CLOUD_API_KEY",
    capabilities: [
      "Image labeling",
      "Object localization",
      "Face detection",
      "Logo detection",
      "Landmark detection",
      "OCR (text detection)",
      "Explicit content detection",
      "Image properties",
    ],
    apiEndpoint: "https://vision.googleapis.com/v1/images:annotate",
  },

  "video-intelligence": {
    id: "video-intelligence",
    name: "Cloud Video Intelligence API",
    description: "Video analysis with object tracking, shot detection, and speech transcription",
    envVarKey: "GOOGLE_CLOUD_API_KEY",
    capabilities: [
      "Object tracking",
      "Shot change detection",
      "Label detection (video)",
      "Explicit content detection",
      "Speech transcription",
      "Scene analysis",
    ],
    apiEndpoint: "https://videointelligence.googleapis.com/v1/videos:annotate",
  },

  "natural-language": {
    id: "natural-language",
    name: "Cloud Natural Language API",
    description: "Text analysis with sentiment, entity recognition, and syntax analysis",
    envVarKey: "GOOGLE_CLOUD_API_KEY",
    capabilities: [
      "Sentiment analysis",
      "Entity recognition",
      "Entity sentiment analysis",
      "Syntactic analysis",
      "Content classification",
    ],
    apiEndpoint: "https://language.googleapis.com/v1/documents:analyzeSentiment",
  },

  "vertex-ai": {
    id: "vertex-ai",
    name: "Vertex AI Platform",
    description: "ML platform for training and deploying custom models",
    envVarKey: "GOOGLE_SA_KEY_BASE64",
    capabilities: ["Custom ML model training", "Model deployment", "Generative AI models", "AutoML", "Feature Store"],
    useServiceAccount: true,
  },

  "timeseries-insights": {
    id: "timeseries-insights",
    name: "Timeseries Insights API",
    description: "Time series analysis with anomaly detection and forecasting",
    envVarKey: "GOOGLE_CLOUD_API_KEY",
    capabilities: ["Spike detection", "Trend detection", "Anomaly detection", "Forecasting", "Pattern recognition"],
    apiEndpoint: "https://timeseriesinsights.googleapis.com/v1",
  },
}

/**
 * Get the API key for a specific GCP service
 */
export function getGCPServiceKey(serviceId: GCPServiceId): string | undefined {
  const config = GCP_SERVICES[serviceId]
  return process.env[config.envVarKey]
}

/**
 * Check if a GCP service is configured
 */
export function isGCPServiceConfigured(serviceId: GCPServiceId): boolean {
  return !!getGCPServiceKey(serviceId)
}

/**
 * Get all configured GCP services
 */
export function getConfiguredGCPServices(): GCPServiceConfig[] {
  return Object.values(GCP_SERVICES).filter((service) => isGCPServiceConfigured(service.id))
}

/**
 * Get service account credentials (for Vertex AI, etc.)
 */
export function getServiceAccountCredentials(): any | null {
  const base64Creds = process.env.GOOGLE_SA_KEY_BASE64
  if (!base64Creds) return null

  try {
    const jsonString = Buffer.from(base64Creds, "base64").toString("utf-8")
    return JSON.parse(jsonString)
  } catch (error) {
    console.error("[v0] Failed to parse service account credentials:", error)
    return null
  }
}
