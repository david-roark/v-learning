import assert from "node:assert/strict";
import test from "node:test";
import {
  extractSentenceAtOffset,
  joinPdfLines,
  stripSubtitleMetadata,
  tokenizeWithSentences,
} from "./textParser.ts";

test("tokenizeWithSentences extracts words and maps each word to its sentence", () => {
  const sample = "Learning English is pragmatic. Consistency makes you resilient!";
  const tokens = tokenizeWithSentences(sample);

  const pragmatic = tokens.find((t) => t.text === "pragmatic");
  assert.ok(pragmatic);
  assert.equal(pragmatic.isWord, true);
  assert.equal(pragmatic.sentence, "Learning English is pragmatic.");

  const resilient = tokens.find((t) => t.text === "resilient");
  assert.ok(resilient);
  assert.equal(resilient.sentence, "Consistency makes you resilient!");
});

test("stripSubtitleMetadata cleans srt and vtt timestamps and tags", () => {
  const srt = `1
00:00:01,000 --> 00:00:03,500
<i>Hello world.</i>

2
00:00:04,000 --> 00:00:06,000
This is pragmatic.`;
  assert.equal(stripSubtitleMetadata(srt), "Hello world. This is pragmatic.");
});

test("joinPdfLines merges hyphenated words across line breaks", () => {
  const lines = ["Smartphones have become ubiqui-", "tous in modern life."];
  assert.equal(joinPdfLines(lines), "Smartphones have become ubiquitous in modern life.");

  const uppercaseAfterHyphen = ["State-of-the-", "Art technology", "", "works well."];
  assert.equal(joinPdfLines(uppercaseAfterHyphen), "State-of-the- Art technology works well.");
});

test("tokenizeWithSentences preserves apostrophes and hyphenated words", () => {
  const tokens = tokenizeWithSentences("Well-known leaders don't quit.");
  const words = tokens.filter((t) => t.isWord).map((t) => t.text);
  assert.deepEqual(words, ["Well-known", "leaders", "don't", "quit"]);
});

test("stripSubtitleMetadata handles WEBVTT headers and nested tags", () => {
  const vtt = `WEBVTT

00:00:01.000 --> 00:00:02.500
<c>First line</c>

00:00:03.000 --> 00:00:04.500
Second line`;
  assert.equal(stripSubtitleMetadata(vtt), "First line Second line");
});

test("extractSentenceAtOffset returns the full sentence containing a selected word or phrase", () => {
  const text =
    "First sentence here. Please look up this\nword in the 3.5 dictionary! Next sentence follows.";
  const phraseIdx = text.indexOf("look up");
  assert.equal(
    extractSentenceAtOffset(text, phraseIdx),
    "Please look up this word in the 3.5 dictionary!",
  );

  const firstIdx = text.indexOf("sentence");
  assert.equal(extractSentenceAtOffset(text, firstIdx), "First sentence here.");
});
