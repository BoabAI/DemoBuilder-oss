import fs from "fs";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";
import OpenAI from "openai";
import ffmpeg from "fluent-ffmpeg";
// The new SDK import
import { GoogleGenAI } from "@google/genai";
import { prisma } from "@/lib/prisma";
import { log } from "@/lib/logger";
import { generateSegmentAudio } from "@/lib/audio";
import { pLimit } from "@/lib/utils";
import os from "os";

const execAsync = promisify(exec);

// Helper for timing logs
function formatDuration(ms: number): string {
  return (ms / 1000).toFixed(2) + "s";
}

// --- Hardware Acceleration Logic ---

type HWAccelType = "videotoolbox" | "nvenc" | "vaapi" | "none";
let _hwAccelType: HWAccelType | null = null;
let _hwAccelLogged = false;

// Helper to test if an encoder actually works (not just listed)
async function testEncoder(
  ffmpegBinary: string,
  encoder: string
): Promise<boolean> {
  try {
    // Try to initialize the encoder with a null input - if it fails, the encoder doesn't work
    await execAsync(
      `"${ffmpegBinary}" -f lavfi -i nullsrc=s=256x256:d=0.1 -c:v ${encoder} -f null - 2>&1`,
      { timeout: 5000 }
    );
    return true;
  } catch {
    return false;
  }
}

// 1. Detect available hardware encoders
async function detectHardwareAcceleration(): Promise<HWAccelType> {
  if (_hwAccelType !== null) return _hwAccelType;

  const ffmpegBinary = getFFmpegPath();
  try {
    const { stdout } = await execAsync(`"${ffmpegBinary}" -encoders 2>&1`);

    // Priority: Mac -> Nvidia -> Intel/Linux -> None
    // Actually TEST each encoder before selecting it
    if (
      stdout.includes("h264_videotoolbox") &&
      (await testEncoder(ffmpegBinary, "h264_videotoolbox"))
    ) {
      _hwAccelType = "videotoolbox";
    } else if (
      stdout.includes("h264_nvenc") &&
      (await testEncoder(ffmpegBinary, "h264_nvenc"))
    ) {
      _hwAccelType = "nvenc";
    } else if (
      stdout.includes("h264_vaapi") &&
      (await testEncoder(ffmpegBinary, "h264_vaapi"))
    ) {
      _hwAccelType = "vaapi";
    } else {
      _hwAccelType = "none";
    }
  } catch {
    _hwAccelType = "none";
  }

  if (!_hwAccelLogged) {
    _hwAccelLogged = true;
    const platform = process.platform;
    const cpuCount = os.cpus().length;
    console.log(
      `[FFmpeg] Platform: ${platform}, CPUs: ${cpuCount}, Detected Encoder: ${_hwAccelType.toUpperCase()}`
    );
  }
  return _hwAccelType;
}

// --- Video Format Detection (for smart compression) ---

interface VideoFormat {
  codec: string;
  container: string;
  needsReencode: boolean;
  fileSize: number;
}

// Detect video codec and container format using ffprobe
async function detectVideoFormat(filePath: string): Promise<VideoFormat> {
  const ffmpegBinary = getFFmpegPath();
  // ffprobe is typically in the same directory as ffmpeg
  const ffprobeBinary = ffmpegBinary.replace(/ffmpeg$/, "ffprobe");

  const fileSize = fs.statSync(filePath).size;
  const ext = path.extname(filePath).toLowerCase();

  try {
    // Use ffprobe to get codec info (or ffmpeg -i as fallback)
    const cmd = `"${ffmpegBinary}" -i "${filePath}" 2>&1`;
    const { stdout, stderr } = await execAsync(cmd).catch((e) => ({
      stdout: e.stdout || "",
      stderr: e.stderr || "",
    }));
    const output = stdout || stderr || "";

    // Parse codec from output: "Video: h264 (avc1 / 0x31637661)"
    const videoMatch = output.match(/Video:\s*(\w+)/i);
    const codec = videoMatch ? videoMatch[1].toLowerCase() : "unknown";

    // Check if it's already H.264/H.265 in MP4/MOV container
    const isCompatibleCodec = ["h264", "hevc", "h265"].includes(codec);
    const isCompatibleContainer = [".mp4", ".mov", ".m4v"].includes(ext);

    // Only skip re-encoding if:
    // 1. Already H.264/H.265
    // 2. In compatible container
    // 3. File is under 1GB (Google AI limit is 2GB, leave headroom)
    const needsReencode =
      !isCompatibleCodec ||
      !isCompatibleContainer ||
      fileSize > 1024 * 1024 * 1024;

    return {
      codec,
      container: ext,
      needsReencode,
      fileSize,
    };
  } catch {
    // If detection fails, assume we need to re-encode to be safe
    return {
      codec: "unknown",
      container: ext,
      needsReencode: true,
      fileSize,
    };
  }
}

