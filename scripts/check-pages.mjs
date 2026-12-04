// Run from a fresh browser context against the URL returned by deploy-pages.
import { chromium, expect } from '@playwright/test'
import process from 'node:process'
import console from 'node:console'

const [url, entry] = process.argv.slice(2)
if (!url || !entry) throw Error('Supply the Pages URL and the built entry JS filename.')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  const page = await browser.newPage()
  await expect(async () => {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 })
    expect(response?.ok()).toBe(true)
    await expect(page.locator('script[type="module"][src]')).toHaveAttribute(
      'src',
      new RegExp('/' + entry.replaceAll('.', '\\.') + '$'),
      { timeout: 3000 },
    )
    await expect(page.getByRole('heading', { name: 'Screening room' })).toBeVisible({
      timeout: 6000,
    })
    await page.getByRole('link', { name: 'Import collection' }).click()
    await page.reload()
    await expect(page.getByLabel('Choose ZIP or CSV')).toBeAttached({ timeout: 6000 })
  }).toPass({ timeout: 120000, intervals: [2000, 5000, 10000] })
  console.log('Published bundle opened in Chromium and refreshed on the import route.')
} finally {
  await browser.close()
}
