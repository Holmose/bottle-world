import asyncio, os, urllib.parse
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = "file://" + urllib.parse.quote(os.path.join(HERE, "..", "index.html"))
ARGS = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]

# 画幅 → (宽, 高, 镜头距离, 标题字号, 副标题字号)
SIZES = [
    ("16x9", 1920, 1080, 5.9, 132, 34),
    ("4x3", 1600, 1200, 6.9, 124, 34),
]

OVERLAY = """([title, sub]) => {
  for (const id of ['hud', 'lv', 'help', 'msg']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;padding:9% 6% 4.5%;color:#fff;pointer-events:none;'
    + 'background:linear-gradient(to top, rgba(10,7,5,.82) 0%, rgba(10,7,5,.45) 45%, rgba(10,7,5,0) 100%);';
  d.innerHTML = '<div style="font-size:' + title + 'px;font-weight:700;letter-spacing:.14em;line-height:1.1;'
    + 'font-family:\\'Songti SC\\',\\'STSong\\',\\'Noto Serif CJK SC\\',serif;text-shadow:0 4px 28px rgba(0,0,0,.65)">瓶中世界</div>'
    + '<div style="font-size:' + sub + 'px;margin-top:.7em;letter-spacing:.16em;opacity:.94;'
    + 'font-family:-apple-system,\\'PingFang SC\\',\\'Microsoft YaHei\\',sans-serif">MiniMax M4 · 纯代码生成 · 三关可玩</div>';
  document.body.appendChild(d);
}"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, args=ARGS)
        for tag, w, h, dist, tsize, ssize in SIZES:
            pg = await b.new_page(viewport={"width": w, "height": h})
            await pg.goto(URL)
            await pg.wait_for_timeout(900)
            await pg.evaluate("""() => {
              loadLevel(0);
              for (const e of enemies) { e.alive = false; e.g.visible = false; }
              player.x = X0 + 22.5 * B; player.y = Y0 + B; player.vx = 0; player.vy = 0;
              cam.dist = %s; cam.pitch = 0.15; cam.yaw = 0.30;
            }""" % dist)
            await pg.evaluate(OVERLAY, [tsize, ssize])
            await pg.wait_for_timeout(2200)
            out = os.path.join(HERE, "..", f"cover-{tag}.png")
            await pg.screenshot(path=out)
            print("出图", os.path.normpath(out), f"{w}x{h}")
            await pg.close()
        await b.close()


asyncio.run(main())
