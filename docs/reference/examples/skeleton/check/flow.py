import re, sys, json, urllib.request
from playwright.sync_api import sync_playwright
BASE = "http://localhost:3111"
results = []
def ok(name, cond, extra=""):
    results.append((name, bool(cond), extra))
    print(("PASS " if cond else "FAIL ") + name + (" — " + str(extra) if extra else ""))

# 0) 로그인 없이 /admin 의 원본 HTML 에 관리 화면 글자가 새는지
raw = urllib.request.urlopen(BASE + "/admin").read().decode()
ok("비로그인 /admin 원본 HTML에 '관리 홈' 없음", "관리 홈" not in raw)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context()
    page = ctx.new_page()
    page.goto(BASE + "/")
    ok("처음 서재 작품 0개", page.locator('[data-t="count"]').inner_text() == "0")

    page.goto(BASE + "/admin")
    page.wait_for_url("**/admin/login", timeout=8000)
    ok("비로그인 /admin → 로그인 화면으로 이동", page.url.endswith("/admin/login"), page.url)

    page.fill('input[name="password"]', "틀린비번")
    page.click("button")
    page.wait_for_selector('form >> text=맞지 않아요', timeout=8000)
    ok("틀린 비밀번호 → 오류 문구", True)
    page.wait_for_selector('form button:not([disabled])', timeout=8000)

    page.fill('input[name="password"]', "test-pass-1234")
    page.click("button")
    page.wait_for_url("**/admin", timeout=8000)
    page.wait_for_selector('[data-t="admin"]', timeout=8000)
    ok("맞는 비밀번호 → 관리 홈", True)
    cookies = {c["name"]: c for c in ctx.cookies()}
    c = cookies.get("toon_admin")
    ok("세션 쿠키 toon_admin 있음", c is not None)
    ok("쿠키 HttpOnly", c and c["httpOnly"] is True)
    ok("쿠키 SameSite=Lax", c and c["sameSite"] == "Lax", c and c["sameSite"])
    ok("쿠키 값에 비밀번호 글자가 그대로 없음", c and "test-pass" not in c["value"])

    # 서버 동작으로 작품 추가 → 곧바로 서재에 보이는가 (updateTag)
    page.fill('input[name="slug"]', "abc")
    page.fill('input[name="title"]', "첫 작품")
    page.click('text=새 작품')
    page.wait_for_timeout(1200)
    page.goto(BASE + "/")
    ok("작품 추가 직후 서재에 1개 (내 쓰기 바로 읽기)", page.locator('[data-t="count"]').inner_text() == "1", page.locator('[data-t="count"]').inner_text())

    # 다른 방문자(쿠키 없음)에게도 보이는가
    ctx2 = b.new_context(); pg2 = ctx2.new_page()
    pg2.goto(BASE + "/")
    ok("다른 방문자에게도 1개", pg2.locator('[data-t="count"]').inner_text() == "1")
    r = pg2.goto(BASE + "/w/abc")
    ok("작품 페이지 제목", pg2.locator('[data-t="work"]').inner_text() == "첫 작품")
    ok("작품 페이지 <title>", pg2.title() == "첫 작품", pg2.title())
    r = pg2.goto(BASE + "/w/nope")
    ok("없는 작품 → 안내 화면(404 문구)", "404" in pg2.content() or "could not be found" in pg2.content() or "찾을 수 없" in pg2.content(), f"status={r.status}")
    print("   (없는 작품 응답 상태:", r.status, ")")
    ok("없는 작품 noindex", 'name="robots"' in pg2.content() and 'noindex' in pg2.content())

    # 보호된 경로
    resp = ctx2.request.post(BASE + "/api/purge")
    ok("비로그인 /api/purge → 401", resp.status == 401, resp.status)
    resp = ctx.request.post(BASE + "/api/purge")
    ok("로그인 /api/purge → 200", resp.status == 200, resp.status)
    resp = ctx2.request.post(BASE + "/api/upload")
    ok("비로그인 /api/upload → 401", resp.status == 401, resp.status)

    # 쿠키 변조
    ctx3 = b.new_context()
    ctx3.add_cookies([{"name": "toon_admin", "value": "Fe26.2**bogus", "url": BASE}])
    pg3 = ctx3.new_page()
    resp = ctx3.request.post(BASE + "/api/upload")
    ok("변조된 쿠키 → 401", resp.status == 401, resp.status)

    # 로그아웃
    page.goto(BASE + "/admin")
    page.wait_for_selector('[data-t="admin"]')
    page.click("text=나가기")
    page.wait_for_url("**/admin/login", timeout=8000)
    ok("나가기 → 로그인 화면", True)
    page.goto(BASE + "/admin")
    page.wait_for_url("**/admin/login", timeout=8000)
    ok("나간 뒤 /admin 접근 불가", True)
    b.close()

bad = [r for r in results if not r[1]]
print(f"\n{len(results)-len(bad)}/{len(results)} 통과")
sys.exit(1 if bad else 0)
