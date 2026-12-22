"""Capture only local synthetic records in an isolated browser."""

import json
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path("docs/screens")
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    t = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    t.set_default_timeout(20000)
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)[:200]))
    t.on("console", lambda msg: errors.append(msg.text[:180]) if msg.type == "error" else None)
    t.goto("http://localhost:3000/")
    t.wait_for_timeout(900)

    def snap(label, widths=(1440, 390), themes=("dark",)):
        for theme in themes:
            t.evaluate("(theme)=>document.documentElement.dataset.theme=theme", theme)
            for w in widths:
                t.set_viewport_size({"width": w, "height": 900 if w >= 768 else 844})
                t.wait_for_timeout(160)
                t.evaluate("document.fonts.ready")
                overflow = t.evaluate("document.documentElement.scrollWidth-innerWidth")
                if overflow:
                    errors.append([label, theme, w, overflow])
                t.screenshot(path=out / f"{label}-{theme}-{w}.png")
        t.evaluate("document.documentElement.dataset.theme='dark'")
        t.set_viewport_size({"width": 1440, "height": 900})
        print(label, "captured", flush=True)

    matrix = [320, 390, 768, 1024, 1280, 1440, 1920]
    snap("landing", matrix, ["dark", "light"])
    t.goto("http://localhost:3000/new")
    t.get_by_text("Which model will be put on trial?").wait_for()
    for _ in range(2):
        t.get_by_role("button", name="Next", exact=True).click()
    t.get_by_text("Latest estimate").wait_for()
    snap("finances", matrix, ["dark", "light"])
    for _ in range(2):
        t.get_by_role("button", name="Next", exact=True).click()
    t.get_by_role("checkbox").check()
    t.get_by_role("button", name="Start trial").click()
    t.get_by_text("A verdict describes the ruling, not the applicant.").wait_for(timeout=60000)
    t.wait_for_timeout(800)
    snap("judge", matrix, ["dark", "light"])
    t.locator(".agents button").nth(1).click()
    t.get_by_text("SHAP · raw log-odds").wait_for()
    snap("defense", [1440, 390, 320])
    t.get_by_role("link", name="Appeal this ruling").click()
    t.get_by_text("Latest estimate").wait_for()
    snap("appeal", [1440, 390, 320])
    for page in [
        "models",
        "models/compare",
        "docket",
        "hall",
        "settings",
        "method",
        "signin",
        "about",
        "privacy",
        "grievance",
        "terms",
        "legal/licences",
    ]:
        t.goto("http://localhost:3000/" + page)
        t.wait_for_timeout(700)
        snap(page.replace("/", "-"), [320, 1440])
    print(browser.version, errors[:24])
    (out / "inspection.json").write_text(
        json.dumps({"version": browser.version, "issues": errors}, indent=2)
    )
    browser.close()
