import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 t=b.new_page(viewport={'width':1440,'height':900})
 t.on("pageerror",lambda e:print(e))
 t.goto('http://localhost:4173')
 for l in ['Coba sebagai tamu','Siapkan latihan','Periksa mikrofon','Lanjut tanpa mikrofon','Tanya jawab']:t.get_by_text(l,exact=True).first.click()
 t.locator('.examiner-room canvas').wait_for(timeout=7000)
 assert t.locator('.examiner-room canvas').evaluate('c => c.width > 0 && c.height > 0')
 t.get_by_text('Gambar statis').click()
 assert t.locator('.examiner-room canvas').count()==0