// Fast stream copy - just remux without re-encoding (very fast: 2-5 seconds)
async function streamCopyToMP4(
  projectId: string,
  inputPath: string,
  outputPath: string
): Promise<void> {
  const startTime = Date.now();
  log(projectId, "PREPARE", `Stream copying to MP4 (no re-encoding)...`);

  const ffmpegBinary = getFFmpegPath();
  ffmpeg.setFfmpegPath(ffmpegBinary);

  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions([
        "-c",
        "copy", // Stream copy - no re-encoding!
        "-movflags",
        "+faststart", // Web optimization
        "-y",
      ])
      .output(outputPath)
      .on("start", (cmdLine) => {
        log(projectId, "PREPARE", `FFmpeg stream copy started`, {
          command: cmdLine,
        });
      })
      .on("end", () => {
        const duration = Date.now() - startTime;
        log(projectId, "PREPARE", `Stream copy completed`, {
          duration: formatDuration(duration),
        });
        resolve();
      })
      .on("error", (err) => {
        log(
          projectId,
          "PREPARE",
          `Stream copy failed, will fallback to full compression`,
          { error: err.message }
        );
        reject(err);
      })
      .run();
  });
}

// 2. Get the best options for the current machine
async function getEncoderOptions(
  quality: "fast" | "balanced" = "balanced"
): Promise<{ options: string[]; hwType: HWAccelType }> {
  const hwType = await detectHardwareAcceleration();

  // Software fallback options (Universal - Optimized for EC2/Linux CPU)
  const cpuCount = os.cpus().length;
  // Use all cores minus 1 for system stability, but at least 1
  const threads = Math.max(1, cpuCount - 1);

  const softOptions =
    quality === "fast"
      ? [
          "-c:v",
          "libx264",
          "-preset",
          "superfast", // Aggressive speed for intermediate steps
          "-crf",
          "26", // Acceptable quality for temp files
          "-tune",
          "zerolatency", // optimize for processing speed
          "-threads",
          String(threads),
          "-movflags",
          "+faststart",
        ]
      : [
          "-c:v",
          "libx264",
          "-preset",
          "veryfast", // Good balance for final output
          "-crf",
          "23", // Standard quality
          "-threads",
          String(threads),
          "-movflags",
          "+faststart",
        ];

  switch (hwType) {
    case "videotoolbox": // MacOS Hardware
      return {
        hwType,
        options: [
          "-c:v",
          "h264_videotoolbox",
          "-q:v",
          quality === "fast" ? "60" : "50", // 0-100 scale
          "-allow_sw",
          "1",
        ],
      };
    case "nvenc": // NVIDIA GPU
      return {
        hwType,
        options: [
          "-c:v",
          "h264_nvenc",
          "-preset",
          quality === "fast" ? "p1" : "p4",
          "-cq",
          quality === "fast" ? "28" : "23",
        ],
      };
    case "vaapi": // Intel/AMD GPU
      return {
        hwType,
        options: [
          "-c:v",
          "h264_vaapi",
          "-qp",
          quality === "fast" ? "28" : "23",
        ],
      };
    default:
      return { hwType: "none", options: softOptions };
  }
}

async function compressVideo(
  projectId: string,
  inputPath: string,
  outputPath: string
): Promise<void> {
  const startTime = Date.now();
  log(projectId, "COMPRESSION", `Starting video compression...`);

  const ffmpegBinary = getFFmpegPath();
  ffmpeg.setFfmpegPath(ffmpegBinary);

  // Get Optimized Options (GPU or Fast CPU)
  const { options: encoderOptions, hwType } = await getEncoderOptions("fast");

  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions([
        ...encoderOptions,
        "-g",
        "30", // Keyframe every 30 frames for reliable seeking
        "-keyint_min",
        "30", // Minimum keyframe interval
        "-c:a",
        "aac", // Re-encode audio to AAC for compatibility
        "-ar",
        "44100",
        "-ac",
        "2",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-loglevel",
        "error", // Show errors in stderr
      ])
      .output(outputPath)
      .on("start", (cmdLine) => {
        log(projectId, "COMPRESSION", `FFmpeg started with ${hwType}`, {
          command: cmdLine,
        });
      })
      .on("end", () => {
        const duration = Date.now() - startTime;
        log(projectId, "COMPRESSION", `Compression completed (${hwType})`, {
          duration: formatDuration(duration),
        });
        resolve();
      })
      .on("error", (err, stdout, stderr) => {
        log(projectId, "COMPRESSION", `Compression failed`, {
          error: err.message,
          stderr,
        });
        reject(err);
      })
      .run();
  });
}

// Smart video preparation - only compress if necessary
interface PrepareResult {
  preparedPath: string;
  wasCompressed: boolean;
  originalFormat: VideoFormat;
}

