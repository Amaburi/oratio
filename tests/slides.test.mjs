import { test } from "node:test";
import assert from "node:assert/strict";
import { extractSlides, retrieve, backup } from "../src/session/slides.ts";
test("preserve original pages and ignore non-content and duplicates", () => {
  const claim = "Kinerja model mencapai akurasi 82% pada data uji";
  const bank = extractSlides([
    "Agenda\nRangkuman",
    "Daftar isi",
    claim,
    claim,
    "Terima kasih",
    "Referensi\nHal penting",
  ]);
  assert.equal(bank.length, 1);
  assert.equal(bank[0].slide, 3);
  assert.match(backup(bank[0]), /82%/);
});
test("retrieve relevant evidence beyond the first pages", () => {
  const items = ["Teknik sampling mahasiswa", "Pengukuran latensi inferensi"];
  assert.equal(retrieve(items, "latensi inferensi", (s) => s, 1)[0], items[1]);
});
