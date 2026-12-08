import asyncio, json, os, sys, urllib.parse
from playwright.async_api import async_playwright

PAGE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "index.html")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shots")
ARGS = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]


async def main():
    os.makedirs(OUT, exist_ok=True)
    url = "file://" + urllib.parse.quote(PAGE)
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, args=ARGS)
        pg = await b.new_page(viewport={"width": 1440, "height": 810})
        errs = []
        pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
        pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
        await pg.goto(url)
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f"{OUT}/a-start.png")
        st = await pg.evaluate("()=>({x:+player.x.toFixed(3),y:+player.y.toFixed(3),onGround:player.onGround,coins:coinCount})")
        print("开局   ", json.dumps(st))

        await pg.keyboard.down("KeyD")
        for _ in range(8):
            await pg.keyboard.press("Space")
            await pg.wait_for_timeout(300)
        await pg.keyboard.up("KeyD")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{OUT}/b-run.png")
        st = await pg.evaluate("()=>({x:+player.x.toFixed(3),y:+player.y.toFixed(3),coins:coinCount,dead:+player.dead.toFixed(2),win:player.win})")
        print("跑跳后 ", json.dumps(st))

        # 拖动转视角
        await pg.mouse.move(700, 400)
        await pg.mouse.down()
        await pg.mouse.move(420, 330, steps=8)
        await pg.mouse.up()
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/c-orbit.png")
        print("报错   ", json.dumps(errs[:10], ensure_ascii=False))
        await b.close()


asyncio.run(main())