async function prepareVideoForUpload(
  projectId: string,
  inputPath: string
): Promise<PrepareResult> {
  const format = await detectVideoFormat(inputPath);

  log(projectId, "PREPARE", `Detected video format`, {
    codec: format.codec,
    container: format.container,
    size: formatBytes(format.fileSize),
    needsReencode: format.needsReencode,
  });

  // If already compatible, just stream copy to MP4 (very fast)
  if (!format.needsReencode) {
    const outputPath = inputPath.replace(/\.[^.]+$/, "_prepared.mp4");

    try {
      await streamCopyToMP4(projectId, inputPath, outputPath);
      return {
        preparedPath: outputPath,
        wasCompressed: false,
        originalFormat: format,
      };
    } catch {
      // Stream copy failed, fall through to full compression
      log(
        projectId,
        "PREPARE",
        `Stream copy failed, falling back to full compression`
      );
    }
  }

  // Full compression needed
  const outputPath = inputPath.replace(/\.[^.]+$/, "_compressed.mp4");
  await compressVideo(projectId, inputPath, outputPath);

  const compressedSize = fs.statSync(outputPath).size;
  log(projectId, "COMPRESSION", "Video prepared for upload", {
    originalSize: formatBytes(format.fileSize),
    preparedSize: formatBytes(compressedSize),
    reduction: ((1 - compressedSize / format.fileSize) * 100).toFixed(1) + "%",
  });

  return {
    preparedPath: outputPath,
    wasCompressed: true,
    originalFormat: format,
  };
}

// Define Schema for Strict JSON Output
const editDecisionListSchema = {
  type: "object" as const,
  properties: {
    project_title: {
      type: "string" as const,
      description: "A professional title for the edited video.",
    },
    segments: {
      type: "array" as const,
      description:
        "A list of video segments to include. CRITICAL: All timestamps must be within the actual video duration specified in the prompt. Do not hallucinate or estimate timestamps.",
      items: {
        type: "object" as const,
        properties: {
          id: {
            type: "integer" as const,
            description: "Unique identifier for the segment (1, 2, 3, ...).",
          },
          source_range: {
            type: "object" as const,
            description:
              "CRITICAL: Exact timestamps from the original video. Both start and end MUST be within the video duration specified in the prompt. Start must be >= 0, end must be <= video duration.",
            properties: {
              start: {
                type: "number" as const,
                description:
                  "Start time in seconds (float, e.g., 12.45). MUST be >= 0 and LESS than the video duration.",
              },
              end: {
                type: "number" as const,
                description:
                  "End time in seconds (float, e.g., 18.50). MUST be > start and <= video duration.",
              },
            },
            required: ["start", "end"],
          },
          script: {
            type: "string" as const,
            description:
              "Voiceover script for TTS. Use narrative style ('First, we navigate to...' NOT 'The user clicks...'). Must flow naturally and match the requested style.",
          },
          visual_cue: {
            type: "string" as const,
            description:
              "Brief description of visual action (e.g., 'Clicking Submit button').",
          },
          reasoning: {
            type: "string" as const,
            description:
              "Brief explanation of why this segment was included and the cut points chosen.",
          },
          action: {
            type: "string" as const,
            enum: ["keep_normal_speed", "speed_up_2x"],
            description:
              "Whether to play the segment at normal speed or speed it up (for long loading/typing).",
          },
          // We will inject this later, but not part of Gemini output schema
          audioPath: {
            type: "string" as const,
            description: "Path to the generated audio file",
          },
        },
        required: [
          "id",
          "source_range",
          "script",
          "visual_cue",
          "reasoning",
          "action",
        ],
      },
    },
  },
  required: ["project_title", "segments"],
};

// Get FFmpeg binary path. FFmpeg is a user-installed prerequisite:
// set FFMPEG_PATH, or have `ffmpeg` (and `ffprobe`) on PATH.
function getFFmpegPath(): string {
  return process.env.FFMPEG_PATH || "ffmpeg";
}

// Helper to format file size
function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

// Initialize Clients
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Initialize the new Google GenAI Client
const genai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY });

// Helper to get audio duration using FFmpeg
async function getDuration(filePath: string): Promise<number> {
  const ffmpegBinary = getFFmpegPath();
  const cmd = `"${ffmpegBinary}" -i "${filePath}" 2>&1`;
  try {
    const { stdout, stderr } = await execAsync(cmd);
    const output = stdout || stderr || "";
    const match = output.match(/Duration: (\d{2}):(\d{2}):(\d{2}\.\d{2})/);
    if (match && match[1] && match[2] && match[3]) {
      const hours = parseFloat(match[1]);
      const minutes = parseFloat(match[2]);
      const seconds = parseFloat(match[3]);
      return hours * 3600 + minutes * 60 + seconds;
    }
  } catch (error: any) {
    if (error.stdout || error.stderr) {
      const output = error.stdout || error.stderr || "";
      const match = output.match(/Duration: (\d{2}):(\d{2}):(\d{2}\.\d{2})/);
      if (match && match[1] && match[2] && match[3]) {
        const hours = parseFloat(match[1]);
        const minutes = parseFloat(match[2]);
        const seconds = parseFloat(match[3]);
        return hours * 3600 + minutes * 60 + seconds;
      }
    }
  }
  return 0;
}

