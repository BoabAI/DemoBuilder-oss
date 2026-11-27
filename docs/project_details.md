# 🚀 Project Guide: DemoBuilder

**Version:** 7.0 (Audio/Video Export Stability)
**Date:** December 2025
**Core Engine:** Hybrid Intelligence (Gemini 3 Pro + Whisper V3 + FFmpeg)

-----

## 1\. Executive Summary

**DemoBuilder** is an automated post-production platform for software engineers. It turns raw, rambling screen recordings into polished, professional product demos.

It solves the "Silent Demo" problem by combining three AI superpowers:

1.  **Precision (Whisper):** Extracts exact word-level timing from the user's raw narration.
2.  **Reasoning (Gemini 3 Pro):** Watches the video to understand visual context (clicks, UI changes) and correlates it with the speech.
3.  **Production (FFmpeg):** Assembles the final video by cutting segments, synchronizing AI voiceovers, and applying dynamic speed adjustments.

The result is a fully assembled `.mp4` file that is ready for download and sharing.

-----

## 2\. System Architecture

The system follows a **"Twin-Upload"** and **"Assembly Line"** architecture.

### 2.1 The "Twin-Upload" Strategy (Optimized)

Since we need the video for both high-level AI analysis and low-level pixel editing, the file follows two paths simultaneously:

