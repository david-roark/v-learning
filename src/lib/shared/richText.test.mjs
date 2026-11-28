import assert from "node:assert/strict";
import test from "node:test";
import { normalizeRichValue, sanitizeRichHtml, stripHtmlToText } from "./richText.ts";

test("sanitizeRichHtml strips dangerous tags/events and preserves safe formatting", () => {
  const dirty =
    '<p onclick="alert(1)"><b>Hello</b> <mark style="background-color: rgba(250, 204, 21, 0.35); width: 999px">world</mark><script>evil()</script></p>';
  const clean = sanitizeRichHtml(dirty);
  assert.equal(
    clean,
    '<p><b>Hello</b> <mark style="background-color: rgba(250, 204, 21, 0.35)">world</mark></p>',
  );
});

test("stripHtmlToText converts breaks and entities to plain text", () => {
  const html = "<p>First&nbsp;line</p><p>Second &amp; <b>bold</b></p>";
  assert.equal(stripHtmlToText(html), "First line\nSecond & bold");
});

test("normalizeRichValue returns empty for blank html and plain text when unformatted", () => {
  assert.equal(normalizeRichValue("<p><br></p>"), "");
  assert.equal(normalizeRichValue("plain meaning"), "plain meaning");
  assert.equal(normalizeRichValue("<b>bold</b> meaning"), "<b>bold</b> meaning");
});