// --- New Segment Rendering Function (Single Segment) ---
// Combines video from source with audio from ElevenLabs
async function renderSegment(
  projectId: string,
  sourceVideoPath: string,
  segment: any,
  projectDir: string,
  sourceVideoDuration?: number // Optional: pass source video duration for validation
): Promise<string | null> {
  const ffmpegBinary = getFFmpegPath();
  ffmpeg.setFfmpegPath(ffmpegBinary);

  // Use Fast Options for intermediate segments (they get concatenated later)
  const { options: encoderOptions } = await getEncoderOptions("fast");

  if (!segment.audioFilename) return null;

  const audioPath = path.join(process.cwd(), "uploads", segment.audioFilename);
  if (!fs.existsSync(audioPath)) {
    log(
      projectId,
      "ASSEMBLY",
      `Audio file missing for segment ${segment.id}, skipping`
    );
    return null;
  }

  // Get source video duration if not provided
  let srcDuration = sourceVideoDuration;
  if (!srcDuration) {
    srcDuration = await getDuration(sourceVideoPath);
  }

  // Validate that segment start doesn't exceed source video duration
  if (segment.source_range.start >= srcDuration) {
    log(
      projectId,
      "ASSEMBLY",
      `Segment ${segment.id} starts beyond video end (${segment.source_range.start}s > ${srcDuration}s), skipping`
    );
    return null;
  }

  const segmentStartTime = Date.now();
  const audioDuration = await getDuration(audioPath);

  // Safety Pad Logic
  const pad = 0.25;
  const start = Math.max(0, segment.source_range.start - pad);
  // Clamp end to not exceed source video duration
  const end = Math.min(segment.source_range.end + pad, srcDuration);
  let videoDuration = end - start;

  // Speed Logic
  let speedFactor = 1.0;
  if (segment.action === "speed_up_2x") {
    speedFactor = 2.0;
    videoDuration = videoDuration / 2;
  }

  // Freeze Frame Logic - extend video if audio is longer
  let freezeDuration = 0;
  if (audioDuration > videoDuration) {
    freezeDuration = audioDuration - videoDuration;
  }

  const tempSegmentPath = path.join(projectDir, `temp_seg_${segment.id}.mp4`);

  // The output duration should match the audio duration exactly
  const outputDuration = audioDuration > 0 ? audioDuration : videoDuration;

  log(projectId, "ASSEMBLY", `Segment ${segment.id} timing`, {
    audioDuration: audioDuration.toFixed(2),
    videoDuration: videoDuration.toFixed(2),
    freezeDuration: freezeDuration.toFixed(2),
    outputDuration: outputDuration.toFixed(2),
  });

  return new Promise<string | null>((resolve, reject) => {
    const duration = end - start;

    // Input 0: Video source (with seek and duration)
    const cmd = ffmpeg(sourceVideoPath).inputOptions([
      `-ss ${start}`,
      `-t ${duration}`,
    ]);

    // Input 1: Audio file (ElevenLabs MP3)
    cmd.input(audioPath);

    // Use complexFilter for proper video+audio handling
    // This ensures both streams are properly mapped through the filter graph
    const filterGraph = [
      // Video chain: setpts -> fps -> (optional tpad)
      {
        filter: "setpts",
        options:
          speedFactor !== 1.0 ? `${1 / speedFactor}*PTS` : "PTS-STARTPTS",
        inputs: "0:v",
        outputs: "v0",
      },
      {
        filter: "fps",
        options: "30",
        inputs: "v0",
        outputs: freezeDuration > 0 ? "v1" : "v",
      },
    ];

    // Add tpad filter if we need to freeze frames
    if (freezeDuration > 0) {
      filterGraph.push({
        filter: "tpad",
        options: `stop_mode=clone:stop_duration=${freezeDuration}`,
        inputs: "v1",
        outputs: "v",
      });
    }

    // Audio: pass through from input 1 (the MP3 file)
    filterGraph.push({
      filter: "anull",
      options: "",
      inputs: "1:a",
      outputs: "a",
    });

    cmd.complexFilter(filterGraph);

    cmd
      .outputOptions([
        // Map the filtered outputs
        "-map",
        "[v]",
        "-map",
        "[a]",
        // Limit output to audio duration
        "-t",
        `${outputDuration}`,
        // Video encoding options
        ...encoderOptions,
        "-r",
        "30",
        // Audio encoding - convert MP3 to AAC with consistent parameters
        "-c:a",
        "aac",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-b:a",
        "192k",
        // Optimize for web playback
        "-movflags",
        "+faststart",
      ])
      .output(tempSegmentPath)
      .on("start", (cmdLine) => {
        log(projectId, "ASSEMBLY", `Segment ${segment.id} FFmpeg command`, {
          command: cmdLine,
        });
      })
      .on("end", () => {
        log(projectId, "ASSEMBLY", `Segment ${segment.id} processed`, {
          duration: formatDuration(Date.now() - segmentStartTime),
        });
        resolve(tempSegmentPath);
      })
      .on("error", (err, stdout, stderr) => {
        log(projectId, "ASSEMBLY", `Segment ${segment.id} failed`, {
          error: err.message,
          stderr: stderr,
        });
        resolve(null); // Continue even if one fails
      })
      .run();
  });
}