1.  **Path A (The Editor's Copy):** The raw file is prepared for **Local Assembly**.
    *   *Optimization:* If the uploaded video is already H.264 (common for screen recordings), we use **Stream Copy** to prepare it in milliseconds.
    *   *Fallback:* Full compression is only applied if the format is incompatible or too large (>1GB).
2.  **Path B (The AI's Copy):** The original raw file is uploaded directly to the **Google AI File Manager**. This happens in parallel with Path A.

### 2.2 The "Assembly Line" Logic

1.  **Ingestion (Parallel):**
    *   Upload original to Google AI.
    *   Prepare local copy (Smart Stream Copy).
    *   Transcribe audio (Whisper).
2.  **Perception:** Gemini analyzes visuals using the Google AI file copy.
3.  **Reasoning:** Gemini generates an Edit Decision List (EDL).
4.  **Voice Synthesis:** ElevenLabs generates professional voiceovers for each segment.
5.  **Assembly:** FFmpeg orchestrates the final build:
    *   **Cuts:** Trims source video to exact segments.
    *   **Speed Control:** Applies speed-ups (e.g., 2x) for faster pacing.
    *   **Sync:** Aligns video duration with audio. If audio is longer, video frames are frozen (padded) to match.
    *   **Concatenation:** Merges all segments into a seamless final video.

-----

## 3\. Technology Stack

| Layer | Technology | Selection Reason |
| :--- | :--- | :--- |
| **Frontend** | **Next.js 15** | App Router, Server Actions, React 19. |
| **UI** | **Shadcn UI** | "Vibe coded," professional components. |
| **Ingestion** | **Google AI File Manager** | Bypasses 20MB payload limits. Allows up to 2GB files. |
| **Reasoning** | **Gemini 3 Pro** | The only model capable of dense multimodal reasoning (Video + Audio + Intent). |
| **Transcription** | **OpenAI Whisper** | `model: whisper-1`. Provides the "Ground Truth" timestamps. |
| **Voiceover** | **ElevenLabs** | `model: eleven_multilingual_v2`. User-selectable voices. |
| **Video Engine** | **FFmpeg (Fluent)** | Programmatic video editing, filtering, and assembly. |
| **Database** | **SQLite (Prisma)** | Lightweight state management for projects. |

-----

## 4\. The Data Pipeline (Step-by-Step)

### Phase 1: Ingestion (Parallelized)
1.  **User Upload:** User drags `raw_demo.mp4` into the web UI.
2.  **Voice Selection:** User selects a voice from ElevenLabs.
3.  **Parallel Execution:**
    *   **Task A (Google):** Upload `raw_demo.mp4` to Google AI File Manager.
    *   **Task B (Local):** Detect format. Stream Copy to `_prepared.mp4` (if H.264) or Compress to `_compressed.mp4`.
    *   **Task C (Audio):** Extract audio -> Send to **OpenAI Whisper**.

### Phase 2: Analysis
1.  **Context Injection:** Send video URI and transcript to **Gemini 3 Pro**.
2.  **Output:** Gemini returns a strict **JSON Edit Decision List** containing segments with timestamps, scripts, and visual cues.

### Phase 4: Production
1.  **Voice Gen:** System iterates through the EDL, generating audio for each segment via **ElevenLabs**.
2.  **Video Assembly (FFmpeg):**
    *   Iterate through segments.
    *   Cut source video at `start` and `end` times.
    *   Apply speed filters (`setpts`) if required.
    *   **Sync Logic:** If generated audio > video segment, freeze the last frame (`tpad`) to match audio duration.
    *   Re-encode segments to uniform format (`libx264`, `aac`, `44.1kHz`).
3.  **Concatenation:** Merge all processed segments into `final_output.mp4`.
4.  **Delivery:** Update database with `finalVideoPath`.

-----

## 5\. Data Specifications

### 5.1 The "Edit Decision List" JSON Contract

```json
{
  "project_title": "AI Agent Walkthrough",
  "segments": [
    {
      "id": 1,
      "source_range": {
        "start": 10.5,
        "end": 22.0
      },
      "script": "Next, I click the 'Deploy' button to push the agent live.",
      "action": "keep_normal_speed",
      "audioFilename": "{projectId}/audio-segment-1.mp3"
    },
    {
      "id": 2,
      "source_range": {
        "start": 45.0,
        "end": 50.0
      },
      "script": "The system processes the data in real-time.",
      "action": "speed_up_2x",
      "audioFilename": "{projectId}/audio-segment-2.mp3"
    }
  ]
}
```

-----

## 6\. Implementation Strategy

### 6.1 Folder Structure

```text
/demobuilder
├── uploads/
│   └── {projectId}/          <-- Isolated Project Sandbox
│       ├── raw_video.mov     <-- Original Upload
│       ├── audio-segment-*.mp3 <-- Generated Voiceovers
│       ├── temp_seg_*.mp4    <-- Intermediate Video Chunks (Deleted after use)
│       └── final_output.mp4  <-- The Final Result
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── projects/     <-- Project Status & Data
│   │   │   └── uploads/      <-- File Serving (Video/Audio)
│   ├── lib/
│   │   ├── processing.ts     <-- Core Logic: Gemini + FFmpeg Assembly
│   │   ├── audio.ts          <-- ElevenLabs Integration
```

-----

## 7\. Critical Logic & Safeguards

1.  **Timestamp Validation:** Before rendering, we validate that all segment timestamps are within the source video duration. Segments starting beyond video end are skipped; end times are clamped.
2.  **Dynamic Prompt Injection:** The actual video duration is calculated and injected into the Gemini prompt with strict rules to prevent AI from hallucinating timestamps.
3.  **Audio Sync:** We prioritize the *voiceover*. The video is elastic. If the script takes longer to read than the video clip allows, we freeze the video frame (`tpad`) to ensure the audio is never cut off.
4.  **Codec Consistency:** All segments are encoded with identical settings (30fps, H.264, AAC 44100Hz) to ensure seamless concatenation via stream copy.
5.  **Complex Filter Graph:** We use `complexFilter` (not `-vf`) to properly handle both video and audio streams from separate inputs.
6.  **Input Trimming:** We use input seeking (`-ss`, `-t` on input) rather than output trimming to ensure we get the exact source frames before applying filters.

-----

## 8\. Recent Fixes (v7.0)

### Audio Export Issues Resolved
- **Monster Voice:** Fixed by removing `aresample=async=1` filter that was stretching audio.
- **No Audio:** Fixed by using `complexFilter` with explicit audio mapping instead of `-vf`.
- **Duration Mismatch:** Fixed by proper timestamp handling and validation.

### Video Export Issues Resolved
- **Frozen Video:** Fixed by validating and clamping segment timestamps to source video bounds.
- **Corrupted Output:** Fixed by ensuring all segments have consistent encoding parameters.

### AI Prompt Improvements
- Added strict timestamp constraints with actual video duration in the prompt.
- Schema descriptions updated to emphasize timestamp validation requirements.
