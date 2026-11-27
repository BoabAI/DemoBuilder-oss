# MVP Progress & Changelog

## Session: Audio/Video Export Fix & Timestamp Validation (Dec 29, 2025)

### 1. Critical Export Bug Fixes
- **Fixed "Monster Voice" Issue:** Audio was being corrupted during segment concatenation due to `aresample=async=1` filter stretching audio to match video timing. Removed problematic filter.
- **Fixed "No Audio" Issue:** When using `-vf` filter with `-map` commands, audio wasn't being included. Switched to proper `complexFilter` with explicit filter graph for both video and audio streams.
- **Fixed Video Corruption:** Segments with timestamps beyond source video duration were producing empty/corrupted content. Added validation to skip or clamp invalid segments.

### 2. Timestamp Validation System
- **Pre-render Validation:** `renderSegment()` now checks if segment start time exceeds source video duration and skips invalid segments with a log message.
- **End Time Clamping:** Segment end times are automatically clamped to not exceed source video duration.
- **Source Duration Calculation:** Video duration is calculated once before processing and passed to all segment renders for efficiency.

### 3. Enhanced Gemini Prompt
- **Strict Timestamp Constraints:** Prompt now includes actual video duration with clear rules:
  - All timestamps must be within 0 to video duration
  - Warning that violations will cause segments to FAIL
- **Dynamic Duration:** Video duration is calculated from the actual uploaded file and injected into the prompt.
- **Clearer Schema Descriptions:** JSON schema descriptions updated to emphasize timestamp validation requirements.

### 4. Improved Logging
- **Video Duration Logging:** Now logs source video duration before sending to Gemini.
- **Skip Logging:** Logs when segments are skipped due to invalid timestamps.

---

## Session: Video Processing Speed Optimization (Dec 26, 2025)

### 1. Ingestion Pipeline Overhaul
- **Smart Format Detection:** Added `detectVideoFormat` to probe input videos. H.264/H.265 files are now **Stream Copied** (0.2s) instead of Re-encoded (100s+).
- **Parallel Execution:** Phase A now runs 3 tasks simultaneously:
  1.  Upload Original Video to Google AI.
  2.  Prepare Local Copy (Stream Copy/Compress).
  3.  Audio Extraction & Transcription.
- **Result:** Ingestion time reduced by ~63% (141s -> 51s).

### 2. Rendering Optimizations
- **Faster Presets:** Switched segment rendering to `fast` x264 preset (since they are intermediate files).
- **Increased Concurrency:** Boosted parallel render limit from 4 to 6 for hardware-accelerated systems.
- **Logger Update:** Added `PREPARE` (📦) category for format detection logs.
- **Total Speedup:** Overall processing time reduced by ~37% (4 mins -> 2.5 mins).

---

## Session: Video Assembly & Final Polish (Dec 23, 2025)

### 1. Video Assembly Implementation (FFmpeg)
- **Implemented `assembleVideo`** in `src/lib/processing.ts`.
- **Smart Cutting:** Cuts video segments based on Gemini's timestamps using strict input seeking.
- **Dynamic Speed:** Implemented `setpts` filter for "speed_up_2x" actions.
- **Audio Sync Fixes:**
  - Solved "silence after 3s" issue by removing `-shortest` flag.
  - Implemented `tpad` filter to **freeze the video frame** if the AI voiceover is longer than the clip.
  - Enforced explicit output duration matching the audio file length.
- **Codec Standardization:** Forced `libx264` and `aac` (44.1kHz, Stereo) for all segments to prevent concatenation errors.
- **Concatenation:** Implemented robust file merging with re-encoding to ensure seamless playback.

### 2. UI Updates
- **Video Player:** Added a native video player to `create-project-view.tsx` that appears when processing is complete.
- **Download Button:** Added a direct download link for the final `final_output.mp4`.
- **Progress Feedback:** Improved toast notifications and status display.

### 3. API & Backend
- **Final Video Path:** Updated Database schema to store `finalVideoPath`.
- **API Response:** Updated `/api/projects/[id]` to return the final video path.
- **File Serving:** Verified `/api/uploads` route handles MP4 streaming correctly.

### 4. Logging & Debugging
- **Enhanced Logging:** Added "ASSEMBLY" (🎬) stage to logger.
- **FFmpeg Logs:** Now capturing and logging full FFmpeg commands and stderr output for debugging.

---

## Session: ElevenLabs TTS Integration (Dec 23, 2025)

### 1. Voice Selection & Audio Generation
- **ElevenLabs SDK Integration:** Installed and configured the `elevenlabs` package.
- **Voice Library API:** Created `/api/voices` endpoint.
- **Audio Generation:** Implemented `src/lib/audio.ts` to generate MP3s from Gemini scripts.

### 2. Voice Selection UI
- **Interactive Voice Dialog:** Added modal with voice previews (play/pause).
- **Persistence:** Selected voice ID is saved to the database.

### 3. File Storage Architecture
- **Project-Specific Folders:** Restructured `uploads/` to use per-project subdirectories.
- **Audio Serving:** Created dynamic route `/api/uploads/[...path]` to serve generated files.

---

## Session: MVP Setup & UI Overhaul (Dec 2025)

### 1. Project Initialization
- **Framework:** Next.js 15, Tailwind CSS v4, Shadcn UI.
- **Database:** Prisma with SQLite.

### 2. Core Features
- **Upload Zone:** Drag-and-drop video upload.
- **Project Form:** Capture context (Description, Goal, Style).
- **Gemini Integration:** Basic video analysis and EDL generation.
