export interface ParsedDelimited {
  delimiter: string;
  rows: string[][];
}

export interface CsvColumnMapping {
  word: number;
  meaning: number;
  ipa: number;
  example: number;
  collocations: number;
  tags: number;
}

export function detectDelimiter(sample: string): string {
  const firstLine = sample.split(/\r?\n/, 1)[0] ?? "";
  const counts = [
    { d: "\t", n: (firstLine.match(/\t/g) ?? []).length },
    { d: ",", n: (firstLine.match(/,/g) ?? []).length },
    { d: ";", n: (firstLine.match(/;/g) ?? []).length },
  ];
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ",";
}

function parseAnkiSeparatorDirective(line: string): string | null {
  const match = line.match(/^#separator\s*:\s*(.+)$/i);
  if (!match) return null;
  const val = match[1].trim().toLowerCase();
  if (val === "tab" || val === "\\t") return "\t";
  if (val === "comma") return ",";
  if (val === "semicolon") return ";";
  if (val === "pipe") return "|";
  if (val === "space") return " ";
  return val.length === 1 ? val : null;
}

export function parseDelimitedText(rawText: string): ParsedDelimited {
  let text = rawText.replace(/^\uFEFF/, "");
  let forcedDelimiter: string | null = null;

  // Strip Anki plain-text export metadata headers (#separator:tab, #html:true, etc.)
  const lines = text.split(/\r?\n/);
  let dataStartIdx = 0;
  while (dataStartIdx < lines.length) {
    const line = lines[dataStartIdx] ?? "";
    const trimmed = line.trim();
    if (trimmed.startsWith("#")) {
      const sep = parseAnkiSeparatorDirective(trimmed);
      if (sep) forcedDelimiter = sep;
      dataStartIdx += 1;
      continue;
    }
    if (trimmed.length === 0) {
      dataStartIdx += 1;
      continue;
    }
    break;
  }
  if (dataStartIdx > 0) {
    text = lines.slice(dataStartIdx).join("\n");
  }

  const delimiter = forcedDelimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }

  return { delimiter, rows };
}

export function suggestColumnMapping(headers: string[]): CsvColumnMapping {
  const norm = headers.map((h) => h.trim().toLowerCase());
  const findCol = (patterns: string[], exclude: Set<number>): number => {
    for (let i = 0; i < norm.length; i += 1) {
      if (exclude.has(i)) continue;
      if (patterns.some((p) => norm[i].includes(p))) {
        return i;
      }
    }
    return -1;
  };

  const used = new Set<number>();
  let word = findCol(["word", "term", "front", "english", "vocab", "từ"], used);
  if (word === -1 && norm.length > 0) word = 0;
  if (word >= 0) used.add(word);

  let meaning = findCol(
    ["meaning", "definition", "back", "vietnamese", "nghĩa", "translate", "gloss"],
    used,
  );
  if (meaning === -1 && norm.length > 1) meaning = used.has(1) ? 0 : 1;
  if (meaning >= 0) used.add(meaning);

  const ipa = findCol(["ipa", "phonetic", "pronun", "phiên âm"], used);
  if (ipa >= 0) used.add(ipa);

  const example = findCol(["example", "sentence", "context", "ví dụ"], used);
  if (example >= 0) used.add(example);

  const collocations = findCol(["collocation", "phrase", "cụm"], used);
  if (collocations >= 0) used.add(collocations);

  const tags = findCol(["tag", "label", "nhãn", "topic"], used);

  return { word, meaning, ipa, example, collocations, tags };
}
