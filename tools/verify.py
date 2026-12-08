import asyncio, json, os, urllib.parse
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(HERE, "..", "index.html")
OUT = os.path.join(HERE, "..", "shots")
ARGS = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]
B, X0, Y0 = 0.09, -1.8, -0.45


def cx(i): return X0 + (i + 0.5) * B


BOT = """() => {
  const p = player; if (!p.onGround) return false;
  const ahead = (n) => Math.floor((p.x + n * B - X0) / B);
  for (const e of enemies) if (e.alive && e.x > p.x && e.x - p.x < 1.6 * B) return true;
  for (let k = 1; k <= 2; k++) if (!isSolid(ahead(k), 0)) return true;
  for (const s of spikes) if (s.x > p.x && s.x - p.x < 1.4 * B) return true;
  return false;
}"""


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
        await pg.wait_for_timeout(1200)
        state = lambda: pg.evaluate("()=>({x:+player.x.toFixed(3),y:+player.y.toFixed(3),coins:state.coins,lives:state.lives,dead:+player.dead.toFixed(2),win:player.win,ground:player.onGround,L})")
        put = lambda i, j=1: pg.evaluate(f"()=>{{player.x={cx(i)};player.y={Y0 + j * B};player.vx=0;player.vy=0;}}")
        ok = lambda c: "通过" if c else "失败"
        res = []
        no_enemy = "()=>{for(const e of enemies){e.alive=false;e.g.visible=false;}}"

        async def lvl(n):
            await pg.evaluate(f"()=>{{loadLevel({n});state.started=true;}}"); await pg.wait_for_timeout(500)
        rst = lambda: pg.evaluate("()=>{reset();state.started=true;}")

        # 1 三关都能加载，主题各不相同
        themes = []
        for n in range(3):
            await lvl(n)
            themes.append(await pg.evaluate("()=>skyU.uHor.value.toArray().map(v=>+v.toFixed(2)).join(',')"))
        res.append(("1 三关加载+主题", ok(len(set(themes)) == 3), " | ".join(themes)))

        # 1b 主角没动之前计时不走、敌人不动
        await pg.evaluate("()=>loadLevel(0)"); await pg.wait_for_timeout(400)
        t0 = await pg.evaluate("()=>state.time"); e0 = await pg.evaluate("()=>enemies[0].x")
        await pg.wait_for_timeout(1500)
        t1 = await pg.evaluate("()=>state.time"); e1 = await pg.evaluate("()=>enemies[0].x")
        res.append(("1b 没动不计时", ok(abs(t1 - t0) < 1e-6 and abs(e1 - e0) < 1e-6), f"时间 {t0}→{t1} 敌人 x {e0:.3f}→{e1:.3f}"))
        await pg.keyboard.down("KeyD"); await pg.wait_for_timeout(700); await pg.keyboard.up("KeyD")
        t2 = await pg.evaluate("()=>state.time")
        res.append(("1c 动了才计时", ok(t2 < t1 - 0.3), f"时间 {t1}→{t2:.2f}"))

        # 2 第一关：开局、跳跃、问号砖、碎砖、尖刺
        await lvl(0)
        s = await state(); res.append(("2 开局不误死", ok(s["dead"] == 0 and s["lives"] == 3), f"命 {s['lives']}"))
        y0 = s["y"]
        await pg.keyboard.down("Space")
        ymax = y0
        for _ in range(30):
            await pg.wait_for_timeout(30); ymax = max(ymax, await pg.evaluate("()=>player.y"))
        await pg.keyboard.up("Space")
        res.append(("3 跳跃高度", ok((ymax - y0) / B > 3.2), f"{(ymax - y0) / B:.2f} 格"))
        await rst(); await pg.evaluate(no_enemy)
        await put(6); await pg.wait_for_timeout(100)
        await pg.keyboard.down("Space"); await pg.wait_for_timeout(500); await pg.keyboard.up("Space"); await pg.wait_for_timeout(400)
        s = await state(); res.append(("4 问号砖出金币", ok(s["coins"] == 1), f"金币 {s['coins']}"))
        await rst(); await pg.evaluate(no_enemy)
        await put(7); await pg.wait_for_timeout(100)
        await pg.keyboard.down("Space"); await pg.wait_for_timeout(500); await pg.keyboard.up("Space"); await pg.wait_for_timeout(400)
        v = await pg.evaluate("()=>grid[4][7]"); res.append(("5 顶碎砖", ok(v == "."), f"grid[4][7]='{v}'"))
        await rst()
        await put(33); await pg.wait_for_timeout(250)
        s = await state(); res.append(("6 尖刺致死", ok(s["dead"] > 0 and s["lives"] == 2), f"命 {s['lives']}"))

        # 7 第一关：机器人真实通关（敌人全开）
        await rst(); await pg.wait_for_timeout(300)
        await pg.keyboard.down("KeyD")
        for _ in range(900):
            st = await pg.evaluate("()=>({x:player.x,d:player.dead,w:player.win})")
            if st["d"] > 0 or st["w"]: break
            if await pg.evaluate(BOT):
                await pg.keyboard.down("Space"); await pg.wait_for_timeout(600); await pg.keyboard.up("Space")
            await pg.wait_for_timeout(20)
        await pg.keyboard.up("KeyD")
        s = await state(); res.append(("7 第一关机器人通关", ok(s["win"] and s["dead"] == 0), f"win={s['win']} 命 {s['lives']} 金币 {s['coins']}"))
        await pg.wait_for_timeout(500); await pg.screenshot(path=f"{OUT}/lv1-win.png")

        # 8 第二关：移动平台、弹簧、弹簧越墙通关
        await lvl(1); await pg.evaluate(no_enemy)
        await pg.evaluate(f"()=>{{player.x={X0 + 24 * B};player.y={Y0 + B * 1.02};player.vx=0;player.vy=0;}}")
        await pg.wait_for_timeout(300)
        s1 = await state(); await pg.wait_for_timeout(700); s2 = await state()
        res.append(("8 移动平台能站住", ok(s1["ground"] and s2["ground"] and abs(s2["x"] - s1["x"]) > 0.01), f"x {s1['x']}→{s2['x']}"))
        await rst(); await pg.evaluate(no_enemy)
        await put(34); await pg.wait_for_timeout(120)
        ymax = await pg.evaluate("()=>player.y")
        for _ in range(40):
            await pg.wait_for_timeout(25); ymax = max(ymax, await pg.evaluate("()=>player.y"))
        res.append(("9 弹簧弹起", ok((ymax - (Y0 + B)) / B > 5), f"上升 {(ymax - (Y0 + B)) / B:.2f} 格"))
        await rst(); await pg.evaluate(no_enemy)
        await put(34); await pg.keyboard.down("KeyD")
        for _ in range(140):
            if await pg.evaluate("()=>player.win"): break
            await pg.wait_for_timeout(30)
        await pg.keyboard.up("KeyD")
        s = await state(); res.append(("10 弹簧越墙通关", ok(s["win"]), f"win={s['win']}"))
        await pg.wait_for_timeout(400); await pg.screenshot(path=f"{OUT}/lv2-win.png")

        # 11 第三关：机器人跑过第一个坑和存档点（敌人全开）
        await lvl(2)
        await pg.keyboard.down("KeyD")
        for _ in range(900):
            st = await pg.evaluate("()=>({x:player.x,d:player.dead})")
            if st["d"] > 0 or st["x"] > X0 + 11.5 * B: break
            if await pg.evaluate(BOT):
                await pg.keyboard.down("Space"); await pg.wait_for_timeout(600); await pg.keyboard.up("Space")
            await pg.wait_for_timeout(20)
        await pg.keyboard.up("KeyD")
        s = await state(); res.append(("11 第三关过第一个坑", ok(s["dead"] == 0 and s["x"] > X0 + 11 * B), f"x={s['x']} 命 {s['lives']}"))
        await pg.screenshot(path=f"{OUT}/lv3.png")

        # 12 触屏按键
        await lvl(0); await pg.evaluate(no_enemy)
        x0 = (await state())["x"]
        await pg.dispatch_event("#bR", "pointerdown")
        await pg.wait_for_timeout(500)
        held = await pg.evaluate("()=>keys.KeyD")
        await pg.dispatch_event("#bR", "pointerup")
        s = await state()
        res.append(("12 触屏方向键", ok(held and s["x"] > x0 + 0.05), f"按住={held} x {x0}→{s['x']}"))

        # 13 配乐在跑
        await pg.keyboard.press("KeyW"); await pg.wait_for_timeout(600)
        m = await pg.evaluate("()=>({ctx:!!actx,on:musicOn,step:music.step})")
        res.append(("13 配乐启动", ok(m["ctx"] and m["on"] and m["step"] > 0), f"ctx={m['ctx']} step={m['step']}"))

        # 14 镜头跟随
        await rst(); await pg.evaluate(no_enemy)
        await put(13); await pg.wait_for_timeout(1500)
        camx = await pg.evaluate("()=>cam.tx")
        want = await pg.evaluate("()=>{const v=new THREE.Vector3(player.x+player.face*0.18,0,0); rig.localToWorld(v); return v.x;}")
        res.append(("14 镜头跟随", ok(abs(camx - want) < 0.25), f"cam.tx={camx:+.3f} 期望 {want:+.3f}"))
        await pg.evaluate("()=>{cam.dist=6.2;cam.pitch=0.22;cam.yaw=0.45;}"); await pg.wait_for_timeout(900)
        await pg.screenshot(path=f"{OUT}/wide.png")

        for name, r, d in res:
            print(f"{name:20s} {r}   {d}")
        print("报错", json.dumps(errs[:8], ensure_ascii=False))
        await b.close()


asyncio.run(main())
