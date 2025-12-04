
import { GoogleGenAI, Modality } from "@google/genai";
import { Settings } from "../types";

// This function is not exposed in the SDK, so we define it here for type safety
// This is a global variable from the JSZip CDN script
declare const JSZip: any;

// Helper function to write strings to a DataView
function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

// Helper function to convert raw PCM to WAV blob
function pcmToWavBlob(pcmData: Uint8Array, sampleRate: number, numChannels: number, bitsPerSample: number): Blob {
  const dataSize = pcmData.length;
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);
  
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  
  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true); // file-size - 8
  writeString(view, 8, 'WAVE');
  
  // fmt chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // chunk size
  view.setUint16(20, 1, true); // audio format (1 = PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  
  // data chunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);
  
  return new Blob([view.buffer, pcmData], { type: 'audio/wav' });
}

/**
 * Parses a Gemini API response and builds a detailed, user-friendly error message.
 * @param response The full response object from the API.
 * @returns A string containing the detailed error message.
 */
function buildDetailedErrorMessage(response: any): string {
  const messages: string[] = [];

  // Case 1: Prompt was blocked entirely before generating a candidate.
  if (!response.candidates || response.candidates.length === 0) {
    if (response.promptFeedback?.blockReason) {
      messages.push(`Request blocked. Reason: ${response.promptFeedback.blockReason}.`);
      
      const harmfulCategories = response.promptFeedback.safetyRatings
        ?.filter((r: any) => r.probability !== 'NEGLIGIBLE' && r.probability !== 'LOW')
        .map((r: any) => r.category.replace('HARM_CATEGORY_', ''))
        .join(', ');
      
      if (harmfulCategories) {
        messages.push(`Detected harmful content categories: ${harmfulCategories}.`);
      }
      return messages.join(' ');
    }
    return "API returned no data. The request may have been invalid or blocked for an unknown reason.";
  }

  // Case 2: Got a candidate, but it failed or has no audio data.
  const candidate = response.candidates[0];
  messages.push("API did not return audio data.");

  if (candidate.finishReason && candidate.finishReason !== 'STOP') {
    switch (candidate.finishReason) {
      case 'MAX_TOKENS':
        messages.push("Reason: The text part is too long and exceeds the model's token limit.");
        break;
      case 'SAFETY':
        messages.push("Reason: The request was blocked due to safety concerns detected in the text.");
        break;
      case 'RECITATION':
        messages.push("Reason: The request was blocked to prevent recitation of copyrighted material.");
        break;
      case 'OTHER':
        messages.push("Reason: An unspecified API error occurred. This can sometimes be caused by unsupported characters or an internal server issue.");
        break;
      default:
        messages.push(`Processing stopped unexpectedly (${candidate.finishReason}).`);
    }
  }

  const harmfulCategories = candidate.safetyRatings
    ?.filter((r: any) => r.probability !== 'NEGLIGIBLE' && r.probability !== 'LOW')
    .map((r: any) => r.category.replace('HARM_CATEGORY_', ''))
    .join(', ');
    
  if (harmfulCategories) {
    messages.push(`Detected potentially harmful content in categories: ${harmfulCategories}.`);
  }

  return messages.join(' ');
}

/**
 * Converts a numerical speed setting into a natural language description.
 * This is more reliable for prompting the TTS model than using raw numbers.
 * @param speed The numerical speed value (e.g., 0.8, 1.0, 1.5).
 * @returns A descriptive string (e.g., "slowly", "quickly") or null if speed is normal.
 */
function getSpeedDescription(speed: number): string | null {
  if (speed >= 1.7) return "very quickly";
  if (speed >= 1.3) return "quickly";
  if (speed > 1.0) return "at a slightly faster pace";
  if (speed <= 0.6) return "very slowly";
  if (speed <= 0.8) return "slowly";
  if (speed < 1.0) return "at a slightly slower pace";
  return null; // Normal speed
}

