import type { Identity, Metadata, RatingRow } from '../domain/types'
export interface ImportPreview {
  rows: RatingRow[]
  watchedOnly: boolean
  skipped: number
  conflicts: number
  duplicates: number
  issues: string[]
}
export interface RatingImportSource {
  read(file: File): Promise<ImportPreview>
}
export interface RatingExportTarget {
  encode(rows: RatingRow[]): string[]
}
export type MovieMatch = Identity & { poster: string; originalTitle: string }
export interface MetadataProvider {
  search(title: string, year: number | null): Promise<{ matches: MovieMatch[]; complete: boolean }>
  alternativeTitles(id: string): Promise<string[]>
  findImdb(id: string): Promise<MovieMatch | null>
  details(id: string): Promise<Metadata>
}
