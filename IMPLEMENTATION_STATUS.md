# Implementation status

**Phase 1 gate passed.** Chromium imported a synthetic nested ZIP, recorded a keyboard vote, undid it exactly, persisted a draw across reload, skipped, accepted an anchored estimate, downloaded a changed-only CSV, reimported a fresh baseline and restored the original backup. The test compares the reference film records and restored library to the saved state.

**Phase 2 implemented.** Eight desktop pages, three decision modes, seven matchmaking modes, filters, independent hints, bounds, reversible bell-curve preview, library statistics and history, session-only TMDB integration, and manual GitHub Pages deployment configuration. The rating engine has no storage, network, file-format or React dependencies.

| Check | Local result |
| --- | --- |
| npm ci | Passed using the lockfile |
| npm run typecheck | Passed |
| npm run lint | Passed |
| npm test | 34 unit/integration tests passed |
| npm run build | Production bundle generated. Rollup removed two nonfunctional annotations in Zod dependency comments. |
| npm run test:browser | Nine Chromium workflows passed against the production build at a repository subpath, including 1440, 1280 and 390 px widths. |

The collection update adds top navigation, a charcoal/slate palette and a paginated dashboard list/poster grid with saved captions. Both comparison cards and Settings can remove films. The persistent Letterboxd checklist supports review and local restoration. Fresh imports retain the checklist by default. Artwork lookup uses TMDB/IMDb identifiers and original, translated or alternative titles, with a per-film TMDB poster override.

An owner-authorized, isolated ZIP check also verified every imported URI and baseline rating, reload and exact undo. A second isolated browser run with external requests blocked verified dashboard pagination, removal, the retained Letterboxd link after reload and restoration using the supplied collection. Private film data and credentials are excluded from the repository.

The automated tests use fictional films and synthetic metadata responses. Coverage includes finite estimator results, lock/bound constraints, exact undo, competing writers, CSV splitting, corrupt inputs, failed storage writes, metadata errors, slider previews and deterministic normalisation.

## Remaining external checks

1. The owner can run the two- or three-film Letterboxd pilot in the README to verify default-rating overwrite and unchanged diary/review entries. Retain the original export.
2. Visible films can resolve a unique matching title and year among several TMDB results. Ambiguous identities require selection or an exact movie link. The cloud network blocked live TMDB requests before authentication. Settings includes a connection test for the API and poster CDN. Browser tests cover image decoding, caching and concurrent lookups with fixture responses.
3. The white-screen incident was traced to legacy Pages publishing the development source at the branch root. The Pages workflow builds dist and tests the resulting site again in Chromium after deployment. Live outcomes are recorded in GitHub Actions.

The collection changes are verified locally. Check the Pages workflow run and published entry asset before reporting a new release. Letterboxd CSV has no watched-status deletion operation. Owners can complete the removal checklist manually.

Dedicated iPhone gestures and official Letterboxd API sync are deferred per the specification.
