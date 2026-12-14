"""Run with: python tests/app-merged.py (requires Playwright and Chrome)."""
import base64
import functools
import http.server
import io
import json
import pathlib
import threading
import zipfile

from playwright.sync_api import sync_playwright


ROOT = pathlib.Path(__file__).resolve().parents[1]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==')
class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


handler = functools.partial(QuietHandler, directory=str(ROOT / 'www'))
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        page = browser.new_page(viewport={'width': 390, 'height': 844}, accept_downloads=True)
        page.add_init_script('window.ZK_DEMO=true')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url, wait_until='networkidle')

        page.locator('#tabs [data-tab=char]').click()
        page.locator('#charNew').click()
        page.locator('#pickList [data-i="0"]').click()
        page.locator('#askField').fill('合并测试角色')
        page.locator('#askYes').click()
        page.wait_for_timeout(500)
        assert page.locator('#charTitle').inner_text() == '合并测试角色'
        page.locator('#charMore [data-more=share]').click()
        page.locator('#scTabs [data-v=qr]').click()
        page.wait_for_timeout(300)
        qr = page.locator('#scQr img').get_attribute('src')
        assert qr.startswith('data:image/')
        page.evaluate("async()=>{(await import('/js/ui.js')).closeSheet()}")
        page.locator('#ciFile').set_input_files({'name': 'code.gif', 'mimeType': qr.split(';')[0].split(':')[1], 'buffer': base64.b64decode(qr.split(',')[1])})
        page.wait_for_timeout(300)
        assert page.locator('#ciName').inner_text() == '合并测试角色'
        page.evaluate("async()=>{(await import('/js/ui.js')).closeSheet()}")
        page.locator('#charDetail [data-back]').click()
        page.wait_for_timeout(500)
        page.locator('#charTabs [data-t=outfits]').click()
        page.locator('#wardrobeFiles').set_input_files({'name': 'coat.png', 'mimeType': 'image/png', 'buffer': PNG})
        page.wait_for_timeout(500)
        assert len(page.evaluate('Object.keys(window.__zk.D().outfits)')) == 1

        page.locator('#tabs [data-tab=comic]').click()
        page.locator('#comicNew').click()
        page.locator('#askField').fill('合并测试漫画')
        page.locator('#askYes').click()
        page.wait_for_timeout(500)
        page.locator('#comicMode [data-mode=own]').click()
        with page.expect_file_chooser() as chooser:
            page.locator('#comicDraw').click()
        chooser.value.set_files({'name': 'page.png', 'mimeType': 'image/png', 'buffer': PNG})
        page.wait_for_timeout(500)
        assert page.locator('#comicPages .comic-page').count() == 1
        page.locator('#comicEdit [data-back]').click()
        page.wait_for_timeout(500)

        page.locator('#tabs [data-tab=gen]').click()
        page.locator('[data-sheet=params]').first.click()
        assert page.locator('#sizeGrid [data-sz]').count() == 17
        page.locator('#sizeGrid [data-sz="896x1152"]').click()
        assert 'on' in page.locator('#sizeGrid [data-sz="896x1152"]').get_attribute('class')
        page.locator('#paramSave').click()
        page.locator('#askField').fill('人像方案')
        page.locator('#askYes').click()
        assert page.locator('#paramCards .param-card').count() == 2
        assert page.evaluate("window.__zk.A().paramSets.at(-1).gen.size") == '896x1152'
        page.locator('[data-sheet=params]').first.click()
        page.locator('#sizeGrid [data-sz="1024x1024"]').click()
        assert '改过' in page.locator('#paramCards .param-card.on').inner_text()
        page.locator('#paramCards .param-card[data-id=daily]').click()
        assert page.evaluate("window.__zk.A().gen.size") == '竖'
        page.locator('#paramCards .param-card').last.click()
        assert page.evaluate("window.__zk.A().gen.size") == '896x1152'
        page.evaluate("async()=>{(await import('/js/ui.js')).closeSheet()}")
        page.locator('[data-page=settings]').first.click()
        page.wait_for_timeout(500)
        page.locator('#setList [data-go=data]').click()
        page.wait_for_timeout(500)
        with page.expect_download() as dl:
            page.locator('#dExp').click()
        packed = pathlib.Path(dl.value.path()).read_bytes()
        with zipfile.ZipFile(io.BytesIO(packed)) as z:
            data = json.loads(z.read('data.json'))['data']
            assert len(data['characters']) == 1
            assert len(data['outfits']) == 1
            assert len(data['comicStudio']['books']) == 1
            assert any(n.startswith('images/') for n in z.namelist())

        restored = browser.new_page(viewport={'width': 390, 'height': 844})
        restored.add_init_script('window.ZK_DEMO=true')
        restored.goto(url, wait_until='networkidle')
        restored.locator('[data-page=settings]').first.click()
        restored.wait_for_timeout(500)
        restored.locator('#setList [data-go=data]').click()
        restored.wait_for_timeout(500)
        restored.locator('#dImp').set_input_files({'name': 'backup.zip', 'mimeType': 'application/zip', 'buffer': packed})
        restored.wait_for_timeout(500)
        assert restored.locator('#diList [data-c=comics]').count() == 1
        restored.locator('#diGo').click()
        restored.wait_for_timeout(500)
        counts = restored.evaluate('''()=>{const d=window.__zk.D();return [Object.keys(d.characters).length,Object.keys(d.outfits).length,d.comicStudio.books.length,d.comicStudio.books[0].pages[0].image]}''')
        assert counts[:3] == [1, 1, 1] and counts[3].startswith('app:')
        assert not errors, errors
        browser.close()
    print('app-merged ok')
finally:
    server.shutdown()
