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
export interface MetadataProvider {
  search(
    title: string,
    year: number | null,
  ): Promise<{ matches: (Identity & { poster: string })[]; complete: boolean }>
  details(id: string): Promise<Metadata>
}
