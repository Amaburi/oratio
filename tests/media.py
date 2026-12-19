"""Run against Vite preview on port 4173 with playwright and reportlab."""
from playwright.sync_api import sync_playwright
from reportlab.pdfgen.canvas import Canvas
from io import BytesIO
import os, json

def pdf():
    data = BytesIO()
    c = Canvas(data, pagesize=(800,450))
    for i in range(5):
        c.drawString(100,200,str(i+1))
        c.showPage()
    c.save()
    return data.getvalue()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"),args=["--autoplay-policy=no-user-gesture-required","--no-sandbox"])
    for w in [390,1024,1440]:
        t=browser.new_page(viewport=dict(width=w,height=900),permissions=["microphone"])
        t.set_default_timeout(5000)
        t.on("pageerror",lambda e: print("Page error",e))
        t.add_init_script("""
        window.spoken=[];
        const mock=new EventTarget();
        mock.getVoices=()=>[{name:"Ardi",lang:"id-ID",voiceURI:"mock",localService:true}];
        mock.speak=line=>{window.spoken.push([line.lang,line.rate,window.track?.enabled]);line.onstart()};
        mock.cancel=()=>{window.cancelled=window.track?.enabled};
        Object.defineProperty(window,"speechSynthesis",{value:mock});
        window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}};
        navigator.mediaDevices.getUserMedia=async options=>{
        const ctx=new AudioContext();await ctx.resume();const source=ctx.createOscillator();const out=ctx.createMediaStreamDestination();source.connect(out);source.start();window.ctx=ctx;const stream=out.stream;window.track=stream.getAudioTracks()[0];return stream}""")
        t.goto("http://localhost:4173")
        def click(*labels):
            for label in labels:t.get_by_text(label,exact=True).first.click()
        click("Coba sebagai tamu","Siapkan latihan")
        def choose(data):
            t.get_by_label('PDF presentasi',exact=False).set_input_files(dict(name='s.pdf',mimeType='application/pdf',buffer=data))
        choose(b'invalid')
        t.get_by_text("PDF tidak bisa",exact=False).wait_for()
        choose(pdf())
        t.get_by_text("Halaman 1 / 5").wait_for()
        click("Bacakan pertanyaan Pak Arif","Dengarkan contoh","Hentikan contoh")
        click("Periksa mikrofon","Aktifkan mikrofon")
        t.get_by_text("Sinyal terdeteksi").wait_for()
        click("Mulai presentasi")
        for i in range(4):t.get_by_label("Berikutnya").click()
        t.get_by_text("Halaman 5 / 5").wait_for()
        assert t.get_by_label("Berikutnya").is_disabled()
        t.get_by_label("Fokus").click()
        assert t.evaluate("document.body.scrollWidth")<=w
        click("Jeda")
        t.wait_for_function("!window.track.enabled")
        click("Kembali ke sesi")
        t.get_by_text("Halaman 5 / 5").wait_for()
        t.wait_for_function("window.track.enabled")
        click("Tanya jawab")
        t.wait_for_function("!window.track.enabled")
        t.get_by_text("Hentikan suara",exact=True).wait_for()
        assert t.evaluate("window.spoken.at(-1)")==["id-ID",0.9,False]
        click("Mulai menjawab")
        assert t.evaluate("window.cancelled") is False
        t.wait_for_function("window.track.enabled")
        click("Selesai menjawab","Lewati","Lewati")
        t.wait_for_function("window.track.readyState==='ended'")
        with t.expect_download() as download:
            click("Unduh log JSON tanpa audio")
        log=json.loads(download.value.path().read_text())
        assert log["rows"]==[] and log["diagnostics"]["attempts"]==0
        assert log["diagnostics"]["mic"]
        print(w,"OK")
        t.close()
    t=browser.new_page()
    t.add_init_script("navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}")
    t.goto("http://localhost:4173")
    click("Coba sebagai tamu","Siapkan latihan","Periksa mikrofon","Aktifkan mikrofon")
    t.get_by_text("Izin ditolak",exact=False).wait_for(timeout=5000)
    click("Lanjut tanpa mikrofon","Tanya jawab")
    print("denial OK")
    t=browser.new_page()
    t.set_default_timeout(5000)
    t.add_init_script("""
    Object.defineProperty(window,"speechSynthesis",{value:undefined});
    window.Audio=class extends Audio {constructor(url){super(url);window.clip=this}};
    """)
    t.goto("http://localhost:4173")
    click("Coba sebagai tamu","Siapkan latihan","Bacakan pertanyaan Pak Arif","Putar audio lokal")
    t.wait_for_function("clip.currentTime>0.1 && !clip.paused")
    click("Periksa mikrofon","Lanjut tanpa mikrofon","Tanya jawab")
    t.wait_for_function("clip.src.endsWith('/1.mp3') && clip.currentTime>0.1")
    click("Mulai menjawab")
    t.wait_for_function("clip.paused")
    print("Local MP3 fallback OK")
