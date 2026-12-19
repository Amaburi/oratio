"""Run with Vite preview on 4173 and a local H1-compatible backend allowing that origin.
Checks the audio transport and phase boundaries, never model quality.
"""
import os
import json
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"), args=["--no-sandbox"])
    page = browser.new_page()
    page.set_default_timeout(10000)
    page.add_init_script("""
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext(); await ctx.resume();
      const osc=ctx.createOscillator(), gain=ctx.createGain();
      const out=ctx.createMediaStreamDestination();
      gain.gain.value=.12;
      osc.connect(gain).connect(out);
      for(let i=0;i<600;i++) osc.frequency.setValueAtTime(180+((i*73)%280),ctx.currentTime+i*.12);
      osc.start(); return out.stream;
    }""")
    page.route("**/v1/transcribe",lambda r:r.fulfill(status=503,json={}))
    page.goto("http://localhost:4173")
    def click(*names):
        for name in names:
            page.get_by_text(name,exact=True).first.click()
    def prediction():
        page.get_by_text("HuBERT · prediksi",exact=False).first.wait_for()
    click("Coba sebagai tamu","Siapkan latihan","Periksa mikrofon","Aktifkan mikrofon")
    page.get_by_text("HuBERT siap",exact=False).wait_for()
    click("Mulai presentasi")
    prediction()
    page.wait_for_timeout(1400)
    click("Jeda","Kembali ke sesi")
    prediction()
    click("Tanya jawab","Mulai menjawab")
    prediction()
    click("Selesai menjawab","Lewati","Lewati","Lewati")
    click("Mulai menyimpulkan")
    prediction()
    click("Selesai menyimpulkan","Lewati audio","Lihat laporan")
    with page.expect_download() as download:
        click("Unduh log JSON tanpa audio")
    log=json.loads(download.value.path().read_text())
    assert log["model"]=="H1_42"
    rows=log["rows"]
    assert {r["phase"] for r in rows}=={"slide","jawab","simpulan"}
    assert len({r["turn_id"] for r in rows})>=4
    assert all(abs(sum(r["probabilities"].values())-1)<1e-5 for r in rows)
    assert all(r["applied"]-r["ready"]<1000 for r in rows)
    print("SER transport OK",len(rows),log["diagnostics"])
