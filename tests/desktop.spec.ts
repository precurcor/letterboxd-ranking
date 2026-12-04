import { test, expect, type Page } from '@playwright/test'
import { state } from './browser-state'
import { project, slider } from '../src/domain/elo'
async function go(page: Page, name: string) {
  await page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
}
async function load(page: Page) {
  await page.goto('./#files')
  await page.getByLabel('Choose ZIP or CSV').setInputFiles('tests/fixtures/ratings.csv')
  await page.getByRole('button', { name: 'Confirm ratings import' }).click()
  await expect(page.getByRole('status')).toContainText('Collection imported')
}
test('desktop filters, locks, five-button and slider previews, reversible normalisation and stats', async ({
  page,
}) => {
  await load(page)
  await go(page, 'Library')
  const title = 'Glass Harbour'
  await page.getByLabel('Rating for ' + title).selectOption('4')
  await page.getByLabel('locked ' + title).click()
  await expect(page.getByLabel('locked ' + title)).toBeChecked()
  await expect(page.getByLabel('Rating for ' + title)).toBeDisabled()
  await page.getByLabel('excluded Quiet Signal').click()
  await expect(page.getByLabel('excluded Quiet Signal')).toBeChecked()
  await go(page, 'Settings')
  await page.getByLabel('Input mode').selectOption('Five buttons')
  await page.getByLabel('Preview score change').click()
  await expect(page.getByLabel('Preview score change')).toBeChecked()
  await go(page, 'Compare films')
  await expect(
    page.getByRole('button', { name: 'Strongly prefer left', exact: true }),
  ).toBeEnabled()
  await page.keyboard.press('Shift+ArrowLeft')
  await expect.poll(async () => (await state(page)).votes.at(-1)?.w).toBe(2)
  await go(page, 'Settings')
  await page.getByLabel('Input mode').selectOption('Slider')
  await go(page, 'Compare films')
  await page.getByText(/Match filters ·/).click()
  await page.getByLabel('Earliest year').fill('2008')
  await page.getByLabel('Latest year').fill('2011')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.getByText('Match filters · 2 active')).toBeVisible()
  const initial = await state(page),
    pair = initial.pair!,
    refs = pair.map((id) => initial.films.find((f) => f.id === id)!)
  expect(refs.map((f) => f.title).sort()).toEqual(['Copper Sky, Part I', 'Glass Harbour'])
  const range = page.getByRole('slider', { name: 'Preference' })
  await range.focus()
  await range.press('End')
  expect(await range.inputValue()).toBe('1')
  expect((await state(page)).votes.length).toBe(initial.votes.length)
  const post = project(
    refs[0].elo!,
    refs[1].elo!,
    slider(1),
    64,
    [refs[0].locked, refs[1].locked],
    null,
  )
  await range.press('Enter')
  await expect.poll(async () => (await state(page)).votes.length).toBe(initial.votes.length + 1)
  let s = await state(page)
  expect(s.votes.at(-1)?.after).toEqual(post)
  expect(s.films.find((f) => f.title === title)?.elo).toBe(1600)
  await expect(range).toHaveValue('0')
  await page.reload()
  await expect(page.getByText('Match filters · 2 active')).toBeVisible()
  await go(page, 'Normalisation')
  const before = await state(page)
  await page.getByLabel('Target peak', { exact: true }).selectOption('1')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Apply normalisation' }).click()
  await expect(page.getByRole('button', { name: 'Undo normalisation' })).toBeEnabled()
  s = await state(page)
  expect(s.votes).toEqual(before.votes)
  expect(s.films.find((f) => f.title === title)?.elo).toBe(1600)
  expect(s.films.find((f) => f.title === 'Quiet Signal')).toEqual(
    before.films.find((f) => f.title === 'Quiet Signal'),
  )
  await page.getByRole('button', { name: 'Undo normalisation' }).click()
  await expect.poll(async () => (await state(page)).films).toEqual(before.films)
  await go(page, 'Statistics')
  await expect(page.getByRole('heading', { name: 'Collection ranking' })).toBeVisible()
  await page
    .getByLabel('Film history')
    .selectOption(before.films.find((f) => f.title === title)!.id)
  await expect(page.getByText(/manual rating ·/)).toBeVisible()
})
test('invalid backup and a failed IDB write leave ratings and progress intact', async ({
  page,
}) => {
  await load(page)
  const baseline = await state(page)
  await page.getByLabel('Choose backup').setInputFiles({
    name: 'corrupt.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":99}'),
  })
  await expect(page.getByRole('status')).toContainText('unsupported backup')
  expect(await state(page)).toEqual(baseline)
  await go(page, 'Compare films')
  await expect(page.getByRole('button', { name: 'Equal', exact: true })).toBeVisible()
  const before = await state(page)
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Storage quota exhausted', 'QuotaExceededError')
    }
  })
  await page.getByRole('button', { name: 'Equal', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Storage quota exhausted')
  expect(await state(page)).toEqual(before)
})
test('production subpath assets, route refresh and responsive page widths', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await load(page)
  for (const width of [1440, 1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of [
      'dashboard',
      'compare',
      'rate',
      'library',
      'statistics',
      'normalisation',
      'files',
      'settings',
    ]) {
      await page.goto('./#' + route)
      await expect(page.locator('main h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
  }
  await page.goto('./#dashboard')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Screening room' })).toBeVisible()
  const img = await page
    .locator('.hero')
    .evaluate((e) => getComputedStyle(e).backgroundImage.match(/url\("([^"]+)"/)?.[1])
  expect(img).toContain('/letterboxd-ranking/')
  expect((await page.request.get(img!)).status()).toBe(200)
  expect(errors).toEqual([])
})
test('optional metadata search and details use the selected identity and exclude credentials from backups', async ({
  page,
}) => {
  const fakeToken = 'synthetic-browser-fixture'
  await page.route('https://api.themoviedb.org/3/**', async (route) => {
    const url = new URL(route.request().url())
    expect(route.request().headers()['authorization']).toBe('Bearer ' + fakeToken)
    if (url.pathname.endsWith('search/movie'))
      await route.fulfill({
        json: {
          results: [
            { id: 12, title: 'Glass Harbour', release_date: '2008-01-01' },
            { id: 13, title: 'Glass Harbour', release_date: '2012-01-01' },
          ],
        },
      })
    else
      await route.fulfill({
        json: {
          id: 12,
          title: 'Glass Harbour',
          genres: [{ id: 1, name: 'Drama' }],
          overview: 'Synthetic film details',
          runtime: 81,
          poster_path: null,
          credits: { cast: [], crew: [{ id: 8, name: 'Synthetic Director', job: 'Director' }] },
        },
      })
  })
  await load(page)
  await go(page, 'Settings')
  await page.getByLabel('API read access token or v3 key').fill(fakeToken)
  await page.getByRole('button', { name: 'Use credential' }).click()
  await go(page, 'Library')
  const row = page
    .getByRole('row')
    .filter({ has: page.locator('summary').filter({ hasText: 'Glass Harbour' }) })
  await row.locator('summary').click()
  await row.getByLabel('Choose TMDB result').selectOption('12')
  await expect(row.getByText(/Synthetic Director · 81 min/)).toBeVisible()
  const saved = await state(page)
  expect(saved.films.find((f) => f.tmdb === '12')?.metadata?.poster).toBe('')
  expect(JSON.stringify(saved)).not.toContain(fakeToken)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Film library' })).toBeVisible()
  await go(page, 'Settings')
  await expect(page.getByText(/No credential configured/)).toBeVisible()
})

test('ordinary Letterboxd titles get visible posters, persist offline and keep export identities intact', async ({
  page,
}) => {
  await load(page)
  const films = (await state(page)).films
  const idFor = (title: string) => String(101 + films.findIndex((f) => f.title === title))
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl4kAAAAASUVORK5CYII=',
    'base64',
  )
  await page.route('https://image.tmdb.org/**', (r) =>
    r.fulfill({ contentType: 'image/png', body: pixel }),
  )
  await page.route('https://api.themoviedb.org/3/**', (r) => {
    const u = new URL(r.request().url()),
      title = u.searchParams.get('query') ?? ''
    if (u.pathname.endsWith('search/movie'))
      return r.fulfill({
        json: {
          total_pages: 1,
          results: [
            {
              id: Number(idFor(title)),
              title,
              release_date: u.searchParams.get('primary_release_year') + '-01-01',
            },
          ],
        },
      })
    const id = Number(u.pathname.split('/').at(-1))
    return r.fulfill({
      json: {
        id,
        title: 'Fixture',
        runtime: 89,
        genres: [],
        credits: { cast: [], crew: [] },
        poster_path: '/fixture.png',
      },
    })
  })
  await go(page, 'Settings')
  await page.getByLabel('API read access token or v3 key').fill('test-session-only')
  await page.getByRole('button', { name: 'Use credential' }).click()
  await page.getByRole('button', { name: 'Test poster connection' }).click()
  await expect(page.getByText('TMDB accepted the credential and the poster loaded.')).toBeVisible()
  await go(page, 'Compare films')
  const posters = page.locator('.poster img')
  await expect(posters).toHaveCount(2)
  await expect
    .poll(() =>
      posters.evaluateAll((imgs) =>
        imgs.every((i) => i instanceof HTMLImageElement && i.naturalWidth > 0 && !i.hidden),
      ),
    )
    .toBe(true)
  const saved = await state(page)
  expect(saved.films.every((f) => f.tmdb === '')).toBe(true)
  expect(saved.votes).toEqual([])
  for (const f of saved.films) expect(f.elo).toBe(films.find((x) => x.id === f.id)!.elo)
  await page.reload()
  await expect(page.locator('.poster img')).toHaveCount(2)
  await go(page, 'Library')
  await expect(page.locator('.library-poster img')).toHaveCount(2)
})
