"use server"

import { generateText } from "ai"
import { analyzeWithProvider } from "./analyze-with-provider"
import type { AnalysisProvider, SceneAnalysis } from "@/lib/types"

export async function analyzeSceneAction(
  imageData: string,
  provider = "v0-mock-testing",
): Promise<{ success: boolean; analysis?: SceneAnalysis; error?: string }> {
  try {
    console.log("[v0] analyzeSceneAction called with provider:", provider)

    const analysis = await analyzeWithProvider(imageData, provider as AnalysisProvider)

    return {
      success: true,
      analysis,
    }
  } catch (error) {
    console.error("[v0] analyzeSceneAction error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to analyze scene",
    }
  }
}

export async function analyzeScene(imageData: string) {
  try {
    console.log("[v0] Starting scene analysis...")
    console.log("[v0] Image data length:", imageData.length)

    const base64Image = imageData.split(",")[1] || imageData
    console.log("[v0] Base64 image length:", base64Image.length)

    console.log("[v0] Calling AI SDK generateText...")

    const { text } = await generateText({
      model: "openai/gpt-4o-mini", // Using gpt-4o-mini for better compatibility
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `You are a cinematography expert and 3D scene analyst. Analyze this film frame and provide a detailed description following this exact JSON structure:

{
  "cinematography": "Detailed cinematographic description with camera position, movement, and framing",
  "cameraAngle": "bird's-eye | aerial | eye-level | overhead | low-angle | high-angle | ground-level",
  "depthRange": "estimated depth range in format: X-Ym (e.g., 5-15m)",
  "perspective": "vanishing point locations and horizon line position description",
  "lighting": "lighting description: high-key | low-key | natural | dramatic | soft | hard",
  "fovAttributes": {
    "horizontalFOV": 60,
    "verticalFOV": 45,
    "groundPlane": 1.5,
    "horizon": 0
  },
  "spatialFeatures": [
    {
      "label": "object name",
      "position": {"x": 0, "y": 0, "z": -5},
      "size": {"width": 2, "height": 2, "depth": 1},
      "confidence": 0.85
    }
  ]
}

For spatialFeatures:
- Identify 3-8 key objects in the scene
- position.x: left(-) to right(+) in meters from camera center
- position.y: down(-) to up(+) in meters from camera center  
- position.z: distance from camera in meters (always negative)
- size: estimated physical dimensions in meters
- confidence: 0-1 score for detection certainty

Focus on identifying spatial relationships, depth cues, and cinematographic techniques.
IMPORTANT: Return ONLY the JSON object, no additional text or markdown.`,
            },
            {
              type: "image",
              image: base64Image,
            },
          ],
        },
      ],
    })

    console.log("[v0] Received AI response")
    console.log("[v0] Response text preview:", text.substring(0, 100))

    let jsonStr = text.trim()

    // Remove markdown code blocks if present
    if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/```json?\n?/g, "").replace(/```\n?$/g, "")
    }

    // Extract JSON if wrapped in other text
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      console.error("[v0] Failed to find JSON in response:", text.substring(0, 200))
      throw new Error("AI response did not contain valid JSON")
    }

    const analysis = JSON.parse(jsonMatch[0])

    // Add IDs to spatial features
    if (analysis.spatialFeatures) {
      analysis.spatialFeatures = analysis.spatialFeatures.map((feature: any, index: number) => ({
        id: `spatial-${Date.now()}-${index}`,
        ...feature,
      }))
    }

    console.log("[v0] Scene analysis complete with", analysis.spatialFeatures?.length || 0, "spatial features")

    return { success: true, analysis }
  } catch (error) {
    console.error("[v0] Scene analysis error:", error)

    let errorMessage = "Failed to analyze scene"
    let errorDetails = {}

    if (error instanceof Error) {
      errorMessage = error.message
      errorDetails = {
        name: error.name,
        message: error.message,
        stack: error.stack?.substring(0, 500),
        // @ts-ignore - Check if it's a fetch error
        cause: error.cause?.toString(),
      }
      console.error("[v0] Error details:", JSON.stringify(errorDetails, null, 2))
    }

    if (errorMessage.includes("fetch failed") || errorMessage.includes("Gateway request failed")) {
      errorMessage =
        "Unable to connect to AI service. This may be a temporary network issue or the AI Gateway may not be configured in this environment. Please try again in a moment."
    }

    return {
      success: false,
      error: errorMessage,
    }
  }
}
