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
    window.Audio=class extends Audio {constructor(){super();window.clip=this}};navigator.mediaDevices.getUserMedia=async()=>{
        const ctx=new AudioContext(); await ctx.resume();
        const source=ctx.createOscillator(),out=ctx.createMediaStreamDestination();
        window.source=source;source.type="sawtooth";source.frequency.value=170;source.connect(out);source.start();window.track=out.stream.getAudioTracks()[0];return out.stream
    }""")
    def stub(r):
        req=r.request
        calls.append(req.url)
        if req.url.endswith("transcribe"):
            assert len(req.post_data_buffer)>16000
            r.fulfill(json={"text":"Saya memilih data primer untuk evaluasi.","stt_ms":95})
        elif len(calls)==2:
            assert req.post_data_json["answer"]=="Saya memilih data primer untuk evaluasi."
            r.fulfill(json={"anchor":"data primer","question":"Mengapa data primer lebih tepat?","llm_ms":321})
        else:
            r.fulfill(status=503,json={"detail":"ollama_unavailable"})
    t.route("http://127.0.0.1:8000/v1/**",stub)
    t.route("**/v1/ollama",lambda r:r.fulfill(json={"available":True}))
    t.goto("http://localhost:4173")
    def click(*labels):
        for label in labels:t.get_by_text(label,exact=True).first.click()
    click("Coba sebagai tamu","Siapkan latihan","Periksa mikrofon","Aktifkan mikrofon")
    t.get_by_text("Sinyal terdeteksi").wait_for()
    click("Mulai presentasi","Tanya jawab")
    t.wait_for_function("clip.currentTime>0.1 && !track.enabled")
    t.wait_for_function("track.enabled && clip.ended")
    t.evaluate("source.frequency.linearRampToValueAtTime(385, source.context.currentTime+1.4)")
    t.wait_for_timeout(1500)
    t.evaluate("source.stop()")
    expect(t.locator("h1")).to_have_text("Mengapa data primer lebih tepat?",timeout=8000)
    t.wait_for_function("clip.src.endsWith('/budi/10.mp3') && !clip.paused && !track.enabled")
    assert t.get_by_text("Periksa jawaban").count()==0
    click("Mulai menjawab","Selesai menjawab")
    assert len(calls)==2
    click("Mulai menjawab")
    t.wait_for_timeout(900)
    click("Selesai menjawab")
    expect(t.locator("h1")).to_contain_text("Kalau batasan itu berubah")
    click("Lewati","Lewati")
    t.wait_for_function("clip.src.endsWith('/budi/17.mp3') && !track.enabled && clip.currentTime>0")
    assert not t.get_by_text("Laporan latihan").count()
    t.wait_for_function("track.enabled && clip.ended",timeout=14000)
    click("Selesai menyimpulkan")
    t.wait_for_function("clip.src.endsWith('/budi/14.mp3') && track.readyState==='ended' && clip.currentTime>0")
    t.get_by_text("Sidang telah berakhir").wait_for(timeout=8000)
    assert t.evaluate("clip.ended")
    assert not t.get_by_text("Laporan latihan").count()
    click("Lihat laporan")
    t.get_by_text("Laporan latihan").wait_for()
    assert "321 ms" in t.locator("main").text_content()
    assert not errors,errors
    print("Automatic handoff, silence detection, Budi and fallback OK")
