# Google Gemini API Setup Guide (FREE)

Google Gemini 2.0 Flash offers a completely free tier for developers with generous rate limits, making it perfect for your movie annotation project.

## Why Gemini?

- **100% FREE** - No credit card required
- **Generous Limits**: 1,000,000 tokens/minute for Gemini 2.0 Flash
- **Native Spatial Understanding** - Built-in 3D spatial reasoning
- **Vision Support** - Analyze video frames with image input
- **No Trial Period** - Free tier doesn't expire

## Setup Steps

### 1. Get Your Free API Key

1. Visit [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account
3. Click **"Create API Key"**
4. Copy your API key

### 2. Add to Environment Variables

In your v0 project, add the environment variable:

\`\`\`
GOOGLE_GEMINI_API_KEY=your_api_key_here
\`\`\`

Go to the **Vars** section in the v0 sidebar to add this.

### 3. Install the SDK

The project already includes `@google/generative-ai` in the dependencies. If you're running locally, install it:

\`\`\`bash
npm install @google/generative-ai
\`\`\`

## Rate Limits (Free Tier)

| Model | Tokens per Minute | Requests per Minute |
|-------|------------------|---------------------|
| Gemini 2.0 Flash | 1,000,000 | 15 |
| Gemini 2.5 Flash | 250,000 | 10 |
| Gemini 2.5 Pro | 125,000 | 2 |

For video frame analysis, you'll use **Gemini 2.0 Flash** which provides the best free tier.

## What Gemini Provides

When analyzing your video frames, Gemini returns:

- **Cinematography Description** - Camera position, framing, movement
- **Camera Angle** - Classification (eye-level, bird's-eye, etc.)
- **Depth Range** - Shallow, moderate, or deep
- **Lighting Analysis** - Mood and setup
- **Spatial Features** - 3D object detection with:
  - Object labels
  - 3D positions (x, y, z coordinates)
  - Size dimensions (width, height, depth)
  - Confidence scores
  - Descriptions
- **Field of View Attributes** - FOV angles, ground plane, horizon line

## Troubleshooting

### "API key not valid" error
- Make sure you copied the entire API key
- Check that the environment variable name is exactly `GOOGLE_GEMINI_API_KEY`
- Try regenerating the API key in AI Studio

### "Quota exceeded" error
- Free tier has 15 requests per minute limit
- Wait a minute and try again
- Consider spacing out your analysis requests

### "Model not found" error
- The model name might have changed
- Check [Google AI Studio](https://aistudio.google.com/) for the latest model names
- Currently using: `gemini-2.0-flash-exp`

## Next Steps

Once set up:
1. Select **"Gemini Spatial 3D (FREE)"** from the Analysis Provider dropdown
2. Click **"Analyze Frame"** to process your current video frame
3. View the detected spatial features in both the 2D annotations and 3D viewport

## Learn More

- [Gemini API Documentation](https://ai.google.dev/docs)
- [Spatial Understanding Cookbook](https://github.com/google-gemini/cookbook/blob/main/examples/Spatial_understanding_3d.ipynb)
- [Rate Limits Guide](https://ai.google.dev/pricing)
