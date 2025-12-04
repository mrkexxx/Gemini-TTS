
import { SplitMode, Settings } from '../types';

function splitByDelimiter(text: string, delimiter: string): string[] {
  return text.split(delimiter).map(s => s.trim()).filter(Boolean);
}

function splitByWords(text: string, wordQuota: number): string[] {
    const parts: string[] = [];
    const words = text.split(/(\s+)/); // Split by whitespace, keeping delimiters
    const maxQuota = wordQuota * 1.1;
    let currentPart: string[] = [];
    let currentWordCount = 0;

    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const isWhitespace = /^\s+$/.test(word);

        if (!isWhitespace) {
            currentWordCount++;
        }
        currentPart.push(word);

        if (currentWordCount >= wordQuota) {
            // Look ahead for a good split point (sentence end or paragraph break)
            let splitIndex = -1;
            for (let j = i + 1; j < words.length && (currentWordCount + (j - i) / 2) < maxQuota; j++) {
                if (/[.?!]/.test(words[j]) || (/\n\s*\n/.test(words[j]))) {
                    splitIndex = j;
                    break;
                }
            }

            if (splitIndex !== -1) {
                // Found a good split point, move words to the current part
                for (let k = i + 1; k <= splitIndex; k++) {
                    currentPart.push(words[k]);
                }
                i = splitIndex; // Move main loop cursor
            }

            parts.push(currentPart.join('').trim());
            currentPart = [];
            currentWordCount = 0;
        }
    }

    if (currentPart.length > 0) {
        parts.push(currentPart.join('').trim());
    }

    return parts.filter(Boolean);
}


export function splitText(text: string, settings: Settings): string[] {
  if (settings.splitMode === SplitMode.ByDelimiter) {
    return splitByDelimiter(text, settings.delimiter);
  }
  return splitByWords(text, settings.wordQuota);
}
