
import { Settings, SplitMode } from './types';

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  splitMode: SplitMode.ByWords,
  wordQuota: 400,
  delimiter: "***",
  voice: "Sulafat",
  model: "gemini-2.5-flash-preview-tts",
  speed: 1.0,
  pitch: 0,
  langHint: "Auto (no hint)",
  style: "Read aloud in a warm and friendly tone.",
  stylePresets: [
    "Read aloud in a warm and friendly tone.",
    "Speak in a clear, professional narrator voice for an audiobook.",
    "Deliver the text as if giving an energetic and exciting presentation.",
    "Read in a calm and soothing voice for a meditation guide."
  ],
  autoMerge: true,
  makePartsTxt: true,
  concurrentJobs: 5,
  requestDelay: 200,
};

export const VOICE_OPTIONS = [
    "Sulafat", "Puck", "Charon", "Kore", "Fenrir", "Zephyr", "Enceladus"
];

export const MODEL_OPTIONS = [
    "gemini-2.5-flash-preview-tts"
];

export const LANG_HINT_OPTIONS = [
    "Auto (no hint)", "vi-VN", "en-US", "en-GB", "es-ES", "fr-FR", "de-DE", "ja-JP", "ko-KR"
];

export const MAX_RETRIES = 2;