/**
 * Converts a numerical pitch setting into a natural language description.
 * @param pitch The numerical pitch value (e.g., -10 to 10).
 * @returns A descriptive string or null if pitch is normal.
 */
function getPitchDescription(pitch: number): string | null {
  if (Math.abs(pitch) < 0.1) return null; // Treat close to 0 as normal
  if (pitch >= 7) return "very high pitch";
  if (pitch >= 4) return "high pitch";
  if (pitch >= 1) return "slightly higher pitch";
  if (pitch <= -7) return "very low pitch";
  if (pitch <= -4) return "low pitch";
  if (pitch <= -1) return "slightly lower pitch";
  return null;
}


export async function generateTts(
  text: string,
  settings: Settings,
  signal: AbortSignal
): Promise<Blob> {
  // A new instance is created for each API call to use the provided API key.
  const ai = new GoogleGenAI({ apiKey: settings.apiKey });

  // Sanitize the input text. Collapse all whitespace into a single space
  // to prevent issues with newlines or other special space characters.
  const sanitizedText = text.trim().replace(/\s+/g, ' ');
  if (!sanitizedText) {
    throw new Error("Input text for this part is empty after sanitization.");
  }

  let prompt = sanitizedText;

  // The TTS model responds best to a direct "Instruction: Text" format.
  // We combine style, speed, and pitch into a single, unambiguous instruction prefix.
  const hasStyle = settings.style && settings.style.trim();
  const speedDescription = getSpeedDescription(settings.speed);
  const pitchDescription = getPitchDescription(settings.pitch || 0);

  if (hasStyle || speedDescription || pitchDescription) {
    let instruction = "";
    if (hasStyle) {
      instruction = settings.style.trim();
      // Remove a trailing period to avoid ".." when we add more instructions or the colon.
      if (instruction.endsWith('.')) {
        instruction = instruction.slice(0, -1);
      }
    }

    const extraInstructions = [];
    if (speedDescription) extraInstructions.push(`speaking ${speedDescription}`);
    if (pitchDescription) extraInstructions.push(`with a ${pitchDescription}`);

    if (extraInstructions.length > 0) {
      const extras = extraInstructions.join(" and ");
      // If there's already a style instruction, append with a comma. Otherwise, start fresh.
      instruction = instruction ? `${instruction}, ${extras}` : `Speak ${extras}`;
    }

    prompt = `${instruction}: ${sanitizedText}`;
  }


  if (signal.aborted) {
    throw new Error('Operation cancelled');
  }

  // Build the speech configuration, including the language hint if provided.
  const speechConfig: {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: string } };
      languageCode?: string;
  } = {
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: settings.voice },
      },
  };

  if (settings.langHint && settings.langHint !== "Auto (no hint)") {
      speechConfig.languageCode = settings.langHint;
  }

  let response;
  try {
    response = await ai.models.generateContent({
      model: settings.model,
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: speechConfig,
      },
    });
  } catch (error: any) {
    if (error.message?.toLowerCase().includes('api key not valid')) {
      throw new Error("Invalid API Key. Please check the key in the Settings tab and save.");
    }
    // Re-throw other network or SDK-level errors.
    throw error;
  }
  
  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

  if (!base64Audio) {
    // Log the full response for easier debugging by the developer.
    console.error("Audio generation failed. Full API response:", JSON.stringify(response, null, 2));
    const errorMessage = buildDetailedErrorMessage(response);
    throw new Error(errorMessage);
  }

  const audioBytesStr = atob(base64Audio);
  const pcmData = new Uint8Array(audioBytesStr.length);
  for (let i = 0; i < audioBytesStr.length; i++) {
    pcmData[i] = audioBytesStr.charCodeAt(i);
  }
  
  // Per documentation, TTS returns raw PCM data. We convert it to a WAV file to make it playable.
  // Sample rate is 24kHz, 1 channel, 16-bit signed PCM.
  return pcmToWavBlob(pcmData, 24000, 1, 16);
}
