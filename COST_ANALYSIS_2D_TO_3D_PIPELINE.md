# Cost Analysis: 2D-to-3D Scene Lifting Pipeline

## Executive Summary

This document provides a detailed cost breakdown for running the 2D-to-3D scene lifting pipeline using Google Cloud Platform APIs and Hugging Face Inference API. All prices are current as of January 2025.

---

## API Pricing Breakdown

### 1. Google Cloud Vision API

**Pricing Model:** Per image, tiered by monthly volume

| Feature | First 1,000/month | 1,001-5M/month | 5M+ /month |
|---------|-------------------|----------------|------------|
| **Object Localization** | FREE | $2.25 per 1,000 | $1.50 per 1,000 |
| **Label Detection** | FREE | $1.50 per 1,000 | $1.00 per 1,000 |
| **Text Detection (OCR)** | FREE | $1.50 per 1,000 | $0.60 per 1,000 |
| **Face Detection** | FREE | $1.50 per 1,000 | $1.00 per 1,000 |
| **Landmark Detection** | FREE | $1.50 per 1,000 | $1.00 per 1,000 |
| **Logo Detection** | FREE | $1.50 per 1,000 | $1.00 per 1,000 |
| **Web Detection** | FREE | $3.50 per 1,000 | $3.00 per 1,000 |

**Per Frame Cost (typical usage):**
- Object Localization: $0.00225
- Label Detection: $0.0015
- **Combined (both features):** $0.00375 per frame

---

### 2. Google Cloud Video Intelligence API

**Pricing Model:** Per minute of video, tiered by monthly volume

| Feature | First 1,000 min/month | 1,001+ min/month |
|---------|----------------------|------------------|
| **Object Tracking** | FREE | $0.15 per minute |
| **Label Detection** | FREE | $0.10 per minute |
| **Shot Detection** | FREE | $0.05 per minute (free with Label) |
| **Text Detection** | FREE | $0.15 per minute |
| **Face Detection** | FREE | $0.10 per minute |
| **Person Detection** | FREE | $0.10 per minute |
| **Explicit Content** | FREE | $0.10 per minute |
| **Speech Transcription** | FREE | $0.048 per minute (en-US only) |

**Typical Video Analysis (all features):**
- Object Tracking + Label + Shot + Text: $0.40 per minute
- **Per second:** $0.00667

---

### 3. Google Gemini API (Vertex AI)

**Pricing Model:** Per million tokens

| Model | Input Tokens (<200K) | Input Tokens (>200K) | Output Tokens (<200K) | Output Tokens (>200K) |
|-------|---------------------|---------------------|----------------------|----------------------|
| **Gemini 2.5 Pro** | $1.25 / 1M | $2.50 / 1M | $10.00 / 1M | $15.00 / 1M |
| **Gemini 3 Flash** | $0.50 / 1M | $1.00 / 1M | $3.00 / 1M | $6.00 / 1M |
| **Gemini 3 Pro** | $2.00 / 1M | $4.00 / 1M | $12.00 / 1M | $18.00 / 1M |

**Image Token Costs:**
- 1 image (1024x1024): ~258 tokens
- Per image input: $0.000322 (Gemini 3 Flash)
- Typical response: 500 tokens output = $0.0015

**Per Image Analysis (Gemini 3 Flash):**
- Input (image + prompt): $0.000322
- Output (spatial description): $0.0015
- **Total:** $0.001822 per frame

---

### 4. Google Cloud Natural Language API

**Pricing Model:** Per 1,000 character units

| Feature | First 5K units/month | 5K-1M units | 1M-5M units | 5M+ units |
|---------|---------------------|-------------|-------------|-----------|
| **Entity Analysis** | FREE | $0.001 | $0.0005 | $0.00025 |
| **Sentiment Analysis** | FREE | $0.001 | $0.0005 | $0.00025 |

**Typical Text Analysis (500 characters):**
- Entity Analysis: $0.0005
- Sentiment Analysis: $0.0005
- **Total:** $0.001 per analysis (minimal use in pipeline)

---

### 5. Hugging Face Inference API (Depth Anything v3)

**Pricing Model:** Compute time-based OR Serverless with credits

