export interface CharPos {
  ch: string;
  segmentIndex: number;
  startOffset: number;
  endOffset: number;
}

export interface TextSegmentInput {
  text: string;
  needsBoundarySpaceBefore: boolean;
}

/**
 * Pure helper that normalizes text segments (collapsing whitespace runs to a single space
 * and inserting virtual spaces at block/PDF-line boundaries) while keeping exact
 * character-offset mappings back to each source segment.
 */
export function buildNormalizedCharMap(segments: TextSegmentInput[]): {
  normalized: string;
  positions: CharPos[];
} {
  const chars: string[] = [];
  const positions: CharPos[] = [];

  for (let segIdx = 0; segIdx < segments.length; segIdx++) {
    const { text, needsBoundarySpaceBefore } = segments[segIdx];
    if (!text) continue;

    if (
      needsBoundarySpaceBefore &&
      chars.length > 0 &&
      chars[chars.length - 1] !== " " &&
      !/^\s/.test(text)
    ) {
      chars.push(" ");
      const prev = positions[positions.length - 1];
      positions.push({
        ch: " ",
        segmentIndex: prev.segmentIndex,
        startOffset: prev.endOffset,
        endOffset: prev.endOffset,
      });
    }

    let i = 0;
    while (i < text.length) {
      if (/\s/.test(text[i])) {
        const wsStart = i;
        while (i < text.length && /\s/.test(text[i])) i++;
        if (chars.length > 0 && chars[chars.length - 1] !== " ") {
          chars.push(" ");
          positions.push({
            ch: " ",
            segmentIndex: segIdx,
            startOffset: wsStart,
            endOffset: i,
          });
        }
      } else {
        chars.push(text[i].toLowerCase());
        positions.push({
          ch: text[i].toLowerCase(),
          segmentIndex: segIdx,
          startOffset: i,
          endOffset: i + 1,
        });
        i++;
      }
    }
  }

  return { normalized: chars.join(""), positions };
}

const BLOCK_OR_BREAK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, div, li, blockquote, tr";

/**
 * Finds exact character-level DOM Ranges for `query` inside `root`
 * without mutating the DOM, normalizing whitespace across inline/block/PDF-line spans.
 */
export function collectMatchRanges(root: HTMLElement, query: string, maxMatches = 400): Range[] {
  const q = query.trim().replace(/\s+/g, " ").toLowerCase();
  if (!q) return [];

  const isPdfLayer = root.classList.contains("textLayer");
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  const segments: TextSegmentInput[] = [];
  let prevContainer: Element | null = null;

  let cur = walker.nextNode();
  while (cur) {
    const node = cur as Text;
    const text = node.nodeValue ?? "";
    if (text.length > 0) {
      const container = isPdfLayer
        ? node.parentElement
        : (node.parentElement?.closest(BLOCK_OR_BREAK_SELECTOR) ?? root);
      const needsBoundary = prevContainer !== null && container !== prevContainer;
      nodes.push(node);
      segments.push({ text, needsBoundarySpaceBefore: needsBoundary });
      prevContainer = container;
    }
    cur = walker.nextNode();
  }

  if (nodes.length === 0) return [];
  const { normalized, positions } = buildNormalizedCharMap(segments);
  const ranges: Range[] = [];
  let pos = 0;

  while (pos <= normalized.length - q.length && ranges.length < maxMatches) {
    const idx = normalized.indexOf(q, pos);
    if (idx === -1) break;
    const startPos = positions[idx];
    const endPos = positions[idx + q.length - 1];
    if (startPos && endPos) {
      const startNode = nodes[startPos.segmentIndex];
      const endNode = nodes[endPos.segmentIndex];
      if (startNode && endNode) {
        const range = document.createRange();
        range.setStart(startNode, startPos.startOffset);
        range.setEnd(endNode, endPos.endOffset);
        ranges.push(range);
      }
    }
    pos = idx + q.length;
  }

  return ranges;
}

export function supportsCssHighlights(): boolean {
  return (
    typeof CSS !== "undefined" &&
    "highlights" in CSS &&
    typeof (globalThis as { Highlight?: unknown }).Highlight === "function"
  );
}

export function applyCssHighlights(ranges: Range[], activeIndex: number): void {
  if (!supportsCssHighlights()) return;
  const HighlightCtor = (globalThis as unknown as { Highlight: new (...r: Range[]) => unknown })
    .Highlight;
  const map = (CSS as unknown as { highlights: Map<string, unknown> }).highlights;
  map.delete("reader-find");
  map.delete("reader-find-active");
  if (ranges.length === 0) return;

  map.set("reader-find", new HighlightCtor(...ranges));
  const active = ranges[activeIndex];
  if (active) {
    map.set("reader-find-active", new HighlightCtor(active));
  }
}

export function clearCssHighlights(): void {
  if (!supportsCssHighlights()) return;
  const map = (CSS as unknown as { highlights: Map<string, unknown> }).highlights;
  map.delete("reader-find");
  map.delete("reader-find-active");
}

export function scrollRangeIntoView(range: Range | undefined): void {
  if (!range) return;
  const el =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
}
