"use server"

import { GoogleGenerativeAI } from "@google/generative-ai"
import { getGCPServiceKey } from "@/lib/gcp-api-config"

export async function analyzeWithGemini(imageDataUrl: string, apiKey?: string) {
  try {
    const key = apiKey || getGCPServiceKey("gemini")

    if (!key) {
      return {
        error:
          "Please configure your Gemini API key in API Keys settings. Get a FREE API key at https://aistudio.google.com/app/apikey",
      }
    }

    const genAI = new GoogleGenerativeAI(key)
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" })

    // Convert data URL to buffer
    const base64Data = imageDataUrl.split(",")[1]

    const prompt = `Analyze this video frame and provide detailed spatial understanding in JSON format:

{
  "cinematography": "Description of camera position, framing, and movement",
  "cameraAngle": "eye-level|bird's-eye|low-angle|dutch-angle|over-shoulder",
  "depthRange": "shallow|moderate|deep",
  "lighting": "Description of lighting setup and mood",
  "spatialFeatures": [
    {
      "label": "Object name",
      "position": {"x": 0-100, "y": 0-100, "z": 0-100},
      "size": {"width": 0-100, "height": 0-100, "depth": 0-100},
      "confidence": 0.0-1.0,
      "description": "Brief description"
    }
  ],
  "fovAttributes": {
    "horizontalFov": 50,
    "verticalFov": 30,
    "groundPlaneNormal": {"x": 0, "y": 1, "z": 0},
    "horizonLine": 50
  }
}

Focus on spatial relationships and 3D positioning of objects in the scene.`

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          data: base64Data,
          mimeType: "image/jpeg",
        },
      },
    ])

    const response = await result.response
    const text = response.text()

    // Parse JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      throw new Error("No JSON found in response")
    }

    const analysis = JSON.parse(jsonMatch[0])

    return { success: true, analysis }
  } catch (error) {
    console.error("[v0] Gemini analysis error:", error)
    return {
      error: error instanceof Error ? error.message : "Failed to analyze with Gemini",
    }
  }
}
