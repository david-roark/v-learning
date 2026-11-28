import assert from "node:assert/strict";
import test from "node:test";
import { buildNormalizedCharMap } from "./findInDoc.ts";

test("buildNormalizedCharMap collapses whitespace and inserts boundary spaces for phrase search", () => {
  const { normalized, positions } = buildNormalizedCharMap([
    { text: "Please   ", needsBoundarySpaceBefore: false },
    { text: "look", needsBoundarySpaceBefore: false },
    { text: "\n  up", needsBoundarySpaceBefore: false },
    { text: "next line", needsBoundarySpaceBefore: true },
  ]);

  assert.equal(normalized, "please look up next line");
  const idx = normalized.indexOf("look up next");
  assert.ok(idx >= 0);
  assert.equal(positions[idx].segmentIndex, 1);
  assert.equal(positions[idx].startOffset, 0);
  const end = positions[idx + "look up next".length - 1];
  assert.equal(end.segmentIndex, 3);
  assert.equal(end.endOffset, 4);
});
