"""Run with Vite preview on localhost port 4173."""
from io import BytesIO
import os
from playwright.sync_api import sync_playwright
from reportlab.pdfgen.canvas import Canvas


def pdf(*lines):
    buf = BytesIO()
    doc = Canvas(buf)
    for line in lines:
        doc.drawString(40, 500, line)
        doc.showPage()
    doc.save()
    return dict(name="contoh.pdf",mimeType="application/pdf",buffer=buf.getvalue())


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("CHROME_PATH"),args=["--no-sandbox"])
    t = b.new_page()
    t.set_default_timeout(6000)
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.goto("http://localhost:4173")

    def click(*names):
        for name in names:
            t.get_by_text(name, exact=True).first.click()

    click("Coba sebagai tamu","Siapkan latihan")
    manuscript = t.get_by_label("Naskah skripsi",exact=False)
    manuscript.set_input_files(pdf("1"))
    t.get_by_text("Teks tidak cukup",exact=False).wait_for()
    assert not t.get_by_text("Periksa mikrofon").count()
    t.get_by_label("PDF presentasi",exact=False).set_input_files(pdf("Satu","Dua"))
    manuscript.set_input_files(pdf(
        "Penelitian ini bertujuan untuk memahami kecemasan saat presentasi.",
        "Penelitian ini menggunakan model HuBERT untuk menganalisis suara.",
        "Evaluasi dilakukan dengan menghitung latensi sistem secara langsung."
    ))
    t.get_by_text("3 dari 3 pertanyaan",exact=False).wait_for()
    click("Periksa mikrofon","Lanjut tanpa mikrofon")
    t.get_by_text("Halaman 1 / 2").wait_for()
    click("Tanya jawab")
    for i,word in enumerate(["kecemasan","HuBERT","latensi"],1):
        assert word in t.locator("h1").inner_text()
        assert f"hlm. {i}" in t.locator(".evidence").inner_text()
        click("Lewati")
    click("Mulai menyimpulkan","Jeda","Kembali ke sesi","Selesai menyimpulkan","Lewati audio","Lihat laporan")
    t.get_by_text("Laporan latihan").wait_for()
    assert t.locator(".evidence").count()==3
    click("Latihan lagi","Periksa mikrofon","Lanjut tanpa mikrofon","Tanya jawab")
    assert "Mengapa Anda memilih metode ini?" in t.locator("h1").inner_text()
    assert not errors,errors
    print("Manuscript, slide deck, citations, report and reset OK")
