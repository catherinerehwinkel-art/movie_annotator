"use server"

import { GCP_SERVICES, isGCPServiceConfigured } from "@/lib/gcp-api-config"

export async function checkConfiguredApiKeys() {
  return {
    GOOGLE_GEMINI_API_KEY: isGCPServiceConfigured("gemini"),
    GOOGLE_CLOUD_API_KEY: isGCPServiceConfigured("cloud-vision"),
    GOOGLE_SA_KEY_BASE64: isGCPServiceConfigured("vertex-ai"),

    // Required for depth estimation in 2D-to-3D lifting
    Hugging_Face_Depth_Anything_3_API_Key: !!process.env.Hugging_Face_Depth_Anything_3_API_Key,

    // Optional services - not required for core functionality
    // These are commented out to prevent unnecessary prompts
    // OPENAI_API_KEY: !!process.env.OPENAI_API_KEY,
    // FAL_KEY: !!process.env.FAL_KEY,
    // HUGGINGFACE_API_KEY: !!process.env.HUGGINGFACE_API_KEY,
    // REPLICATE_API_KEY: !!process.env.REPLICATE_API_KEY,
    // LUMA_API_KEY: !!process.env.LUMA_API_KEY,
    // POLYCAM_API_KEY: !!process.env.POLYCAM_API_KEY,
  }
}

export async function checkGCPServices() {
  const services = Object.values(GCP_SERVICES).map((service) => ({
    id: service.id,
    name: service.name,
    description: service.description,
    configured: isGCPServiceConfigured(service.id),
    envVarKey: service.envVarKey,
    capabilities: service.capabilities,
  }))

  return services
}
