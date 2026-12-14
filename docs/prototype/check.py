# 시안 점검: 폰 크기에서 주요 흐름을 한 번 돌리고 화면을 찍는다.
import sys, json
from playwright.sync_api import sync_playwright
from PIL import Image

URL = "file://" + sys.argv[1]
OUT = sys.argv[2]
errors, checks, shots = [], [], []

def ok(name, cond, extra=""):
    checks.append((name, bool(cond), extra))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    def new_ctx(w, h, scheme="light", mobile=True):
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1,
                            is_mobile=mobile, has_touch=mobile, locale="ko-KR", color_scheme=scheme)
        ctx.route("**/*", lambda r: r.abort() if "fonts.g" in r.request.url else r.continue_())
        return ctx
    ctx = new_ctx(390, 844)
    page = ctx.new_page()
    page.on("console", lambda m: errors.append((m.type, m.text)) if m.type == "error" and "fonts.g" not in m.text and "ERR_FAILED" not in m.text else None)
    page.on("pageerror", lambda e: errors.append(("pageerror", str(e))))
    def shot(name):
        path = f"{OUT}/{name}.png"; page.screenshot(path=path); shots.append(path)
    ev = page.evaluate
    st = lambda: ev("() => ({hash: location.hash, lib: !document.querySelector('#lib').hidden, work: !document.querySelector('#work').hidden, viewer: !document.querySelector('#viewer').hidden, bars: document.querySelector('#viewer').dataset.bars, y: document.querySelector('#vScroll').scrollTop, lock: document.documentElement.classList.contains('lock')})")
    scroll_to = lambda y: (ev("(y) => { document.querySelector('#vScroll').scrollTop = y }", y), page.wait_for_timeout(250))

    page.goto(URL); page.wait_for_timeout(300)
    s = st(); ok("처음 화면은 서재", s["lib"] and not s["work"] and not s["viewer"])
    ok("처음에는 이어 보기 카드가 없다", ev("() => document.querySelector('#resume').hidden"))
    ok("서재 가로 넘침 없음(390)", ev("() => document.documentElement.scrollWidth <= innerWidth"))
    shot("1_lib")

    page.tap("button.book"); page.wait_for_timeout(200)
    s = st(); ok("표지를 누르면 작품 홈", s["work"] and not s["lib"] and s["hash"] == "#work", s)
    ok("처음 단추는 '첫 화 보기'", ev("() => document.querySelector('#readBtn').textContent") == "첫 화 보기")
    ok("기본 정렬은 최신 화부터", ev("() => [...document.querySelectorAll('#eps li')].map(l => l.dataset.id).join('')") == "321")
    ok("작품 홈 가로 넘침 없음(390)", ev("() => document.documentElement.scrollWidth <= innerWidth"))
    shot("2_work")

    page.tap("#readBtn"); page.wait_for_timeout(400)
    s = st(); ok("첫 화 보기 → 1화 뷰어, 띠 보임, 바탕 잠금", s["viewer"] and s["hash"] == "#ep-1" and s["bars"] == "on" and s["lock"], s)
    geo = ev("() => { const k=[...document.querySelectorAll('#vCuts .cut')]; return {n:k.length, hs:k.map(e=>e.getBoundingClientRect().height), w:k[0].getBoundingClientRect().width, imgOk: (()=>{const i=k[0].querySelector('img'); return i && i.complete && i.naturalWidth})()} }")
    ok("컷 4장, 높이는 정수 화소", geo["n"] == 4 and all(float(h).is_integer() for h in geo["hs"]), geo)
    ok("첫 컷 이미지가 열림(1080)", geo["imgOk"] == 1080, geo)
    tops = ev("() => [...document.querySelectorAll('#vCuts .cut')].map(e => [e.offsetTop, e.offsetHeight])")
    ok("컷 사이에 틈이 없다", all(tops[i][0] + tops[i][1] == tops[i+1][0] for i in range(3)), tops)
    shot("3_viewer_top")

    scroll_to(300); scroll_to(900)
    s = st(); ok("내려 읽으면 띠가 들어간다", s["bars"] == "off" and abs(s["y"] - 900) < 2, s)
    shot("4_viewer_reading")
    page.tap("#vScroll", position={"x": 195, "y": 420}); page.wait_for_timeout(350)
    ok("화면을 누르면 띠가 나온다", st()["bars"] == "on")
    ok("컷 번호 표시", ev("() => document.querySelector('#vCount').textContent") == "2 / 4 컷", ev("() => document.querySelector('#vCount').textContent"))
    shot("5_viewer_bars")
    page.tap("#vScroll", position={"x": 195, "y": 420}); page.wait_for_timeout(300)
    ok("다시 누르면 띠가 들어간다", st()["bars"] == "off")
    page.tap("#vScroll", position={"x": 195, "y": 420}); page.wait_for_timeout(300)

    page.tap("#vBack"); page.wait_for_timeout(250)
    s = st(); ok("‹ 를 누르면 작품 홈, 잠금 풀림", s["work"] and not s["viewer"] and not s["lock"] and s["hash"] == "#work", s)
    row = ev("() => { const b=document.querySelector('.ep[data-ep=\"1\"]'); return [b.dataset.state, b.querySelector('.st').textContent] }")
    ok("1화가 '읽는 중 n%'", row[0] == "reading" and row[1].startswith("읽는 중 "), row)
    ok("단추가 '이어 보기 · 1화'", ev("() => document.querySelector('#readBtn').textContent") == "이어 보기 · 1화")
    shot("6_work_reading")

    page.tap('.ep[data-ep="1"]'); page.wait_for_timeout(400)
    s = st(); ok("다시 열면 읽던 자리(900)", s["viewer"] and abs(s["y"] - 900) <= 1, s)

    # 가로로 돌려도 같은 자리인가
    a0 = ev("() => { const y=document.querySelector('#vScroll').scrollTop; const k=[...document.querySelectorAll('#vCuts .cut')]; let i=k.length-1; while(i>0 && y < k[i].offsetTop) i--; return [i, (y-k[i].offsetTop)/k[i].offsetHeight] }")
    page.set_viewport_size({"width": 844, "height": 390}); page.wait_for_timeout(350)
    a1 = ev("() => { const y=document.querySelector('#vScroll').scrollTop; const k=[...document.querySelectorAll('#vCuts .cut')]; let i=k.length-1; while(i>0 && y < k[i].offsetTop) i--; return [i, (y-k[i].offsetTop)/k[i].offsetHeight] }")
    ok("가로로 돌려도 같은 컷·같은 자리", a0[0] == a1[0] and abs(a0[1] - a1[1]) < 0.003, (a0, a1))
    ok("가로 화면에서 컷 폭은 720 이하", ev("() => document.querySelector('#vCuts').clientWidth") <= 720)
    page.set_viewport_size({"width": 390, "height": 844}); page.wait_for_timeout(350)

    scroll_to(ev("() => document.querySelector('#vScroll').scrollHeight"))
    s = st(); ok("끝에 닿으면 띠가 나온다", s["bars"] == "on", s)
    shot("7_viewer_end")
    page.tap("#vEndNext"); page.wait_for_timeout(400)
    s = st(); ok("다음 화 보기 → 2화 맨 위", s["hash"] == "#ep-2" and s["y"] == 0 and ev("() => document.querySelector('#vNo').textContent") == "2화", s)
    ok("2화에서 이전 화·다음 화 단추가 켜져 있다", ev("() => !document.querySelector('#vPrev').disabled && !document.querySelector('#vNext').disabled"))
    page.tap("#vNext"); page.wait_for_timeout(400)
    ok("3화에서는 다음 화 단추가 꺼지고 끝 카드에 다음 화가 없다", ev("() => document.querySelector('#vNext').disabled && document.querySelector('#vEndNext').hidden && document.querySelector('#vEndK').textContent.includes('마지막')"))
    page.tap("#vBg"); page.wait_for_timeout(150)
    ok("배경을 흰색으로 바꿈", ev("() => document.querySelector('#viewer').dataset.bg") == "white")
    shot("8_viewer_white")
    page.tap("#vBg"); page.tap("#vList"); page.wait_for_timeout(250)
    rows = ev("() => [...document.querySelectorAll('.ep')].map(b => [b.dataset.ep, b.dataset.state, b.querySelector('.st').textContent])")
    d = {r[0]: r for r in rows}
    ok("1화 읽음, 2화·3화 읽는 중", d["1"][1] == "done" and d["1"][2] == "읽음" and d["2"][1] == "reading" and d["3"][1] == "reading", rows)
    ok("이어 보기는 마지막으로 연 3화", ev("() => document.querySelector('#readBtn').textContent") == "이어 보기 · 3화")
    page.tap("#sortBtn"); page.wait_for_timeout(100)
    ok("정렬을 바꾸면 1화부터", ev("() => [...document.querySelectorAll('#eps li')].map(l => l.dataset.id).join('')") == "123")
    shot("9_work_states")
    page.tap(".backbtn"); page.wait_for_timeout(250)
    ok("서재에 이어 보기 카드", ev("() => !document.querySelector('#resume').hidden && document.querySelector('#resumeText').textContent.startsWith('3화')"), ev("() => document.querySelector('#resumeText').textContent"))
    shot("10_lib_resume")

    page.reload(); page.wait_for_timeout(300)
    ok("새로 고쳐도 기록이 남는다", ev("() => !document.querySelector('#resume').hidden"))
    page.go_back(); page.wait_for_timeout(250)
    hist = st()
    page.evaluate("() => { location.hash = 'ep-1' }"); page.wait_for_timeout(350)
    page.go_back(); page.wait_for_timeout(300)
    s = st(); ok("뒤로 가기를 하면 뷰어가 닫힌다", not s["viewer"] and not s["lock"], s)
    page.goto(URL + "#work"); page.wait_for_timeout(250)
    page.tap("#resetBtn"); page.wait_for_timeout(100)
    ok("읽은 기록 지우기", ev("() => document.querySelector('#readBtn').textContent") == "첫 화 보기" and ev("() => [...document.querySelectorAll('.ep')].every(b => b.dataset.state === 'new')"))

    # 좁은 화면(320)과 넓은 화면, 어두운 화면
    page.set_viewport_size({"width": 320, "height": 568}); page.goto(URL); page.wait_for_timeout(250)
    ok("서재 가로 넘침 없음(320)", ev("() => document.documentElement.scrollWidth <= innerWidth"))
    page.tap("button.book"); page.wait_for_timeout(200)
    ok("작품 홈 가로 넘침 없음(320)", ev("() => document.documentElement.scrollWidth <= innerWidth"))
    shot("11_work_320")
    page.tap("#readBtn"); page.wait_for_timeout(300)
    ok("뷰어 띠가 320 폭에 들어온다", ev("() => [...document.querySelectorAll('.vrow')].every(r => r.scrollWidth <= r.clientWidth + 1)"))
    shot("12_viewer_320")
    ctx.close()

    ctx = new_ctx(390, 844, "dark"); page = ctx.new_page(); page.goto(URL); page.wait_for_timeout(250); shot("13_lib_dark")
    page.tap("button.book"); page.wait_for_timeout(200); shot("14_work_dark"); ctx.close()
    ctx = new_ctx(1280, 800, "light", mobile=False); page = ctx.new_page(); page.goto(URL + "#ep-1"); page.wait_for_timeout(400)
    ok("넓은 화면에서 컷 폭 720", page.evaluate("() => document.querySelector('#vCuts').clientWidth") == 720)
    shot("15_viewer_desktop"); ctx.close()
    b.close()

fails = [c for c in checks if not c[1]]
for name, good, extra in checks:
    print(("통과  " if good else "실패  ") + name + ("" if good else f"  -> {extra}"))
print(f"\n점검 {len(checks)}개, 실패 {len(fails)}개, 스크립트 오류 {len(errors)}개")
for e in errors: print("  오류:", e)

# 한 장으로 모아 본다
ims = [Image.open(s).convert("RGB") for s in shots]
TH = 620
ims = [im.resize((round(im.width * TH / im.height), TH), Image.LANCZOS) for im in ims]
rows, row, x = [], [], 0
for im in ims:
    if x + im.width > 2400 and row: rows.append(row); row, x = [], 0
    row.append(im); x += im.width + 12
rows.append(row)
W = max(sum(i.width + 12 for i in r) for r in rows) + 12
sheet = Image.new("RGB", (W, len(rows) * (TH + 12) + 12), (60, 62, 70))
for ri, r in enumerate(rows):
    x = 12
    for im in r: sheet.paste(im, (x, 12 + ri * (TH + 12))); x += im.width + 12
sheet.save(f"{OUT}/sheet.png"); print("sheet", sheet.size)
