import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(import.meta.url)
const playwrightPath = path.join(process.env.TEMP, 'portfolio-security-browser', 'node_modules', 'playwright')
const { chromium } = require(playwrightPath)
const browser = await chromium.launch({ headless: true, executablePath: path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1255', 'chrome-win64', 'chrome.exe') })
const page = await browser.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
try {
  for (const route of ['/', '/about', '/projects', '/ebooks', '/privacy', '/admin', '/payment/return']) {
    const response = await page.goto(`http://127.0.0.1:5173${route}`, { waitUntil: 'domcontentloaded' })
    assert.equal(response?.status(), 200, `${route} status`)
    await page.waitForTimeout(500)
    const body = await page.locator('body').innerText()
    assert.ok(body.trim().length > 25, `${route} rendered content`)
  }
  assert.equal(errors.length, 0, `browser runtime errors: ${errors.join('; ')}`)
  await page.goto('http://127.0.0.1:5173/admin', { waitUntil: 'networkidle' })
  const adminText = (await page.locator('body').innerText()).toLowerCase()
  assert.ok(!adminText.includes('inquiries') || adminText.includes('sign in'), 'anonymous cannot see admin inbox')
  console.log('PASS 7 local Chromium route renders, no page errors, anonymous admin boundary')
} finally {
  await browser.close()
}