#### Option A: Serverless Inference (Free Tier)
- **Free Credits:** $0.10/month (Free users), $2.00/month (PRO users)
- **Rate Limits:** 1,000 requests/day (Free), higher for PRO
- **Cost after credits:** Based on compute time × hardware cost
- **Typical depth estimation:** 2-5 seconds on CPU, 0.5-1 second on GPU

**Compute Costs (if exceeding free tier):**
- CPU (x4 Intel Sapphire Rapids): $0.133/hour = $0.0000369/second
- GPU T4: $0.50/hour = $0.000139/second
- GPU L4: $0.80/hour = $0.000222/second

**Per Image Depth Estimation:**
- CPU (3 seconds): $0.000111
- GPU T4 (1 second): $0.000139
- **Recommended GPU L4 (0.7 seconds):** $0.000155

#### Option B: Dedicated Inference Endpoint
- GPU L4 (x1): $0.80/hour (always running)
- More predictable for high volume
- Best for >3,000 images/month

---

## Pipeline Cost Breakdown

### Minimal Pipeline (Single Frame Analysis)

**Components:**
1. Depth Anything v3 (Hugging Face)
2. Cloud Vision API - Object Localization
3. Basic coordinate mapping (no additional cost)

**Cost per Frame:**
| Component | Cost |
|-----------|------|
| Depth Anything v3 (GPU L4) | $0.000155 |
| Cloud Vision - Object Localization | $0.00225 |
| **TOTAL per frame** | **$0.002405** |

**Cost for 100 test frames:** $0.24  
**Cost for 1,000 frames:** $2.41  
**Cost for 10,000 frames:** $24.05

---

### Standard Pipeline (Frame + Semantic Analysis)

**Components:**
1. Depth Anything v3
2. Cloud Vision - Object Localization + Labels
3. Gemini 3 Flash - Spatial reasoning

**Cost per Frame:**
| Component | Cost |
|-----------|------|
| Depth Anything v3 (GPU L4) | $0.000155 |
| Cloud Vision - Objects + Labels | $0.00375 |
| Gemini 3 Flash - Spatial analysis | $0.001822 |
| **TOTAL per frame** | **$0.005727** |

**Cost for 100 test frames:** $0.57  
**Cost for 1,000 frames:** $5.73  
**Cost for 10,000 frames:** $57.27

---

### Maximal Pipeline (Full Video Analysis)

**Components:**
1. Video Intelligence API - All features (per minute)
2. Depth Anything v3 - Sampled frames (1 frame/sec)
3. Gemini 3 Flash - Scene understanding
4. Cloud Vision - Per-frame object details

**Cost per Minute (60 frames at 1 fps):**
| Component | Cost |
|-----------|------|
| Video Intelligence (all features) | $0.40 |
| Depth Anything v3 (60 frames × $0.000155) | $0.0093 |
| Gemini 3 Flash (10 frames × $0.001822) | $0.01822 |
| Cloud Vision (10 frames × $0.00375) | $0.0375 |
| **TOTAL per minute** | **$0.465** |

**Cost for 1 minute test video:** $0.47  
**Cost for 10 minute video:** $4.65  
**Cost for 1 hour video:** $27.90

---

## Testing Cost Estimates

### Initial Testing (Recommended)

**Test Batch 1: Single Frame Validation (50 frames)**
- Minimal Pipeline × 50 frames
- **Cost:** $0.12
- **Goal:** Validate depth estimation and object positioning

**Test Batch 2: Scene Analysis (20 scenes, 5 frames each)**
- Standard Pipeline × 100 frames
- **Cost:** $0.57
- **Goal:** Test spatial reasoning and camera delta calculations

**Test Batch 3: Video Sequence (1 minute)**
- Maximal Pipeline × 1 minute
- **Cost:** $0.47
- **Goal:** Full pipeline validation with temporal coherence

**Total Initial Testing Cost:** $1.16

---

### Free Tier Optimization

**Leveraging Free Tiers:**
1. **Cloud Vision:** First 1,000 images FREE
   - Test up to 1,000 frames at $0.000155/frame = $0.16 total
2. **Video Intelligence:** First 1,000 minutes FREE
   - Test up to 16 hours of video FREE (excluding other API costs)
3. **Gemini Flash:** Included in Vertex AI free tier (limited quota)
4. **Hugging Face:** $0.10-$2.00 monthly credits
   - Covers 650-13,000 depth estimations