// --- New Concatenation Function ---
// Concatenates pre-rendered segments into final video
// All segments should already have consistent encoding parameters (30fps, AAC audio)
async function concatSegments(
  projectId: string,
  projectDir: string,
  segmentFiles: string[]
): Promise<string> {
  const finalVideoPath = path.join(projectDir, "final_output.mp4");
  const listFilePath = path.join(projectDir, "concat_list.txt");
  const fileContent = segmentFiles.map((f) => `file '${f}'`).join("\n");
  fs.writeFileSync(listFilePath, fileContent);

  log(projectId, "ASSEMBLY", `Concatenating ${segmentFiles.length} segments`);
  const concatStartTime = Date.now();

  // Since all segments are pre-rendered with consistent parameters (30fps, AAC audio),
  // we can use stream copy for fast concatenation without re-encoding
  // If that fails, we fall back to re-encoding

  try {
    // First attempt: Stream copy (fast, preserves quality)
    await new Promise<void>((resolve, reject) => {
      ffmpeg()
        .input(listFilePath)
        .inputOptions(["-f concat", "-safe 0"])
        .outputOptions([
          "-c",
          "copy", // Stream copy - no re-encoding
          "-movflags",
          "+faststart",
          "-y",
        ])
        .output(finalVideoPath)
        .on("start", (cmdLine) => {
          log(projectId, "ASSEMBLY", `Concat (stream copy) started`, {
            command: cmdLine,
          });
        })
        .on("end", () => resolve())
        .on("error", (err) => reject(err))
        .run();
    });

    log(projectId, "ASSEMBLY", "Concatenation complete (stream copy)", {
      duration: formatDuration(Date.now() - concatStartTime),
    });
  } catch (streamCopyError: any) {
    // Fallback: Re-encode if stream copy fails
    log(
      projectId,
      "ASSEMBLY",
      "Stream copy failed, falling back to re-encoding",
      { error: streamCopyError.message }
    );

    const { options: encoderOptions } = await getEncoderOptions("balanced");

    await new Promise<void>((resolve, reject) => {
      ffmpeg()
        .input(listFilePath)
        .inputOptions(["-f concat", "-safe 0"])
        .outputOptions([
          // Video: Re-encode with consistent parameters
          ...encoderOptions,
          "-r",
          "30",
          "-g",
          "30",
          "-keyint_min",
          "30",
          // Audio: Re-encode with consistent parameters
          "-c:a",
          "aac",
          "-ar",
          "44100",
          "-ac",
          "2",
          "-b:a",
          "192k",
          "-movflags",
          "+faststart",
          "-y",
        ])
        .output(finalVideoPath)
        .on("start", (cmdLine) => {
          log(projectId, "ASSEMBLY", `Concat (re-encoding) started`, {
            command: cmdLine,
          });
        })
        .on("end", () => resolve())
        .on("error", (err) => reject(err))
        .run();
    });

    log(projectId, "ASSEMBLY", "Concatenation complete (re-encoded)", {
      duration: formatDuration(Date.now() - concatStartTime),
    });
  }

  // Cleanup temp segment files
  if (fs.existsSync(listFilePath)) fs.unlinkSync(listFilePath);
  segmentFiles.forEach((f) => {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  });

  return `${projectId}/final_output.mp4`;
}

