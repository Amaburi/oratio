from playwright.sync_api import sync_playwright, expect
from io import BytesIO
from zipfile import ZipFile
import os
from reportlab.pdfgen.canvas import Canvas

def pptx():
    buf=BytesIO()
    with ZipFile(buf,'w') as z:
        z.writestr("ppt/presentation.xml",'<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId r:id="r2"/><p:sldId r:id="r1"/></p:sldIdLst></p:presentation>')
        z.writestr("ppt/_rels/presentation.xml.rels",'<Relationships><Relationship Id="r1" Target="slides/slide1.xml"/><Relationship Id="r2" Target="slides/slide2.xml"/></Relationships>')
        for i,s in enumerate(["Hasil evaluasi pada lingkungan dengan derau","Metode pemilihan model HuBERT untuk klasifikasi suara"],1):
            z.writestr(f'ppt/slides/slide{i}.xml',f'<a:sld xmlns:a="a"><a:p><a:r><a:t>{s}</a:t></a:r></a:p></a:sld>')
    return buf.getvalue()

def pdf():
    buf=BytesIO()
    c=Canvas(buf)
    for s in ["Agenda","Tujuan identifikasi hambatan komunikasi mahasiswa","Metode pengambilan sampel secara acak","Model HuBERT untuk klasifikasi ekspresi","Akurasi sistem sebesar 87% pada data uji","Terima kasih"]:
        c.drawString(20,500,s)
        c.showPage()
    c.save()
    return buf.getvalue()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"),args=["--no-sandbox"])
    for mode in ['pptx','pdf','speech','cloud']:
        t=b.new_page()
        errors=[]
        t.on("pageerror",lambda e:errors.append(str(e)))
        t.set_default_timeout(6000)
        calls=[]
        if mode=="speech":
            t.add_init_script("""navigator.mediaDevices.getUserMedia=async()=>{
            const ctx=new AudioContext(); await ctx.resume(); const src=ctx.createOscillator();
            const dst=ctx.createMediaStreamDestination();src.connect(dst);src.start();return dst.stream}""")
            t.route("**/v1/transcribe",lambda r:r.fulfill(json={"text":"Saya memilih HuBERT karena data terbatas.","stt_ms":60}))
        def respond(r):
            data=r.request.post_data_json
            calls.append(data)
            assert data["adaptive"] and data["cloud"]==(mode=="cloud")
            if len(calls)>1:
                assert t.locator(".pilih .examiner-room").count()==1
                assert t.locator(".pilih main.short").count()==0
            if mode=='cloud':
                if len(calls)==1:
                    r.fulfill(json=dict(action="ask",source=1,question="Jika data terbatas, apa risiko HuBERT?",bank=[dict(source=2,question="Jika derau meningkat, bagaimana Anda mengukur dampaknya?")],stage="plan",bank_size=2))
                else:
                    assert data["prepared"][0]["source"]==2
                    r.fulfill(status=504,json=dict(detail="ollama_timeout",stage="route"))
            elif mode=='pdf':
                r.fulfill(status=503,json={})
            elif mode=="speech" and len(calls)==2:
                assert data["history"][0]["answer"].startswith("Saya memilih HuBERT")
                assert data["probe_allowed"]
                r.fulfill(json=dict(action="probe",source=1,question="Apa kelemahan HuBERT untuk data terbatas?",evidence="HuBERT",llm_ms=68))
            elif len(calls)==1:
                r.fulfill(json=dict(action="ask",source=1,question="Mengapa Saudara memilih HuBERT?",evidence="HuBERT",llm_ms=111))
            else:
                r.fulfill(json=dict(action="finish",source=0,question="",evidence="",llm_ms=111))
        t.route("**/v1/examine",respond)
        t.route("**/v1/ollama*",lambda r:r.fulfill(json={"available":True}))
        t.goto("http://localhost:4173")
        def click(*names):
            for name in names: t.get_by_text(name,exact=True).first.click()
        click("Coba sebagai tamu","Siapkan latihan")
        t.get_by_label("PDF presentasi",exact=False).set_input_files(dict(name='slides.'+('pdf' if mode=='pdf' else 'pptx'),mimeType='application/octet-stream',buffer=pdf() if mode=='pdf' else pptx()))
        t.get_by_text("Materi terbaca",exact=False).wait_for()
        click("Periksa mikrofon")
        t.get_by_text("Ollama terhubung",exact=False).wait_for()
        assert not t.get_by_label("Gunakan Kimi Cloud untuk sesi ini").is_checked()
        if mode=="cloud":
            t.get_by_label("Gunakan Kimi Cloud untuk sesi ini").check()
            t.get_by_text("Kimi Cloud terdaftar",exact=False).wait_for()
        if mode=="speech":
            click("Aktifkan mikrofon")
            t.get_by_text("Sinyal terdeteksi").wait_for()
            click("Mulai presentasi")
        else:click("Lanjut tanpa mikrofon")
        click("Tanya jawab")
        expected={"cloud":2,"speech":2,"pptx":1,"pdf":4}[mode]
        for i in range(expected):
            t.get_by_text("Lewati",exact=True).first.wait_for()
            assert not t.locator(".evidence").evaluate("e=>e.open")
            assert t.evaluate("()=>{const face=document.querySelector('.examiner-room'); window.firstFace ??= face; return face !== null && face===window.firstFace}")
            t.locator(".evidence").wait_for()
            if mode=="cloud" and i==1:
                assert "derau meningkat" in t.locator("h1").inner_text()
            if mode=="pptx":
                assert "HuBERT" in t.locator("h1").inner_text()
                assert "HuBERT" in calls[0]["candidates"][0]["text"]
            if mode=="speech" and i==0:
                click("Mulai menjawab")
                t.wait_for_timeout(1100)
                click("Selesai menjawab")
                expect(t.locator("h1")).to_contain_text("kelemahan HuBERT")
            else:click("Lewati")
        click("Mulai menyimpulkan","Selesai menyimpulkan","Lewati audio","Lihat laporan")
        assert t.locator(".evidence").count()==expected
        assert len(calls)=={"cloud":2,"speech":3,"pptx":2,"pdf":4}[mode]
        with t.expect_download() as export:
            click("Unduh log JSON tanpa audio")
        import json
        events=json.loads(export.value.path().read_text())["ollama"]
        assert events[0]["result"]=="ready"
        assert len(events)==len(calls)+1
        if mode=="cloud":
            assert events[-1]["used"]=="bank_fallback"
            assert events[-1]["result"]=="ollama_timeout"
            click("Latihan lagi")
            t.get_by_label("PDF presentasi",exact=False).set_input_files(dict(name='second.pptx',mimeType='application/octet-stream',buffer=pptx()))
            t.get_by_text("Materi terbaca",exact=False).wait_for()
            click("Periksa mikrofon")
            assert not t.get_by_label("Gunakan Kimi Cloud untuk sesi ini").is_checked()
        else: assert events[-1]["result"]==("ollama_unavailable" if mode=="pdf" else "ok")
        assert "Saya memilih" not in json.dumps(events)
        assert not errors,errors
        print(mode,expected,"questions OK")
        t.close()
