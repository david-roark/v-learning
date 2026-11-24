import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const viSrc = fs.readFileSync(path.join(dir, "locales/vi.ts"), "utf8");
const enSrc = fs.readFileSync(path.join(dir, "locales/en.ts"), "utf8");

function extractKeys(src) {
  const matches = [...src.matchAll(/^\s*"([a-zA-Z0-9_.]+)"\s*:/gm)];
  return new Set(matches.map((m) => m[1]));
}

test("vi and en locales have identical translation keys", () => {
  const viKeys = extractKeys(viSrc);
  const enKeys = extractKeys(enSrc);

  const missingInEn = [...viKeys].filter((k) => !enKeys.has(k));
  const extraInEn = [...enKeys].filter((k) => !viKeys.has(k));

  assert.deepEqual(missingInEn, [], `Missing keys in en.ts: ${missingInEn.join(", ")}`);
  assert.deepEqual(extraInEn, [], `Extra keys in en.ts: ${extraInEn.join(", ")}`);
  assert.ok(viKeys.size > 50, "Expected substantial translation dictionary");
});
