
export enum SplitMode {
  ByWords = "by_words",
  ByDelimiter = "by_delimiter",
}

export interface Settings {
  apiKey: string;
  splitMode: SplitMode;
  wordQuota: number;
  delimiter: string;
  voice: string;
  model: string;
  speed: number;
  pitch: number;
  langHint: string;
  style: string;
  stylePresets: string[];
  autoMerge: boolean;
  makePartsTxt: boolean;
  concurrentJobs: number;
  requestDelay: number;
}

export enum JobPartStatus {
  Pending = "Pending",
  Processing = "Processing",
  Done = "Done",
  Failed = "Failed",
  Cancelled = "Cancelled",
}

export interface JobPart {
  id: number;
  text: string;
  wordCount: number;
  status: JobPartStatus;
  retries: number;
  outputFileName?: string;
  errorMessage?: string;
}

export interface Chapter {
  part: number;
  startMs: number;
  durationMs: number;
  path: string;
}
