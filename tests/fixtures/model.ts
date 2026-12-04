import { newFilm } from '../../src/application/library'
import type { Vote } from '../../src/domain/types'
export const film = (id: string, r = 3) =>
  newFilm({ title: id, year: 2000, uri: '', tmdb: '', imdb: '', stars: r }, id)
export const event = (left: string, right: string, s = 1): Vote => ({
  left,
  right,
  s,
  w: 1,
  before: [1400, 1400],
  after: [1432, 1368],
  k: 64,
  session: 'synthetic',
  at: 1000,
})
export function seeded(seed: number) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}
