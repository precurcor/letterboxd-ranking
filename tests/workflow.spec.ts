import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { ZipWriter, Uint8ArrayWriter, TextReader } from '@zip.js/zip.js'
import { state } from './browser-state'
test('ZIP → compare → undo → reload → anchored estimate → changed CSV → restore → reimport', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Screening room' })).toBeVisible()
  await page.getByRole('link', { name: 'Import collection' }).click()
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
  for (const name of ['ratings', 'watched'])
    await zip.add(
      'export/' + name + '.csv',
      new TextReader(await readFile('tests/fixtures/' + name + '.csv', 'utf8')),
    )
  await page
    .getByLabel('Choose ZIP or CSV')
    .setInputFiles({
      name: 'fixture.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(await zip.close()),
    })
  await expect(page.getByText(/7 valid · 6 rated · 1 unrated/)).toBeVisible()
  await page.getByRole('button', { name: 'Confirm ratings import' }).click()
  await expect(page.getByRole('status')).toContainText('Collection imported')
  await page.getByRole('link', { name: 'Compare films', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Prefer left', exact: true })).toBeVisible()
  const before = await state(page)
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('button', { name: 'Undo comparison' })).toBeEnabled()
  await page.keyboard.press('u')
  await expect.poll(async () => (await state(page)).votes.length).toBe(0)
  expect((await state(page)).films).toEqual(before.films)
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Equal', exact: true })).toBeEnabled()
  await page.keyboard.press('e')
  await expect.poll(async () => (await state(page)).votes.length).toBe(1)
  const voted = await state(page)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Undo comparison' })).toBeEnabled()
  expect((await state(page)).films).toEqual(voted.films)
  await page.getByRole('button', { name: 'Skip', exact: true }).click()
  await page.getByRole('link', { name: 'Rate a movie', exact: true }).click()
  await page
    .getByLabel('From your library')
    .selectOption({ label: 'A Borrowed Moon 2022 · Unrated' })
  await page.getByRole('button', { name: 'Start estimate' }).click()
  await page.getByRole('button', { name: 'Prefer left', exact: true }).click()
  await expect(page.getByText(/1 distinct references/)).toBeVisible()
  await page.getByRole('button', { name: 'Accept rating' }).click()
  await expect(page.getByRole('status')).toContainText('Rating accepted')
  const accepted = await state(page)
  expect(accepted.films.filter((f) => f.baseline !== null)).toEqual(
    voted.films.filter((f) => f.baseline !== null),
  )
  expect(accepted.votes).toEqual(voted.votes)
  await page.getByRole('link', { name: 'Import / Export' }).click()
  const exported = page.waitForEvent('download')
  await page.getByRole('button', { name: /Export \d+ selected/ }).click()
  const csv = await readFile((await (await exported).path())!, 'utf8')
  expect(csv).toContain('LetterboxdURI,tmdbID,imdbID,Title,Year,Rating')
  expect(csv).toContain('A Borrowed Moon')
  expect(csv).not.toContain('WatchedDate')
  const backed = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup' }).click()
  const backupPath = (await (await backed).path())!
  await page.getByLabel('Choose ZIP or CSV').setInputFiles('tests/fixtures/ratings.csv')
  await page.getByRole('button', { name: 'Confirm ratings import' }).click()
  await expect.poll(async () => (await state(page)).votes.length).toBe(0)
  await page
    .getByLabel('Choose backup')
    .setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: await readFile(backupPath),
    })
  await page.getByRole('button', { name: 'Confirm backup restore' }).click()
  await expect(page.getByRole('status')).toContainText('Backup restored')
  expect(await state(page)).toEqual(accepted)
  expect(errors).toEqual([])
})
