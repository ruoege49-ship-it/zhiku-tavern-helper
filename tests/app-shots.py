from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True)
    page=b.new_page(viewport={'width':390,'height':844})
    page.goto('http://127.0.0.1:8765/',wait_until='networkidle')
    page.locator('[data-page="settings"]').first.click()
    page.wait_for_timeout(450)
    for mode in ('light','dark'):
        page.evaluate('''mode => {document.documentElement.dataset.theme=mode;}''',mode)
        page.wait_for_timeout(200)
        page.screenshot(path=f'../交付/patch11-settings-{mode}.png')
        page.locator('#setList [data-go="trash"]').click()
        page.wait_for_timeout(450)
        page.screenshot(path=f'../交付/patch11-trash-{mode}.png')
        page.locator('#trash [data-back]').click()
        page.wait_for_timeout(450)
    b.close()
