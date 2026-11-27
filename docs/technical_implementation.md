# Technical Implementation Guide

**Version:** 4.0 (Audio/Video Export Fixes)
**Date:** December 2025
**Stack:** Next.js 15, SQLite, Prisma, OpenAI Whisper, Gemini 3 Pro, ElevenLabs, FFmpeg (Fluent)

## 1. Architecture Overview

This guide details the "Assembly Line" architecture implemented in `src/lib/processing.ts`.

### Data Flow
1.  **Ingestion (Optimized):** Parallel execution of:
    *   Upload original video to Google AI.
    *   Smart-prepare local video (Stream Copy if H.264, else Compress).
    *   Extract and transcribe audio (Whisper).
2.  **Analysis:** Gemini analyzes the uploaded video and generates an Edit Decision List (EDL).
3.  **Generation:** ElevenLabs generates audio for each EDL segment.
4.  **Assembly:** FFmpeg processes each segment and concatenates them.

## 2. Video Processing Pipeline (`src/lib/processing.ts`)

The `processVideo` function orchestrates the entire flow.

### 2.1 Optimized Ingestion (Phase A)
We use a parallel execution strategy to minimize wait times:
*   **Smart Format Detection:** Probes input video. If it's H.264/H.265 in a compatible container (MP4/MOV) and <1GB, we **Stream Copy** it (remuxing) instead of re-encoding. This takes seconds instead of minutes.
*   **Parallel Upload:** The original file is uploaded to Google AI immediately. We don't wait for local compression/preparation.
*   **Concurrency:** Audio extraction, Google Upload, and Video Preparation run simultaneously.

### 2.2 Timestamp Validation (NEW)
Before segment processing begins:
1.  **Duration Calculation:** Source video duration is calculated once using `getDuration()`.
2.  **Pre-render Validation:** Each segment's start time is checked against the source duration.
3.  **Skip Invalid Segments:** Segments starting beyond video end are skipped with a log message.
4.  **End Time Clamping:** Segment end times are clamped to not exceed source video duration.

### 2.3 Segment Processing Loop
For each segment in the EDL:
1.  **Validate Timestamps:** Ensure segment is within source video bounds.
2.  **Calculate Duration:** `end - start` from source video (clamped).
3.  **Check Audio:** Get duration of the generated TTS file.
4.  **Determine Output Duration:** `max(video_duration, audio_duration)`.
5.  **FFmpeg Complex Filter Graph:**
    *   **Input 0:** Source Video (trimmed via `-ss` and `-t` input options).
    *   **Input 1:** Audio file (MP3 from ElevenLabs).
    *   **Video Chain:** `setpts` → `fps=30` → `tpad` (if freeze needed) → output `[v]`
    *   **Audio Chain:** `anull` (pass-through) → output `[a]`
    *   **Mapping:** `-map [v] -map [a]` ensures both streams are included.
    *   **Encoding:** Uses **'fast' preset** for intermediate segments. Hardware acceleration (VideoToolbox/NVENC) when available.
    *   **Audio Encoding:** AAC at 44100Hz, stereo, 192kbps.
    *   **Concurrency:** High concurrency (up to 6 parallel renders) on hardware-accelerated systems.

### 2.4 Concatenation
1.  **List File:** Creates a `concat_list.txt` listing all temporary segment files.
2.  **Merge:** Runs FFmpeg `concat` demuxer with `-c copy` (stream copy).
3.  **Why Stream Copy Works:** All segments are encoded with identical parameters (30fps, H.264, AAC 44100Hz), so stream copy is safe and fast.
4.  **Cleanup:** Temporary segment files and concat list are deleted after successful merge.

### 2.5 Error Handling & Logging
*   **Logging:** Detailed logs with specific stages:
    *   `PREPARE` (📦): Video format detection and preparation.
    *   `ASSEMBLY` (🎬): Segment rendering and concatenation.
*   **Cleanup:** Temporary segment files and prepared source videos are deleted after successful assembly.
*   **Fallbacks:** If audio generation fails, the segment is skipped (or processed without audio).

## 3. Database Schema (SQLite)

Updated `Project` model in `prisma/schema.prisma`:

```prisma
model Project {
  id             String   @id @default(uuid())
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  status         String   @default("QUEUED") // QUEUED, PROCESSING, COMPLETED, FAILED
  
  // File Paths
  localPath      String
  finalVideoPath String?  // Path to assembled video (relative to uploads/)
  
  // AI Data
  transcription  String?
  geminiAnalysis String?  // JSON EDL
  voiceId        String?
  
  // Metadata
  productDescription String
  userGoal           String
  style              String
  timeline           String
}
```

## 4. API Endpoints

*   **`GET /api/projects/[id]`**: Returns project status and `finalVideoPath`.
*   **`GET /api/uploads/[...path]`**: Securely serves files from the `uploads/` directory. Supports range requests for video seeking.

## 5. Frontend Integration

*   **Video Player:** `create-project-view.tsx` displays the final video when status is `COMPLETED`.
*   **Download:** Provides a direct download link for the generated MP4.
*   **Real-time Updates:** Polls the project endpoint to update UI state from `PROCESSING` to `COMPLETED`.

## 6. Key Libraries & Tools

*   `fluent-ffmpeg`: Node.js wrapper for FFmpeg commands.
*   `@google/genai`: Gemini SDK.
*   `elevenlabs`: TTS SDK.

## 7. Troubleshooting

### 7.1 Audio Issues

**"Monster Voice" / Distorted Audio:**
- **Cause:** Using `aresample=async=1` filter which stretches audio to match video timing.
- **Fix:** Removed async resampling. Audio is now passed through with `anull` filter.

**No Audio in Output:**
- **Cause:** Using `-vf` filter instead of `complexFilter` doesn't properly map audio from second input.
- **Fix:** Use `complexFilter` with explicit `[1:a]anull[a]` and `-map [a]` to ensure audio is included.

**Audio Cuts Off:**
- **Cause:** Missing explicit output duration or using `-shortest` flag.
- **Fix:** We set `-t ${audioDuration}` to match the audio file length exactly.

### 7.2 Video Issues

**Video Gets Stuck / Freezes Permanently:**
- **Cause:** Segment timestamps exceed source video duration. FFmpeg seeks beyond video end and returns empty frames.
- **Fix:** Added timestamp validation. Segments starting beyond video end are skipped; end times are clamped.

**Duration Mismatch (e.g., 51s becomes 2:39):**
- **Cause:** `aresample=async=1` was stretching audio to match incorrect video timing.
- **Fix:** Removed problematic filter. Audio passes through unmodified.

### 7.3 Concatenation Issues

**Glitchy Playback After Segment Boundaries:**
- **Cause:** Inconsistent codec parameters between segments.
- **Fix:** All segments encoded with identical settings: 30fps, H.264, AAC 44100Hz stereo.

### 7.4 General Debugging

1.  **Check Logs:** Look for `ASSEMBLY` logs showing FFmpeg commands.
2.  **Check Duration:** Verify source video duration in logs matches expectations.
3.  **Check Timestamps:** Ensure Gemini's EDL timestamps are within video bounds.
