export interface TextToken {
  text: string;
  isWord: boolean;
  sentence: string;
}

export function joinPdfLines(lines: string[]): string {
  let result = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (result.endsWith("-") && /^[a-z]/.test(line)) {
      result = result.slice(0, -1) + line;
    } else if (result) {
      result += " " + line;
    } else {
      result = line;
    }
  }
  return result.replace(/\s+/g, " ").trim();
}

export function stripSubtitleMetadata(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => {
      const t = line.trim();
      if (!t || t === "WEBVTT") return false;
      if (/^\d+$/.test(t)) return false;
      if (/^\d{2}:\d{2}[:.]\d{2}/.test(t) || t.includes("-->")) return false;
      return true;
    })
    .map((line) => line.replace(/<[^>]+>/g, "").trim())
    .filter(Boolean)
    .join(" ");
}

export function tokenizeWithSentences(rawText: string): TextToken[] {
  const tokens: TextToken[] = [];
  const sentences = rawText.split(/(?<=[.!?])\s+|\n+/);

  for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
    const sentence = sentences[sIdx].trim();
    if (!sentence) continue;

    const parts = sentence.split(/([A-Za-z][A-Za-z'-]*)/g);
    for (const part of parts) {
      if (!part) continue;
      const isWord = /^[A-Za-z][A-Za-z'-]*$/.test(part);
      tokens.push({ text: part, isWord, sentence });
    }

    if (sIdx < sentences.length - 1) {
      tokens.push({ text: " ", isWord: false, sentence });
    }
  }

  return tokens;
}

/**
 * Extracts the sentence containing `offset` from raw text (e.g. a PDF textLayer or paragraph),
 * respecting sentence-ending punctuation and paragraph breaks while ignoring single line wraps.
 */
export function extractSentenceAtOffset(rawText: string, offset: number): string {
  if (!rawText) return "";
  const pos = Math.max(0, Math.min(offset, rawText.length));
  const isEndPunct = (ch: string) => ch === "." || ch === "!" || ch === "?";
  const isAfterBoundary = (idx: number) =>
    idx >= rawText.length || /[\s"'”’)\]]/.test(rawText[idx]);

  let start = 0;
  for (let i = pos; i > 0; i--) {
    if (rawText[i - 1] === "\n" && i >= 2 && rawText[i - 2] === "\n") {
      start = i;
      break;
    }
    if (isEndPunct(rawText[i - 1]) && isAfterBoundary(i)) {
      start = i;
      break;
    }
  }

  let end = rawText.length;
  for (let j = pos; j < rawText.length; j++) {
    if (rawText[j] === "\n" && j + 1 < rawText.length && rawText[j + 1] === "\n") {
      end = j;
      break;
    }
    if (isEndPunct(rawText[j]) && isAfterBoundary(j + 1)) {
      end = j + 1;
      while (end < rawText.length && /["'”’)\]]/.test(rawText[end])) {
        end++;
      }
      break;
    }
  }

  return rawText
    .slice(start, end)
    .replace(/-\s*\n\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
