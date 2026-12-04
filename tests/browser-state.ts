import type { Page } from '@playwright/test'
import type { Library } from '../src/domain/types'
export async function state(page: Page): Promise<Library> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('letterboxed-tinder', 1)
        req.onsuccess = () => {
          const db = req.result
          const r = db.transaction('library').objectStore('library').get('state')
          r.onsuccess = () => {
            resolve(r.result.library)
            db.close()
          }
          r.onerror = () => reject(r.error)
        }
      }),
  )
}
