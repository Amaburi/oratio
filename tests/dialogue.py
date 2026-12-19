"""Exercise microphone, corrections, follow-up and abort with local test responses."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"),args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"])
    t = b.new_page()
    t.set_default_timeout(5000)
    errors, calls = [], []
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.add_init_script("""
    navigator.mediaDevices.getUserMedia=async()=>{
        const ctx=new AudioContext(); await ctx.resume();
        const source=ctx.createOscillator(),out=ctx.createMediaStreamDestination();
        source.connect(out);source.start();window.track=out.stream.getAudioTracks()[0];return out.stream
    }""")
    def stub(r):
        req=r.request
        calls.append(req.url)
        if req.url.endswith("transcribe"):
            assert len(req.post_data_buffer)>16000
            r.fulfill(json={"text":"uji salah","stt_ms":95})
        elif len(calls)==2:
            assert req.post_data_json["answer"]=="Saya memilih data primer untuk evaluasi."
            r.fulfill(json={"anchor":"data primer","question":"Mengapa data primer lebih tepat?","llm_ms":321})
        else:
            r.fulfill(status=503,json={"detail":"ollama_unavailable"})
    t.route("http://127.0.0.1:8000/v1/**",stub)
    t.goto("http://localhost:4173")
    def click(*labels):
        for label in labels:t.get_by_text(label,exact=True).first.click()
    click("Coba sebagai tamu","Siapkan latihan","Tanya jawab dinamis · lokal","Periksa mikrofon","Aktifkan mikrofon")
    t.get_by_text("Sinyal terdeteksi").wait_for()
    click("Mulai presentasi","Tanya jawab","Mulai menjawab")
    t.wait_for_timeout(1400)
    click("Selesai menjawab")
    t.wait_for_function("!track.enabled")
    box=t.get_by_label("Transkrip jawaban")
    expect(box).to_have_value("uji salah")
    box.fill("Saya memilih data primer untuk evaluasi.")
    click("Ajukan pertanyaan lanjutan")
    expect(t.locator("h1")).to_have_text("Mengapa data primer lebih tepat?")
    click("Mulai menjawab","Selesai menjawab")
    assert len(calls)==2
    click("Mulai menjawab","Matikan mikrofon","Selesai menjawab")
    box.fill("Jawaban kedua secara manual.")
    click("Ajukan pertanyaan lanjutan")
    t.get_by_text("Cek Ollama",exact=False).wait_for()
    click("Lanjut tanpa pertanyaan lanjutan","Lewati")
    t.get_by_text("Laporan latihan").wait_for()
    assert "321 ms" in t.locator("main").text_content()
    assert "uji salah" not in t.locator("main").text_content()
    assert not errors,errors
    print("Dialogue OK")
