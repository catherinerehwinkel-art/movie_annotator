# Google Video Intelligence API Setup Guide

This guide explains how to set up Google Cloud Video Intelligence API for your movie annotator app.

## Prerequisites

1. A Google Cloud Platform account
2. Billing enabled on your GCP project

## Setup Steps

### 1. Create a Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Click "Select a project" → "New Project"
3. Enter a project name (e.g., "movie-annotator")
4. Click "Create"

### 2. Enable APIs

Enable the following APIs in your project:

1. **Cloud Video Intelligence API**
   - Go to [APIs & Services](https://console.cloud.google.com/apis/library)
   - Search for "Cloud Video Intelligence API"
   - Click "Enable"

2. **Cloud Vision API** (for single frame analysis)
   - Search for "Cloud Vision API"
   - Click "Enable"

### 3. Create API Key

1. Go to [APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials)
2. Click "Create Credentials" → "API Key"
3. Copy the generated API key
4. (Recommended) Click "Restrict Key":
   - Under "API restrictions", select "Restrict key"
   - Select "Cloud Video Intelligence API" and "Cloud Vision API"
   - Under "Application restrictions", you can restrict by HTTP referrers or IP addresses

### 4. Add API Key to Your Project

Add the API key as an environment variable:

**In v0:**
1. Click the sidebar → "Vars"
2. Add a new variable:
   - Name: `GOOGLE_CLOUD_API_KEY`
   - Value: Your API key from step 3

**For local development:**
\`\`\`bash
# Add to .env.local
GOOGLE_CLOUD_API_KEY=your_api_key_here
\`\`\`

### 5. Enable Billing

Video Intelligence API requires billing to be enabled:

1. Go to [Billing](https://console.cloud.google.com/billing)
2. Link a billing account to your project
3. Note: Google Cloud offers a free tier with monthly credits

## Pricing

Approximate costs (as of 2024):

- **Cloud Vision API** (single frame analysis):
  - First 1,000 requests/month: Free
  - Additional: ~$1.50 per 1,000 images

- **Video Intelligence API**:
  - Object tracking: ~$0.10 per minute
  - Shot detection: ~$0.05 per minute
  - Label detection: ~$0.10 per minute

## Features Available

### Single Frame Analysis (Cloud Vision API)
- Object detection with bounding boxes
- Label detection
- Color analysis
- Converts to 3D spatial features

### Video Analysis (Video Intelligence API)
- Shot change detection
- Object tracking across frames
- Label detection at video/shot/frame level
- Face detection
- Text detection (OCR)
- Speech transcription

## Usage in the App

1. **Upload a video** to extract frames
2. **Click "AI Analysis"** button in the header
3. **Select "Google Vision"** as the analysis method
4. **Click "Analyze Frame"** to process the current frame

The results will show:
- Detected objects with labels
- Spatial positioning (converted to 3D coordinates)
- Scene lighting analysis
- Confidence scores

Switch to 3D view to see the detected objects rendered as 3D boxes.

## Troubleshooting

### "API key not configured"
- Make sure `GOOGLE_CLOUD_API_KEY` is added to your environment variables
- Restart the development server after adding the variable

### "API not enabled"
- Verify both Cloud Vision API and Cloud Video Intelligence API are enabled in your GCP project

### "Quota exceeded"
- Check your API usage in Google Cloud Console
- Consider upgrading your billing tier if needed

### "Invalid API key"
- Ensure the API key is correctly copied without extra spaces
- Verify the API key restrictions allow your application domain

## Security Best Practices

1. **Never commit API keys to version control**
2. **Use API restrictions** to limit where the key can be used
3. **Monitor usage** in Google Cloud Console
4. **Set up billing alerts** to avoid unexpected charges
5. **Rotate keys periodically** for security

## Alternative: Service Account (Production)

For production deployments, use a service account instead of an API key:

1. Create a service account in GCP
2. Download the JSON key file
3. Set `GOOGLE_APPLICATION_CREDENTIALS` environment variable
4. Use the `@google-cloud/video-intelligence` npm package

This provides better security and IAM role management.
