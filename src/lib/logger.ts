export type LogStage =
  | "UPLOAD"
  | "TRANSCODE"
  | "AI_PROCESSING"
  | "CLEANUP"
  | "SYSTEM"
  | "ASSEMBLY"
  | "COMPRESSION"
  | "TTS"
  | "PREPARE";

export function log(
  projectId: string | "SYSTEM",
  stage: LogStage,
  message: string,
  data?: any
) {
  const timestamp = new Date().toISOString();
  const icon = {
    UPLOAD: "📤",
    TRANSCODE: "⚙️",
    AI_PROCESSING: "🧠",
    CLEANUP: "🧹",
    SYSTEM: "🖥️",
    ASSEMBLY: "🎬",
    COMPRESSION: "🗜️",
    TTS: "🎙️",
    PREPARE: "📦",
  }[stage];

  console.log(`\n${icon} [${timestamp}] [${stage}] Project: ${projectId}`);
  console.log(`   ${message}`);

  if (data) {
    if (data instanceof Error) {
      console.error(`   ❌ Error: ${data.message}`);
      if (data.stack) console.error(data.stack);
    } else {
      console.log(`   Details:`, JSON.stringify(data, null, 2));
    }
  }
}
