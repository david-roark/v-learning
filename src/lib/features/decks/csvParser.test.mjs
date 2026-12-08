import assert from "node:assert/strict";
import test from "node:test";
import { parseDelimitedText, suggestColumnMapping } from "./csvParser.ts";

test("parseDelimitedText handles BOM, quoted commas, and escaped quotes", () => {
  const input =
    '\uFEFFword,meaning,ipa,example\n"ubiquitous","có mặt ở khắp nơi, phổ biến","/juːˈbɪk.wɪ.təs/","""Smartphones"" are ubiquitous."\npragmatic,thực tế,,He is pragmatic.';
  const res = parseDelimitedText(input);
  assert.equal(res.delimiter, ",");
  assert.equal(res.rows.length, 3);
  assert.deepEqual(res.rows[1], [
    "ubiquitous",
    "có mặt ở khắp nơi, phổ biến",
    "/juːˈbɪk.wɪ.təs/",
    '"Smartphones" are ubiquitous.',
  ]);
});

test("parseDelimitedText auto-detects TSV", () => {
  const input = "Word\tMeaning\tIPA\nresilient\tkiên cường\t/rɪˈzɪl.jənt/";
  const res = parseDelimitedText(input);
  assert.equal(res.delimiter, "\t");
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[1][0], "resilient");
});

test("suggestColumnMapping maps common header names", () => {
  const mapping = suggestColumnMapping(["English Word", "IPA", "Vietnamese Meaning", "Example"]);
  assert.equal(mapping.word, 0);
  assert.equal(mapping.ipa, 1);
  assert.equal(mapping.meaning, 2);
  assert.equal(mapping.example, 3);
  assert.equal(mapping.collocations, -1);
});

test("parseDelimitedText handles Anki plain-text export #separator directives", () => {
  const raw = [
    "#separator:tab",
    "#html:true",
    "#tags column:3",
    "ephemeral\tngắn ngủi\tielts",
    "resilient\tkiên cường\tc1",
  ].join("\n");
  const parsed = parseDelimitedText(raw);
  assert.equal(parsed.delimiter, "\t");
  assert.equal(parsed.rows.length, 2);
  assert.deepEqual(parsed.rows[0], ["ephemeral", "ngắn ngủi", "ielts"]);
  assert.deepEqual(parsed.rows[1], ["resilient", "kiên cường", "c1"]);
});
