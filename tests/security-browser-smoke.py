"""Read-only browser route smoke test; no sign-in or writes."""

import os
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BROWSER_SMOKE_BASE", "http://127.0.0.1:4173").rstrip("/")
ROUTES = ("/",) if BASE.startswith("http://127.0.0.1:") else ("/", "/admin", "/payment/return")

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        headless=True,
        executable_path=os.environ.get(
            "BROWSER_SMOKE_CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe"
        ),
    )
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    for route in ROUTES:
        page = context.new_page()
        errors = []
        csp_violations = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda message: csp_violations.append(message.text) if "content security policy" in message.text.lower() else None)
        response = page.goto(BASE + route, wait_until="domcontentloaded", timeout=30000)
        assert response is not None and response.status == 200, (route, response)
        page.locator("body").wait_for(state="visible", timeout=10000)
        assert page.locator("body").inner_text().strip(), route
        assert not errors, (route, errors)
        assert not csp_violations, (route, csp_violations)
        print(f"PASS {route}: HTTP 200, rendered body, no uncaught page error or CSP violation")
        page.close()
    context.close()
    browser.close()
