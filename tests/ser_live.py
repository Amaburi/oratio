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
    drop = os.getenv("SER_DROP")=="1"
    if drop:
        page.route_web_socket("**/v1/ser", lambda ws: ws.on_message(lambda msg: None))
    page.goto("http://localhost:4173")
    def click(*names):
        for name in names:
            page.get_by_text(name,exact=True).first.click()
    def prediction():
        page.get_by_text("HuBERT · prediksi",exact=False).first.wait_for()
    click("Coba sebagai tamu","Siapkan latihan","Periksa mikrofon","Aktifkan mikrofon")
    page.get_by_text("HuBERT siap",exact=False).wait_for()
    click("Mulai presentasi")
    if drop:
        page.get_by_text("Analisis terputus",exact=False).first.wait_for(timeout=15000)
        click("Sambungkan lagi")
        page.wait_for_timeout(3600)
        click("Tanya jawab","Lewati","Lewati","Lewati","Mulai menyimpulkan","Selesai menyimpulkan","Lewati audio","Lihat laporan")
        with page.expect_download() as download:
            click("Unduh log JSON tanpa audio")
        log=json.loads(download.value.path().read_text())
        assert [r["status"] for r in log["requests"]]==["timeout","turn_ended"],log
        assert log["diagnostics"]["replies"]==0
        print("Timeout and turn cancellation OK")
        browser.close()
        raise SystemExit(0)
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
    assert len(log["requests"]) == log["diagnostics"]["sent"]
    assert sum("received" in r for r in log["requests"]) == log["diagnostics"]["replies"]
    assert all(r["status"] != "pending" for r in log["requests"])
    assert rows[0]["stable"] == (rows[0]["label"] if max(rows[0]["probabilities"].values()) >= .9 else "uncertain")
    assert all("ema" in r and "probabilities" in r for r in rows)
