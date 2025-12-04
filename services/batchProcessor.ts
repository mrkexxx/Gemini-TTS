import type { Dispatch, SetStateAction } from 'react';
import { Settings, JobPart, JobPartStatus, Chapter } from '../types';
import { splitText } from './textSplitter';
import { generateTts } from './geminiService';
import { MAX_RETRIES } from '../constants';

// This is a global variable from the JSZip CDN script
declare const JSZip: any;

interface ProcessBatchParams {
  text: string;
  fileName: string;
  settings: Settings;
  // FIX: Replaced React.Dispatch and React.SetStateAction with imported types to resolve namespace errors.
  setJobParts: Dispatch<SetStateAction<JobPart[]>>;
  setOverallStatus: Dispatch<SetStateAction<string>>;
  signal: AbortSignal;
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function processPart(
  part: JobPart,
  settings: Settings,
  updatePart: (partId: number, newProps: Partial<JobPart>) => void,
  signal: AbortSignal
): Promise<Blob | null> {
  if (signal.aborted) {
    updatePart(part.id, { status: JobPartStatus.Cancelled });
    return null;
  }
  updatePart(part.id, { status: JobPartStatus.Processing });

  for (let i = 0; i <= MAX_RETRIES; i++) {
    try {
      const audioBlob = await generateTts(part.text, settings, signal);
      updatePart(part.id, { status: JobPartStatus.Done });
      return audioBlob;
    } catch (error: any) {
      if (signal.aborted) {
        updatePart(part.id, { status: JobPartStatus.Cancelled, errorMessage: 'Cancelled' });
        return null;
      }
      console.error(`Error processing part ${part.id}, attempt ${i + 1}:`, error);
      if (i < MAX_RETRIES) {
        updatePart(part.id, { retries: i + 1, errorMessage: `Lỗi: ${error.message}. Thử lại...` });
        await delay(1000 * (i + 1)); // Exponential backoff
      } else {
        updatePart(part.id, { status: JobPartStatus.Failed, errorMessage: `Lỗi: ${error.message}` });
        return null;
      }
    }
  }
  return null;
}

export async function processBatch({ text, fileName, settings, setJobParts, setOverallStatus, signal }: ProcessBatchParams) {
  try {
    setOverallStatus('Chuẩn bị...');
    
    setOverallStatus('Đang chia phần văn bản...');
    const textParts = splitText(text, settings);

    const initialJobParts: JobPart[] = textParts.map((p, i) => ({
      id: i + 1,
      text: p,
      wordCount: p.split(/\s+/).length,
      status: JobPartStatus.Pending,
      retries: 0,
      outputFileName: `${(i + 1).toString().padStart(3, '0')}.wav`,
    }));
    setJobParts(initialJobParts);

    const zip = new JSZip();
    const results: { id: number, blob: Blob | null }[] = [];
    const activePromises = new Set<Promise<void>>();

    const updatePart = (partId: number, newProps: Partial<JobPart>) => {
      setJobParts(prev => prev.map(p => p.id === partId ? { ...p, ...newProps } : p));
    };

    setOverallStatus(`Đang xử lý ${initialJobParts.length} phần với ${settings.concurrentJobs} luồng...`);

    for (const part of initialJobParts) {
      if (signal.aborted) {
        updatePart(part.id, { status: JobPartStatus.Cancelled });
        break;
      }

      while (activePromises.size >= settings.concurrentJobs) {
        await Promise.race(Array.from(activePromises));
      }

      if (signal.aborted) {
        updatePart(part.id, { status: JobPartStatus.Cancelled });
        break;
      }
      
      if (settings.requestDelay > 0) {
        await delay(settings.requestDelay);
      }
      
      if (signal.aborted) {
        updatePart(part.id, { status: JobPartStatus.Cancelled });
        break;
      }

      const promise = processPart(part, settings, updatePart, signal)
        .then(blob => {
          results.push({ id: part.id, blob });
        })
        .catch(err => {
          console.error(`Unhandled error for part ${part.id} in batch processor:`, err);
        })
        .finally(() => {
          activePromises.delete(promise);
        });

      activePromises.add(promise);
    }
    
    await Promise.all(Array.from(activePromises));

    if (signal.aborted) return;
    
    setOverallStatus('Đang tạo các file đầu ra...');
    results.sort((a, b) => a.id - b.id);

    const chapters: Chapter[] = [];
    let chapterGenerationFailed = false;

    // Use a more robust, cross-browser compatible way to get AudioContext
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    const audioContext = AudioContext ? new AudioContext() : null;

    if (!audioContext) {
        console.warn("Browser does not support AudioContext. Skipping chapter generation.");
        chapterGenerationFailed = true;
    }

    let totalDurationMs = 0;
    
    for (const result of results) {
        if(result.blob) {
            const outFileName = `${result.id.toString().padStart(3, '0')}.wav`;
            zip.file(outFileName, result.blob);

            // Calculate duration only if possible and handle errors gracefully
            if (!chapterGenerationFailed && audioContext) {
                try {
                    const arrayBuffer = await result.blob.arrayBuffer();
                    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                    const durationMs = audioBuffer.duration * 1000;
                    chapters.push({
                        part: result.id,
                        startMs: totalDurationMs,
                        durationMs: durationMs,
                        path: outFileName,
                    });
                    totalDurationMs += durationMs;
                } catch(e) {
                    console.error("Could not decode audio to get duration. Disabling chapter generation for the rest of the job.", e);
                    // If one part fails, we can't create a valid chapter list, so disable it entirely.
                    chapterGenerationFailed = true;
                    chapters.length = 0; // Clear any partial chapters
                }
            }
        }
    }
    
    if (audioContext) {
        await audioContext.close();
    }

    if (chapterGenerationFailed) {
        setOverallStatus('Cảnh báo: Không thể tính toán thời lượng audio, sẽ bỏ qua việc tạo file chapters.json.');
        await delay(2500); // Give user time to see the warning
    }
    
    if (settings.makePartsTxt) {
        const partsContent = initialJobParts.map(p => `Phần ${p.id}: ${p.wordCount} từ`).join('\n');
        zip.file('parts.txt', partsContent);
    }
    
    // Only create chapter-related files if chapters were successfully generated
    if (settings.autoMerge && !chapterGenerationFailed) {
        zip.file('chapters.json', JSON.stringify(chapters, null, 2));

        const ffmpegCommand = `ffmpeg -f concat -safe 0 -i parts_file_list.txt -c copy final_merged.wav`;
        const partsFileListContent = chapters.map(c => `file '${c.path}'`).join('\n');
        
        zip.file('parts_file_list.txt', partsFileListContent);
        
        const mergeInstructions = `
Để gộp các file audio, bạn cần cài đặt ffmpeg.
Sau đó, giải nén file zip này và chạy lệnh sau trong terminal/command prompt từ thư mục đã giải nén:

${ffmpegCommand}

File 'parts_file_list.txt' đã được tạo sẵn cho bạn.
`;
        zip.file('merge_instructions.txt', mergeInstructions);
    }
    
    setOverallStatus('Đang nén file... Sẽ sớm bắt đầu tải xuống.');
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName.replace('.txt', '')}_tts_output.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
  } catch (error: any) {
    console.error('Batch processing failed:', error);
    setOverallStatus(`Đã xảy ra lỗi: ${error.message}`);
  }
}