**Optimized Test Plan (Free Tier Maximized):**
- 500 frames: Cloud Vision FREE, Depth: $0.08, Gemini: $0.91
- **Total:** $0.99 (versus $2.86 without free tier)

---

## Production Cost Projections

### Small Project (1,000 frames/month)
- Minimal Pipeline: $2.41/month
- Standard Pipeline: $5.73/month
- **Recommended:** Standard Pipeline with free tier = $1.73/month

### Medium Project (10,000 frames/month)
- Minimal Pipeline: $24.05/month
- Standard Pipeline: $57.27/month
- Maximal Pipeline: $465/month (if processing video)
- **Recommended:** Standard with volume discount = $45/month

### Large Project (100,000 frames/month)
- Standard Pipeline with volume pricing:
  - Depth: $15.50
  - Cloud Vision: $225 (volume tier: $1.50/1K)
  - Gemini: $182.20
  - **Total:** $422.70/month

---

## Cost Optimization Strategies

### 1. **Batch Processing**
- Process frames in batches to reduce API overhead
- Use Gemini Batch API (50% discount): $0.25/1M input tokens

### 2. **Selective Analysis**
- Only run depth estimation on key frames
- Use shot detection to identify scene changes
- Skip redundant frames in static scenes

### 3. **Caching**
- Cache depth maps and object detections for similar frames
- Reuse spatial analysis for identical scenes
- Store results in Cloud Storage ($0.02/GB/month)

### 4. **Free Tier Maximization**
- Spread work across multiple months to use monthly free tiers
- Use multiple GCP projects for separate free tier allocations
- Leverage Hugging Face PRO ($9/month) for $2 monthly credits

### 5. **Right-Sizing Compute**
- Use CPU for depth estimation in non-real-time scenarios ($0.000111 vs $0.000155)
- Use Gemini 3 Flash instead of Pro for routine analysis (75% cheaper)
- Sample video at 1-5 fps instead of full frame rate (60-95% reduction)

---

## Break-Even Analysis

### When to Use Dedicated Infrastructure

**Hugging Face Dedicated Endpoint (GPU L4: $0.80/hour = $576/month)**
- Break-even: ~372,000 frames/month at serverless rate
- Best for: Real-time applications or >500,000 frames/month

**Self-Hosted Depth Estimation**
- GPU Server: ~$500-1000/month
- Break-even: ~500,000 frames/month
- Considerations: Maintenance overhead, infrastructure management

---

## Recommended Starting Configuration

**For Initial Testing (Budget: $1-5)**
1. Use Hugging Face Free Tier ($0.10 credits)
2. Leverage GCP Vision API free tier (1,000 images)
3. Test with 100-500 frames using Standard Pipeline
4. **Expected cost:** $1-2 after free tiers

**For Development (Budget: $50/month)**
1. Hugging Face PRO ($9/month) + $2 credits
2. Process 5,000-10,000 frames/month
3. Standard Pipeline with selective analysis
4. **Expected cost:** $30-50/month total

**For Production (Budget: $500/month)**
1. Process 50,000-100,000 frames/month
2. Use volume pricing tiers
3. Implement caching and optimization strategies
4. Consider dedicated endpoints for depth estimation
5. **Expected cost:** $400-600/month at scale

---

## Summary Table

| Scenario | Frames/Month | Pipeline | Monthly Cost | Cost/Frame |
|----------|--------------|----------|--------------|------------|
| **Initial Test** | 100 | Standard | $0.57 | $0.00573 |
| **Small Project** | 1,000 | Standard | $5.73 | $0.00573 |
| **Medium Project** | 10,000 | Standard | $57.27 | $0.00573 |
| **Large Project** | 100,000 | Standard | $422.70 | $0.00423 |
| **Video (1 hour)** | ~3,600 frames | Maximal | $27.90 | $0.00775 |

**Key Takeaway:** Initial testing will cost approximately $1-2 including free tier benefits. Development and small-scale production can operate comfortably under $50/month.

---

## Next Steps

1. **Set up billing alerts** in GCP Console at $10, $50, $100 thresholds
2. **Track usage** via GCP billing dashboard and Hugging Face settings
3. **Start small** with 50-100 frames to validate pipeline before scaling
4. **Monitor performance** to optimize sampling rate and API calls
5. **Review monthly** to adjust optimization strategies based on usage patterns

---

*Document last updated: January 2026*
*All prices subject to change - refer to official pricing pages for current rates*
