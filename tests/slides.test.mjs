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
test("ERP goals produce distinct failure cases without reading the heading", () => {
  const slide = {
    id: 1,
    slide: 5,
    text: "04 / TUJUAN Tujuan pengembangan aplikasi Memindahkan proses pengelolaan dokumen ke sistem web. Nomor unik, approval bertahap, kontrol akses.",
  };
  const first = backup(slide);
  assert.match(first, /bersamaan/);
  assert.doesNotMatch(first, /TUJUAN|04|bukti utama/);
  assert.match(backup(slide, [first]), /versi/);
});
