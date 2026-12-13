import { test } from "node:test";
import assert from "node:assert/strict";
import { statusOf } from "../src/session/report.ts";
const data = { a: [61, -1, 0], begun: [0, 2, 3], seen: [0, 1, 2, 3, 4] };
for (const [i, expected] of [
  "01:01",
  "Dilewati",
  "00:00",
  "Belum tuntas",
  "Belum dijawab",
  "Belum ditanyakan",
].entries())
  test(expected, () => assert.equal(statusOf(data, i), expected));
