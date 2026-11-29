const ALLOWED_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "MARK",
  "SPAN",
  "BR",
  "P",
  "DIV",
]);
const SAFE_COLOR_RE =
  /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|var\(--[a-zA-Z0-9-]+\))$/;

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeStyleAttr(rawStyle: string): string {
  const kept: string[] = [];
  for (const part of rawStyle.split(";")) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if ((prop === "color" || prop === "background-color") && SAFE_COLOR_RE.test(val)) {
      kept.push(`${prop}: ${val}`);
    }
  }
  return kept.join("; ");
}

/**
 * Sanitizes rich-text HTML to only safe inline/paragraph formatting tags
 * (`b`, `strong`, `i`, `em`, `u`, `s`, `mark`, `span`, `br`, `p`, `div`)
 * and safe `color` / `background-color` styles.
 */
export function sanitizeRichHtml(input: string): string {
  if (!input) return "";
  const noDangerousBlocks = input
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed)\b[^>]*\/?>/gi, "");

  let out = "";
  let idx = 0;
  while (idx < noDangerousBlocks.length) {
    const lt = noDangerousBlocks.indexOf("<", idx);
    if (lt === -1) {
      out += noDangerousBlocks.slice(idx);
      break;
    }
    if (lt > idx) {
      out += noDangerousBlocks.slice(idx, lt);
    }
    const gt = noDangerousBlocks.indexOf(">", lt + 1);
    if (gt === -1) {
      out += escapeHtml(noDangerousBlocks.slice(lt));
      break;
    }
    const rawTag = noDangerousBlocks.slice(lt + 1, gt).trim();
    idx = gt + 1;

    if (!rawTag || rawTag.startsWith("!--")) continue;
    const isClosing = rawTag.startsWith("/");
    const tagBody = isClosing ? rawTag.slice(1).trim() : rawTag;
    const tagNameMatch = /^([a-zA-Z0-9]+)/.exec(tagBody);
    if (!tagNameMatch) continue;
    const tagName = tagNameMatch[1].toUpperCase();
    if (!ALLOWED_TAGS.has(tagName)) continue;

    const lower = tagName.toLowerCase();
    if (isClosing) {
      if (lower !== "br") out += `</${lower}>`;
      continue;
    }

    if (lower === "br") {
      out += "<br>";
      continue;
    }

    let styleAttr = "";
    if (lower === "span" || lower === "mark") {
      const styleMatch = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tagBody);
      const rawStyle = styleMatch?.[1] ?? styleMatch?.[2] ?? "";
      const cleanStyle = sanitizeStyleAttr(rawStyle);
      if (cleanStyle) {
        styleAttr = ` style="${cleanStyle}"`;
      }
    }
    out += `<${lower}${styleAttr}>`;
  }

  return out.trim();
}

/**
 * Strips safe HTML formatting to plain text (preserving line breaks for block/br tags).
 */
export function stripHtmlToText(input: string): string {
  if (!input) return "";
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Returns true if the string contains HTML formatting tags.
 */
export function hasRichFormatting(input: string): boolean {
  return /<(b|strong|i|em|u|s|mark|span|p|div|br)\b/i.test(input);
}

/**
 * Normalizes editor HTML for storage: returns plain text if no formatting tags remain,
 * or sanitized HTML otherwise.
 */
export function normalizeRichValue(html: string): string {
  const clean = sanitizeRichHtml(html);
  if (!clean) return "";
  if (!hasRichFormatting(clean)) {
    return stripHtmlToText(clean);
  }
  const plain = stripHtmlToText(clean);
  if (!plain) return "";
  return clean;
}
