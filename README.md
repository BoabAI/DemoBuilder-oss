# 🚀 DemoBuilder

**Automated Post-Production for Software Demos**

DemoBuilder is an intelligent platform that transforms raw screen recordings into professional, polished product demos. It solves the "Silent Demo" problem by orchestrating a symphony of AI agents to analyze, edit, and narrate your software walkthroughs.

## 🌟 Core Features

- **Precision Transcription**: Uses **OpenAI Whisper** to extract exact word-level timing from your raw narration.
- **Visual Reasoning**: Powered by **Gemini 3 Pro**, the system watches your video to understand UI interactions and context.
- **Automated Editing**: Generates an Edit Decision List (EDL) and automatically cuts, speeds up, and assembles the video using **FFmpeg**.
- **Professional Voiceovers**: Integrates with **ElevenLabs** to provide high-quality AI narration.
- **Smart Sync**: Automatically synchronizes video speed with audio duration, freezing frames when necessary to ensure perfect timing.

## 🏗 System Architecture

The system utilizes a **"Twin-Upload"** and **"Assembly Line"** architecture for maximum efficiency:

### 1. The "Twin-Upload" Strategy

- **Path A (Editor's Copy)**: The raw video is processed locally (Stream Copy or Compressed) for FFmpeg editing.
- **Path B (AI's Copy)**: The video is simultaneously uploaded to Google AI File Manager for Gemini's analysis.

### 2. The "Assembly Line" Pipeline

1.  **Ingestion**: Parallel processing of uploads and audio transcription.
2.  **Perception**: Gemini analyzes the video context and visuals.
3.  **Reasoning**: An Edit Decision List (EDL) is generated with scripts and timing.
4.  **Voice Synthesis**: ElevenLabs generates audio for each segment.
5.  **Assembly**: FFmpeg executes cuts, applies speed modifiers, syncs audio/video, and concatenates the final result.

## 🛠 Technology Stack

| Component         | Technology             | Description                            |
| :---------------- | :--------------------- | :------------------------------------- |
| **Frontend**      | Next.js 15             | App Router, Server Actions, React 19   |
| **UI**            | Shadcn UI              | Modern, accessible component library   |
| **Ingestion**     | Google AI File Manager | Handles large video payloads (>2GB)    |
| **Reasoning**     | Gemini 3 Pro           | Multimodal reasoning for video & audio |
| **Transcription** | OpenAI Whisper         | Ground truth timestamps                |
| **Voiceover**     | ElevenLabs             | High-quality TTS generation            |
| **Video Engine**  | FFmpeg (Fluent)        | Programmatic video editing & assembly  |
| **Database**      | SQLite (Prisma)        | Lightweight state management           |

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- FFmpeg and ffprobe installed on your system and on `PATH` (e.g. `brew install ffmpeg` or `sudo apt install ffmpeg`), or set `FFMPEG_PATH`. FFmpeg is not bundled: it is GPL/LGPL-licensed software you install yourself.
- API Keys for Google Gemini, OpenAI, and ElevenLabs

### Installation

1.  **Clone the repository:**

    ```bash
    git clone <this-repo-url>
    cd demobuilder
    ```

2.  **Install dependencies:**

    ```bash
    bun install   # or npm install
    ```

3.  **Set up Environment Variables:**
    Copy `.env.example` to `.env` and fill in your keys (`DATABASE_URL`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `GEMINI_MODEL`, `ELEVENLABS_API_KEY`, optional `FFMPEG_PATH`).

4.  **Initialize Database:**

    ```bash
    npx prisma migrate dev
    ```

5.  **Run the Development Server:**
    ```bash
    npm run dev
    ```

Open [http://localhost:3000](http://localhost:3000) to start building demos.

## 📂 Project Structure

```text
/demobuilder
├── uploads/            # Local storage for raw & processed videos
├── prisma/             # Database schema & migrations
├── src/
│   ├── app/            # Next.js App Router pages & API routes
│   ├── components/     # UI components (Shadcn + Custom)
│   ├── lib/            # Core logic
│   │   ├── processing.ts   # Video pipeline (Gemini + FFmpeg)
│   │   ├── audio.ts        # ElevenLabs integration
│   │   └── prisma.ts       # Database client
│   └── ...
└── ...
```

## 📄 Documentation

For detailed information, check the `docs/` folder:

- [Project Guide & Details](docs/project_details.md)
- [Technical Implementation](docs/technical_implementation.md)
- [Changelog](docs/changelog.md)

## License

MIT. See [LICENSE](./LICENSE). Published by BoabAI. FFmpeg is a separate, user-installed prerequisite under its own licence.
