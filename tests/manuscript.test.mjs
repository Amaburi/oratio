import { test } from "node:test";
import assert from "node:assert/strict";
import { candidates, passages } from "../src/session/manuscript.ts";

test("Preserves PDF page and uses a method actually mentioned", () => {
  const text = "Penelitian ini menggunakan HuBERT untuk analisis sinyal suara.";
  const g = candidates(passages(text, 12));
  assert.equal(g[1][0].page, 12);
  assert.equal(g[1][0].quote, text);
  assert.match(g[1][0].question, /HuBERT/);
  assert.equal(g[2].length, 0);
});
test("Rejects contact lines, empty scans and contents", () => {
  for (const input of [
    "",
    "2",
    "Metode .................. 9",
    "Alamat email peserta penelitian ini adalah a@example.org.",
  ])
    assert.deepEqual(passages(input, 1), []);
});
test("Changing a passage cannot duplicate another topic's citation", () => {
  const all = passages(
    "Tujuan penelitian ini adalah mengevaluasi akurasi model pembanding. Metode penelitian ini menggunakan model HuBERT pada INESCO. Evaluasi model menggunakan latensi pada tiga perangkat berbeda.",
    7,
  );
  const groups = candidates([...all, ...all]);
  const used = groups.flat().map((x) => x.quote);
  assert.equal(used.length, 3);
  assert.equal(new Set(used).size, used.length);
});
