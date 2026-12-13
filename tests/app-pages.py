from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:8765/',wait_until='networkidle')
    page.locator('[data-page="settings"]').first.click()
    for name in ['blacklist','trash','log','data']:
        page.locator(f'#setList [data-go="{name}"]').click()
        assert page.locator('#'+name).evaluate('(x)=>x.classList.contains("on")'), name
        page.locator(f'#{name} [data-back]').first.click()
    page.locator('#settings [data-back]').click()
    page.locator('[data-expand-editor="pos"]').click()
    page.locator('#textEditorInput').fill('sunlight')
    page.wait_for_timeout(1100)
    assert page.locator('#pos').input_value() == 'sunlight'
    page.locator('#textUndo').click()
    assert page.locator('#textEditorInput').input_value() == ''
    page.locator('#textRedo').click()
    assert page.locator('#textEditorInput').input_value() == 'sunlight'
    page.locator('#textEditor [data-back]').click()
    page.locator('#tabs [data-tab="lib"]').click()
    page.locator('#libFind').click()
    assert page.locator('#findArt').evaluate('(x)=>x.classList.contains("on")')
    page.locator('#findArt [data-back]').click()
    assert not errors, errors
    print('app-pages ok')
    browser.close()