export async function processVideo(projectId: string) {
  const overallStartTime = Date.now();
  log(projectId, "SYSTEM", "Starting background job");

  try {
    // 1. Get Project Details
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      log(projectId, "SYSTEM", "Project not found, aborting");
      return;
    }

    // Update Status to PROCESSING
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "PROCESSING" },
    });

    const filePath = project.localPath;

    // Log original file size
    const originalSize = fs.statSync(filePath).size;
    log(projectId, "SYSTEM", "Original video file", {
      path: filePath,
      size: formatBytes(originalSize),
    });

    // ---------------------------------------------------------
    // PHASE A: Ingestion (Optimized Parallel)
    // ---------------------------------------------------------
    const ingestionStartTime = Date.now();
    log(projectId, "SYSTEM", "Starting Phase A: Ingestion (Optimized)");

    // Shared state for prepared video path
    let preparedVideoPath: string | null = null;

    // Task 1: Upload original video to Google AI (starts immediately)
    const uploadTask = async () => {
      const taskStartTime = Date.now();

      log(projectId, "UPLOAD", "Uploading original video to Google AI...");
      const uploadResult = await genai.files.upload({
        file: filePath, // Upload original directly - no waiting for compression!
        config: {
          mimeType: "video/mp4",
          displayName: project.originalFilename,
        },
      });

      const googleFileUri = uploadResult.uri;
      const fileName = uploadResult.name;
      if (!fileName) {
        throw new Error("Google AI upload failed: No filename returned");
      }
      log(projectId, "UPLOAD", "File uploaded", { uri: googleFileUri });

      // Wait for Google AI processing
      let file = await genai.files.get({ name: fileName });
      let waitTime = 0;

      if (!file) {
        throw new Error("Failed to get file from Google AI");
      }

      while (file.state === "PROCESSING") {
        log(
          projectId,
          "UPLOAD",
          `Waiting for Google AI processing... (${waitTime}s)`
        );
        await new Promise((resolve) => setTimeout(resolve, 5000));
        waitTime += 5;
        file = await genai.files.get({ name: fileName });
      }

      if (file.state === "FAILED") {
        throw new Error("Google AI File Manager processing failed");
      }

      log(projectId, "UPLOAD", "Google AI File Ready", {
        state: file.state,
        totalWaitTime: `${waitTime}s`,
        duration: formatDuration(Date.now() - taskStartTime),
      });

      // Save URI
      await prisma.project.update({
        where: { id: projectId },
        data: { googleFileUri },
      });

      return googleFileUri;
    };

    // Task 2: Smart video preparation (runs in parallel with upload)
    const prepareTask = async () => {
      const result = await prepareVideoForUpload(projectId, filePath);
      preparedVideoPath = result.preparedPath;
      return result;
    };

    // Task 3: Audio extraction and transcription
    const audioTask = async () => {
      const taskStartTime = Date.now();
      const audioPath = filePath.replace(/\.[^.]+$/, ".mp3");
      let transcriptionText = "";
      const ffmpegBinary = getFFmpegPath();

      try {
        // Extract audio
        const ffmpegCmd = `"${ffmpegBinary}" -i "${filePath}" -vn -ar 16000 -ac 1 -b:a 128k "${audioPath}" -y 2>&1`;
        log(projectId, "TRANSCODE", "Extracting audio...");
        await execAsync(ffmpegCmd);

        if (fs.existsSync(audioPath) && fs.statSync(audioPath).size > 0) {
          log(projectId, "TRANSCODE", "Audio extracted", {
            size: formatBytes(fs.statSync(audioPath).size),
          });

          // Transcribe
          log(projectId, "AI_PROCESSING", "Sending audio to OpenAI Whisper...");
          const transcription = await openai.audio.transcriptions.create({
            file: fs.createReadStream(audioPath),
            model: "whisper-1",
          });
          transcriptionText = transcription.text;

          fs.unlinkSync(audioPath);
        } else {
          throw new Error("No audio extracted");
        }
      } catch (err: any) {
        log(projectId, "TRANSCODE", "Audio processing warning", { error: err });
        if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
        transcriptionText = "(No audio in video - visual analysis only)";
      }

      log(projectId, "AI_PROCESSING", "Transcription ready", {
        length: transcriptionText.length,
        duration: formatDuration(Date.now() - taskStartTime),
      });

      return transcriptionText;
    };

    // Run all three tasks in parallel:
    // - Upload original to Google AI (for Gemini analysis)
    // - Prepare local copy (stream copy or compress if needed)
    // - Extract audio and transcribe
    const [googleFileUri, prepareResult, transcriptionText] = await Promise.all(
      [uploadTask(), prepareTask(), audioTask()]
    );

    log(projectId, "SYSTEM", "Phase A Completed", {
      duration: formatDuration(Date.now() - ingestionStartTime),
      videoWasCompressed: prepareResult.wasCompressed,
      codec: prepareResult.originalFormat.codec,
    });

    // ---------------------------------------------------------
    // PHASE B: Analysis (Gemini)
    // ---------------------------------------------------------
    const analysisStartTime = Date.now();
    const modelName = process.env.GEMINI_MODEL || "gemini-3-pro-preview";

    // Get actual video duration for prompt accuracy
    const sourceVideoForDuration = prepareResult.preparedPath || filePath;
    const actualVideoDuration = await getDuration(sourceVideoForDuration);
    const formattedDuration = `${Math.floor(actualVideoDuration / 60)}:${String(
      Math.floor(actualVideoDuration % 60)
    ).padStart(2, "0")}`;

    log(projectId, "AI_PROCESSING", `Sending to Gemini (${modelName})...`, {
      videoDuration: `${actualVideoDuration.toFixed(
        2
      )}s (${formattedDuration})`,
    });

    // Helper Prompts Maps
    const stylePrompts: Record<string, string> = {
      professional: "Use a clean, corporate, and authoritative tone.",
      casual: "Use a friendly, conversational, and approachable tone.",
      dynamic: "Use a fast-paced, energetic, and exciting tone.",
      tutorial: "Use a clear, instructional, and step-by-step tone.",
    };

    const timelinePrompts: Record<string, string> = {
      short:
        "Focus on a quick overview. Aggressively cut content. Target < 60s.",
      medium: "Standard pacing. Balance detail with brevity. Target 1-3 mins.",
      long: "Detailed explanation. Include more context. Target 3-5 mins.",
      full: "Comprehensive walkthrough. Minimal cutting. Target 5+ mins.",
    };

    // Construct the rich prompt with strict timestamp constraints
    const promptText = `
You are an expert Video Editor and Copywriter specializing in software demos.
Your goal is to turn a raw screen recording into a polished, professional video based on the user's requirements.

═══════════════════════════════════════════════════════════════════════════════
⚠️  CRITICAL VIDEO CONSTRAINTS - READ CAREFULLY  ⚠️
═══════════════════════════════════════════════════════════════════════════════

📹 VIDEO DURATION: ${actualVideoDuration.toFixed(
      2
    )} seconds (${formattedDuration})

ABSOLUTE RULES (MUST FOLLOW):
1. ALL segment timestamps MUST be within 0 to ${actualVideoDuration.toFixed(
      2
    )} seconds
2. source_range.start MUST be >= 0 and < ${actualVideoDuration.toFixed(2)}
3. source_range.end MUST be > source_range.start and <= ${actualVideoDuration.toFixed(
      2
    )}
4. DO NOT create segments with timestamps beyond ${actualVideoDuration.toFixed(
      2
    )} seconds
5. The LAST segment's end time should be close to ${actualVideoDuration.toFixed(
      2
    )} (the video end)

⛔ VIOLATIONS: Any timestamp >= ${actualVideoDuration.toFixed(
      2
    )} will cause the segment to FAIL

═══════════════════════════════════════════════════════════════════════════════

CONTEXT:
- Product Description: ${project.productDescription}
- User Goal: ${project.userGoal}
- Style: ${project.style} (${stylePrompts[project.style] || "Professional"})
- Target Pacing: ${project.timeline} (${
      timelinePrompts[project.timeline] || "Standard"
    })
- Special Instructions: ${project.instructions || "None"}

AUDIO TRANSCRIPTION FROM VIDEO:
"${transcriptionText}"

YOUR TASK:
1. WATCH the video carefully and note the ACTUAL timestamps of events
2. Create segments ONLY using timestamps you SEE in the video (0 to ${actualVideoDuration.toFixed(
      2
    )}s)
3. Cut out dead air, loading screens, mistakes, or irrelevant sections
4. Write a cohesive voiceover script - use narrative style ("First, we'll..." NOT "The user clicks...")
5. The script must match the requested Style and flow naturally for TTS

SEGMENT GUIDELINES:
- Each segment should cover a logical action or step
- Ensure smooth transitions between segments
- Keep segments between 3-15 seconds when possible
- Cover the ENTIRE video from start (0s) to end (${actualVideoDuration.toFixed(
      2
    )}s)

Return ONLY the JSON object matching the provided schema. Double-check all timestamps are valid!
    `;

    const result = await genai.models.generateContent({
      model: modelName,
      contents: [
        {
          role: "user",
          parts: [
            {
              fileData: {
                fileUri: googleFileUri,
                mimeType: "video/mp4",
              },
            },
            {
              text: promptText,
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: editDecisionListSchema,
      },
    });

    // Extract text from the new response structure (result IS the response)
    const geminiResponseText =
      result.candidates?.[0]?.content?.parts?.[0]?.text || "";

    let geminiResponse;
    let finalVideoPath = null;

    try {
      geminiResponse = JSON.parse(geminiResponseText);
      log(projectId, "AI_PROCESSING", "Gemini Response Received", {
        duration: formatDuration(Date.now() - analysisStartTime),
      });

      // ---------------------------------------------------------
      // PHASE C & D PIPELINED: Audio Generation -> Video Rendering
      // ---------------------------------------------------------
      const pipelineStartTime = Date.now();

      if (geminiResponse.segments && Array.isArray(geminiResponse.segments)) {
        log(
          projectId,
          "SYSTEM",
          `Starting Pipelined Assembly for ${geminiResponse.segments.length} segments...`
        );

        const projectAudioDir = path.join(process.cwd(), "uploads", projectId);
        if (!fs.existsSync(projectAudioDir)) {
          fs.mkdirSync(projectAudioDir, { recursive: true });
        }

        // Use prepared video for assembly (stream-copied or compressed)
        const sourceForAssembly =
          preparedVideoPath && fs.existsSync(preparedVideoPath)
            ? preparedVideoPath
            : filePath;

        // Get source video duration once for validation
        const sourceVideoDuration = await getDuration(sourceForAssembly);
        log(
          projectId,
          "ASSEMBLY",
          `Source video duration: ${sourceVideoDuration.toFixed(2)}s`
        );

        // Limit concurrency for video rendering to avoid CPU overload
        const cpuCount = os.cpus().length;
        // Use HW Check to determine limit. If HW is 'none', limit to (CPUs - 1). If HW, limit to 6.
        const hwType = await detectHardwareAcceleration();
        const limitVal = hwType === "none" ? Math.max(1, cpuCount - 1) : 6;
        const renderLimit = pLimit(limitVal);

        log(
          projectId,
          "ASSEMBLY",
          `Render concurrency: ${limitVal} (${hwType})`
        );

        const segmentPromises: Promise<string | null>[] = [];

        // Sequential Audio Generation Loop
        // We generate audio sequentially for context, but spawn render tasks immediately
        let previousText = "";

        for (const segment of geminiResponse.segments) {
          // 1. Generate Audio (Waits)
          try {
            const audioBuffer = await generateSegmentAudio(
              segment.script,
              project.voiceId || "21m00Tcm4TlvDq8ikWAM",
              previousText
            );

            const audioFileName = `audio-segment-${segment.id}.mp3`;
            const audioFilePath = path.join(projectAudioDir, audioFileName);
            fs.writeFileSync(audioFilePath, audioBuffer);

            segment.audioFilename = `${projectId}/${audioFileName}`;
            previousText = segment.script; // Update context

            // 2. Spawn Render Task (Background - Don't Await!)
            const renderTask = renderLimit(async () => {
              return await renderSegment(
                projectId,
                sourceForAssembly,
                segment,
                projectAudioDir,
                sourceVideoDuration
              );
            });
            segmentPromises.push(renderTask);

            log(
              projectId,
              "TTS",
              `Segment ${segment.id} audio ready -> Queued render`
            );
          } catch (audioErr) {
            log(
              projectId,
              "TTS",
              `Failed to generate audio for segment ${segment.id}`,
              audioErr
            );
            segment.audioError = "Failed to generate audio";
            // Push a null promise so indices match if needed (though we filter later)
            segmentPromises.push(Promise.resolve(null));
          }
        }

        // 3. Wait for all background video renders to finish
        log(
          projectId,
          "ASSEMBLY",
          "All audio generated. Waiting for pending video renders..."
        );
        const renderedSegments = await Promise.all(segmentPromises);

        // Filter valid paths
        const validSegmentFiles = renderedSegments.filter(
          (p): p is string => p !== null && fs.existsSync(p)
        );

        if (validSegmentFiles.length > 0) {
          // 4. Concatenate
          finalVideoPath = await concatSegments(
            projectId,
            projectAudioDir,
            validSegmentFiles
          );
        } else {
          log(projectId, "ASSEMBLY", "No valid segments rendered.");
        }

        // Cleanup prepared video (stream-copied or compressed)
        if (preparedVideoPath && fs.existsSync(preparedVideoPath)) {
          fs.unlinkSync(preparedVideoPath);
          log(projectId, "CLEANUP", "Removed prepared source video");
        }
      }

      // Stringify back for storage
      geminiResponse = JSON.stringify(geminiResponse);
    } catch (e) {
      log(
        projectId,
        "AI_PROCESSING",
        "Failed to parse Gemini JSON response",
        geminiResponseText
      );
      geminiResponse = geminiResponseText;
    }

    // ---------------------------------------------------------
    // STEP 7: Finalize
    // ---------------------------------------------------------
    await prisma.project.update({
      where: { id: projectId },
      data: {
        status: "COMPLETED",
        transcription: transcriptionText,
        geminiAnalysis: geminiResponse,
        finalVideoPath: finalVideoPath,
      },
    });

    const totalDuration = Date.now() - overallStartTime;
    log(projectId, "CLEANUP", "Job completed successfully", {
      totalDuration: formatDuration(totalDuration),
    });
  } catch (error: any) {
    log(projectId, "SYSTEM", "Job Failed", error);

    await prisma.project.update({
      where: { id: projectId },
      data: {
        status: "FAILED",
        error: error.message || "Unknown error",
      },
    });
  }
}
