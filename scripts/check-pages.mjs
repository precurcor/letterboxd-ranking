// Run from a fresh browser context against the URL returned by deploy-pages.
import { chromium, expect } from '@playwright/test'
import { Buffer } from 'node:buffer'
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
  await page.getByLabel('Choose ZIP or CSV').setInputFiles({
    name: 'ratings.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Name,Year,Rating\nInception,2010,3\nThe X-Files: Pilot,1993,3'),
  })
  await page.getByRole('button', {name: 'Confirm ratings import'}).click()
  await page.getByRole('navigation').getByRole('link', {name: 'Compare films'}).click()
  await expect.poll(() => page.locator('.poster img').evaluateAll(images =>
    images.filter(image => image.naturalWidth > 0).length), {timeout:60000}).toBe(2)
  console.log('A film and a series-prefixed episode displayed artwork without a key.')
  console.log('Published bundle opened in Chromium and refreshed on the import route.')
} finally {
  await browser.close()
}
