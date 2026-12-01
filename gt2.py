import asyncio,subprocess,time
from playwright.async_api import async_playwright
srv=subprocess.Popen(['python3','-m','http.server','8771'],cwd='/home/claude/gtest',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome');errs=[]
        for w,h,n in [(1100,900,'d'),(390,844,'m')]:
            pg=await b.new_page(viewport={'width':w,'height':h});pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.route('**/www.gstatic.com/**', lambda r: r.abort())
            await pg.goto('http://localhost:8771/index.html');await pg.wait_for_timeout(500)
            if n=='m': await pg.screenshot(path='/home/claude/build/m_title.png')
            await pg.fill('#nick','모바일');await pg.click('#soloBtn');await pg.wait_for_timeout(500)
            await pg.screenshot(path=f'/home/claude/build/{n}_map.png')
            await pg.click('.stage[data-t="1"][data-s="1"]');await pg.wait_for_timeout(500)
            cards=await pg.query_selector_all('.mcard')
            await cards[0].click();await pg.wait_for_timeout(100);await cards[1].click();await pg.wait_for_timeout(450)
            await pg.screenshot(path=f'/home/claude/build/{n}_s1.png')
        # teacher page
        t=await b.new_page(viewport={'width':1100,'height':800});t.on('pageerror',lambda e:errs.append('T '+str(e)))
        await t.goto('http://localhost:8771/teacher.html');await t.wait_for_timeout(1500)
        await t.screenshot(path='/home/claude/build/t.png')
        print(errs);await b.close()
asyncio.run(main());srv.terminate()
