import { validateLibrary } from './backup'
import { empty, type Library } from '../domain/types'
export interface Stored {
  revision: number
  library: Library
}
function open(name: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('library')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(Error('Close the other application tab, then reload.'))
  })
}
export async function read(name = 'letterboxed-tinder'): Promise<Stored> {
  const db = await open(name)
  try {
    return await new Promise<Stored>((resolve, reject) => {
      const request = db.transaction('library').objectStore('library').get('state')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        try {
          const data = request.result
          if (data === undefined) {
            resolve({ revision: 0, library: empty() })
            return
          }
          if (!Number.isSafeInteger(data.revision) || data.revision < 1)
            throw Error('Invalid storage revision. Your saved data has been preserved.')
          resolve({ revision: data.revision, library: validateLibrary(data.library) })
        } catch (e) {
          reject(e)
        }
      }
    })
  } finally {
    db.close()
  }
}
export async function write(
  previous: number,
  library: Library,
  name = 'letterboxed-tinder',
): Promise<Stored> {
  const db = await open(name)
  try {
    return await new Promise<Stored>((resolve, reject) => {
      const tx = db.transaction('library', 'readwrite'),
        store = tx.objectStore('library')
      const next = { revision: previous + 1, library }
      let problem: Error | null = null
      tx.oncomplete = () => resolve(next)
      tx.onabort = () => reject(problem ?? tx.error ?? Error('Storage write aborted.'))
      tx.onerror = () => {
        problem = tx.error
      }
      const request = store.get('state')
      request.onsuccess = () => {
        if ((request.result?.revision ?? 0) !== previous) {
          problem = Error('Another tab changed this library. Reload to use its latest revision.')
          tx.abort()
          return
        }
        try {
          store.put(next, 'state')
        } catch (e) {
          problem = e as Error
          tx.abort()
        }
      }
    })
  } finally {
    db.close()
  }
}
