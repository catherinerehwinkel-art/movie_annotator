# Analysis Provider Integration Setup

This document provides setup instructions for all analysis provider integrations available in the Movie Annotator.

## Quick Start Recommendations

**Best for immediate use:**
- **Fal AI Depth Estimation** - Native v0 integration (if available)
- **GPT-4o Vision** - Works through Vercel AI Gateway (may have access issues)

**Best for production:**
- **Google Vision Intelligence** - Robust, enterprise-grade
- **HuggingFace Models** - Open-source, cost-effective

---

## 1. Fal AI Depth Estimation

**What it does:** Monocular depth estimation from 2D images using state-of-the-art models.

**Models available:**
- DepthAnything - Best overall accuracy
- Marigold - High-quality depth prediction

**Setup:**
1. Sign up at https://fal.ai
2. Get your API key from dashboard
3. Add to environment variables:
   \`\`\`bash
   FAL_KEY=your_key_here
   \`\`\`

**Pricing:** Pay-per-inference, ~$0.01-0.05 per image

---

## 2. Google Vision Intelligence

See `GOOGLE_VISION_SETUP.md` for detailed instructions.

**Key features:**
- Object tracking across frames
- Shot change detection
- Label detection
- Text recognition

---

## 3. GPT-4o Vision

**What it does:** Semantic scene understanding, camera parameters, spatial reasoning.

**Setup:**
- Should work through Vercel AI Gateway by default
- If not, requires OpenAI API key

**Environment variable:**
\`\`\`bash
OPENAI_API_KEY=sk-...
\`\`\`

---

## 4. Gemini Spatial 3D

**What it does:** Google's multimodal AI with 3D spatial understanding capabilities.

**Reference:** [Gemini Spatial Understanding Notebook](https://colab.research.google.com/github/google-gemini/cookbook/blob/main/examples/Spatial_understanding_3d.ipynb)

**Setup:**
1. Get API key from https://makersuite.google.com/app/apikey
2. Add to environment:
   \`\`\`bash
   GEMINI_API_KEY=your_key_here
   \`\`\`

**Pricing:** Free tier available, then pay-per-request

---

## 5-7. HuggingFace Models (DPT, MiDaS, ZoeDepth)

**What they do:** Open-source depth estimation models via HuggingFace Inference API.

**Models:**
- **DPT (Dense Prediction Transformer)** - Vision transformer for depth
- **MiDaS** - Robust monocular depth estimation
- **ZoeDepth** - Zero-shot depth estimation

**Setup:**
1. Create account at https://huggingface.co
2. Generate access token at https://huggingface.co/settings/tokens
3. Add to environment:
   \`\`\`bash
   HUGGINGFACE_API_KEY=hf_...
   \`\`\`

**Pricing:** Free tier available, then ~$0.001-0.01 per inference

---

## 8. Replicate Depth Models

**What it does:** Access to various depth estimation models via Replicate API.

**Setup:**
1. Sign up at https://replicate.com
2. Get API token from account settings
3. Add to environment:
   \`\`\`bash
   REPLICATE_API_TOKEN=r8_...
   \`\`\`

**Pricing:** Pay-per-second of compute time, ~$0.0001-0.001/sec

---

## 9. Luma AI NeRF

**What it does:** Neural Radiance Fields generation from video sequences for 3D reconstruction.

**Setup:**
1. Sign up at https://lumalabs.ai
2. Get API key from dashboard
3. Add to environment:
   \`\`\`bash
   LUMA_API_KEY=your_key_here
   \`\`\`

**Note:** Best for multi-frame video sequences, not single images.

**Pricing:** Contact Luma for API pricing

---

## 10. PolyCam Photogrammetry

**What it does:** Photogrammetry-based 3D reconstruction from video frames.

**Setup:**
1. Sign up at https://poly.cam
2. Get API key from developer portal
3. Add to environment:
   \`\`\`bash
   POLYCAM_API_KEY=your_key_here
   \`\`\`

**Note:** Requires multiple frames from different angles.

**Pricing:** Enterprise plans only

---

## 11-12. InstantMesh / TripoSR

**What they do:** Single image to 3D mesh generation.

**Available via:**
- Replicate API
- HuggingFace Inference API

**Setup:**
Use either Replicate or HuggingFace credentials (see above).

**Models:**
- **InstantMesh** - Fast 3D mesh from single image
- **TripoSR** - High-quality 3D reconstruction

**Pricing:** Same as Replicate/HuggingFace pricing

---

## Implementation Priority

Recommended order for implementation:

1. **GPT-4o Vision** (if Vercel AI Gateway works)
2. **Fal AI Depth** (if v0 integration available)
3. **Google Vision Intelligence** (most robust)
4. **HuggingFace DPT/MiDaS** (cost-effective)
5. **Gemini Spatial 3D** (cutting-edge)
6. **InstantMesh/TripoSR** (3D mesh generation)
7. **Luma AI / PolyCam** (advanced multi-frame 3D)

---

## Testing

After setting up environment variables, test each integration:

\`\`\`bash
# Add to .env.local
FAL_KEY=...
GOOGLE_CLOUD_API_KEY=...
OPENAI_API_KEY=...
# etc.
\`\`\`

Then restart your development server and select the provider from the dropdown.
