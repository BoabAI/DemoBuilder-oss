import { ElevenLabsClient } from "elevenlabs";

const elevenlabs = new ElevenLabsClient({
  apiKey: process.env.ELEVENLABS_API_KEY,
});

/**
 * Generates audio for a given text segment using ElevenLabs.
 * @param text The text to convert to speech.
 * @param voiceId The ID of the voice to use.
 * @param previousText Optional context from the previous segment (not currently used by simple TTS but good for future).
 * @returns A Buffer containing the audio data.
 */
export async function generateSegmentAudio(
  text: string,
  voiceId: string,
  _previousText?: string
): Promise<Buffer> {
  if (!process.env.ELEVENLABS_API_KEY) {
    throw new Error("ELEVENLABS_API_KEY is not set");
  }

  try {
    const audioStream = await elevenlabs.textToSpeech.convert(voiceId, {
      text,
      model_id: "eleven_multilingual_v2",
      output_format: "mp3_44100_128",
    });

    // Convert the stream to a Buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch (error) {
    console.error("Error generating audio with ElevenLabs:", error);
    throw error;
  }
}

/**
 * Lists available voices from ElevenLabs.
 * Lists only voices in the user's library (cloned + premade).
 */
export async function listVoices() {
    if (!process.env.ELEVENLABS_API_KEY) {
        throw new Error("ELEVENLABS_API_KEY is not set");
      }
    
      try {
        // Get voices from the user's library (My Voices)
        // These are voices the user has added or cloned.
        const response = await elevenlabs.voices.getAll();
        
        return response.voices.map(voice => ({
            id: voice.voice_id,
            name: voice.name,
            category: voice.category,
            previewUrl: voice.preview_url,
            labels: voice.labels,
            source: 'library'
        }));

      } catch (error) {
        console.error("Error listing voices from ElevenLabs:", error);
        throw error;
      }
}
