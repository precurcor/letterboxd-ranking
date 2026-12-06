# Letterboxed Tinder

A free, unofficial desktop companion for refining personal Letterboxd ratings. Compare two films at a time, estimate a rating for a new watch against fixed reference films, then review the half-star changes you want to take back to Letterboxd.

## Run locally

Use Node.js 24 LTS and npm. From the repository root, run the following commands and open the local URL printed by Vite.

```sh
npm ci
npm run dev
```

No account, API key or backend is required. For a production build, run `npm run build` and then `npm run preview`. Use the same browser profile and origin, including the port, to reopen a library. Save a backup to move between localhost and Pages.

## First session

1. Keep your original Letterboxd export ZIP somewhere safe. In **Import / Export**, choose the ZIP or a ratings CSV, inspect the preview and explicitly confirm. A fresh ratings import replaces the baseline, edits, locks, filters, history, draft and undo. Settings and matching metadata are retained. A standalone watched CSV adds missing unrated films.
2. Open **Compare films**. Prefer one film, choose Equal, or Skip. Use Settings for input mode, matchmaking, hints, future K and optional bounds. Filters apply to both films. Library lets you search, sort, edit, lock and exclude individual films.
3. In **Rate a movie**, select an unrated watch, enter a title/year or add an exact identifier. Compare against frozen anchors, inspect the suggested rating and evidence range, then accept or override. Existing rated films require explicit re-estimation. With no anchors, choose a rating manually.
4. Review changes in **Import / Export**. Select the rows you want, check the identities, then download the CSV. Your imported baseline only changes on a confirmed fresh ratings import.
5. Save a JSON backup regularly. It includes precise scores, the baseline, settings, events, unfinished estimates, metadata and the last 20 undo records. Restore shows a confirmation before replacing the library. Keep the JSON private.

To try the workflow with fictional films, import [the synthetic ratings CSV](tests/fixtures/ratings.csv), then [the watched CSV](tests/fixtures/watched.csv).

## Controls and scoring

| Action | Desktop shortcut |
| --- | --- |
| Prefer left / right | Left / Right arrow |
| Strongly prefer, in five-button mode | Shift + Left / Right |
| Equal | Down arrow or E |
| Skip | S |
| Undo latest committed action in Compare | U or Ctrl/Cmd + Z |
| Slider | Focus the range and use arrows. Enter confirms. |

Shortcuts respect text entry and native controls. Clicking a poster selects a film in three-button mode. The information button opens film details without voting. Original ratings, current stars, Elo and projected deltas can be shown independently. Hints start hidden.

- Imported stars seed Elo at `800 + 200 × stars`. Each vote updates precise scores with `K × weight × (outcome − expected)`. K defaults to 64. Strong choices double an ordinary update before locks or bounds. A draw contributes evidence and brings unequal scores closer. Skipping only rotates the pair.
- The slider midpoint is a draw. Halfway toward either end means an ordinary preference. Its endpoints mean strong preferences. Weak evidence for a favourite can lower its score. Dragging previews the choice until you confirm.
- Locks freeze scores. One locked film can serve as an anchor. Exclusion independently removes a film from regular matchmaking. Changed excluded or locked films can still be exported. Enabling hard bounds previews affected unlocked films, and a conflicting lock must be resolved first.
- New-film estimation fits a regularised Bradley–Terry model to fixed anchors with a 400-Elo prior standard deviation. Its evidence range is approximate. Acceptance keeps the precise fitted score when the chosen half-star agrees. Library comparisons and estimation evidence are counted separately.
- **Normalisation** previews imported, current, requested and achieved histograms. Set a peak and spread, inspect movements, lock conflicts and split ties, then confirm. Enabling the same fixed target again preserves the result. Reopening an automatic preview can recalculate spread from the reshaped library. Undo restores the exact pre-operation scores.
- **Statistics** shows coverage, distinct opponents, session totals, score movement, ranked films and film histories. The uncertainty indicator describes information from recorded comparisons. Repeated comparisons with a single opponent give limited coverage.

## Browsing and removing films

On the Dashboard, choose **List** or **Grid**. The **Show** menu switches between comparison count, current stars and the signed change from the imported half-star rating. Search covers the entire collection. Larger collections have 48 films per page. Both display preferences survive reload.

Film removal is off by default. To use it, enable **Settings → Comparison controls → Show “Remove from ratings” on comparison cards**. Then choose **Remove from ratings** under either comparison poster. This immediately removes it from the local collection, regular matchups, estimator references and rating exports. Comparisons already recorded stay in history. Undo the action in Compare, or choose **Restore locally** in the Import / Export checklist to recover the precise rating. Unlock a locked film in Library first.

**To clear the film on Letterboxd**, open its link in **Import / Export → Letterboxd removal checklist**, clear the star rating, then clear Watched. Review any diary entries separately and tick the local checklist when finished. Letterboxd’s importer marks films watched and has no deletion field. A CSV cannot perform these steps. A fresh ratings import keeps your removal checklist by default. Its preview lets you clear the checklist explicitly. [Official import guide](https://letterboxd.com/about/importing-data/)

## Import and export limits

The ZIP reader looks for ratings.csv and optionally watched.csv, including nested paths. It skips unrelated files. Input limits are 25 MB per file, 100 MB expanded per archive, 10,000 archive entries and 50,000 CSV rows. Titles may contain Unicode, commas, quotes and newlines. Import reports skipped rows and blocks conflicting identities. Review title/year matching, particularly for remakes. Shortened Letterboxd links remain opaque.

Export includes only selected new ratings or changed **projected half-star** ratings. Downloading a file leaves every precise score and baseline intact. The adapter writes UTF-8 CSV, split at complete rows into files of at most 1,000,000 bytes. Its complete header is

```csv
LetterboxdURI,tmdbID,imdbID,Title,Year,Rating
```

Spreadsheet-sensitive title-only rows need an exact identifier before export. On exact-ID rows, a risky title is omitted. Treat downloaded CSVs as data. No dates, diary, rewatch, tags or review fields are exported.

### Owner pilot before a real import

**Rating-only overwrite of an existing default Letterboxd rating is unverified.** Letterboxd marks imported films watched and provides no undo after confirmation. Its importer shows a match preview. [Official import format and notes](https://letterboxd.com/about/importing-data/)

1. Back up the account with a fresh Letterboxd export. Record the default ratings and existing diary/review details of two or three already-rated films. [Export account data](https://letterboxd.com/data/export/)
2. Change just those ratings locally. In the export review, select only the pilot rows and verify the IDs, titles, years, proposed ratings and absence of diary fields.
3. Open the Letterboxd importer yourself. Inspect every match and avoid diary creation. Proceed only if the summary matches the intended changes. [Letterboxd Import](https://letterboxd.com/import/)
4. Verify the films’ default ratings and check that old diary and review entries remain intact. Restore the original ratings and verify again. If overwrite fails, stop the bulk import and use the changed-rating table and film links for manual updates.

## Optional TMDB metadata

Obtain a personal API read access token in your TMDB account and enter it in Settings. A v3 API key also works. Credentials stay in this tab’s memory and clear on reload. They are excluded from backups. Bearer tokens travel in the authorization header. Legacy v3 keys use TMDB’s documented query parameter. [TMDB authentication](https://developer.themoviedb.org/docs/authentication-application)

Visible dashboard films, library rows and comparison cards automatically load posters without a key or extension. The app sends the title to the public Cinemeta catalogue and uses the first poster after ranking by title and release year. For a missing film or a series-prefixed episode it also checks TVmaze and the series catalogue. Episodes can display their parent series artwork. These lookups never change the film’s identity or rating. [TVmaze](https://www.tvmaze.com/api) · [Stremio catalog API](https://github.com/Stremio/stremio-addon-sdk)

With optional TMDB metadata enabled, cached TMDB artwork takes priority. The lookup uses a TMDB or IMDb ID when available. Otherwise it checks release year and title, including original and alternative titles. It retries a broader search for missing titles and uses the first ranked artwork result automatically. Automatic artwork choices preserve the CSV identifiers. Film titles, years or IDs go to TMDB and the images load from its CDN. Use **Settings → Test poster connection** to check both with a public film.

For a missing or incorrect poster, enable TMDB, then choose **Set exact poster** under a comparison card or inside the film’s Library details. Open the original Letterboxd film link, follow its TMDB link and paste that movie URL or numeric ID. The correction applies to the artwork and survives reloads and backups. Letterboxd sources its film posters from TMDB. The app uses the exported Letterboxd link for identification and opens it only when you click. [Letterboxd film data](https://letterboxd.com/about/film-data/) · [TMDB lookup methods](https://developer.themoviedb.org/docs/finding-data)

Re-enter the session credential after a reload to fetch additional films. Saved metadata and poster URLs persist in IndexedDB. Offline image availability depends on the browser cache. Missing credentials or posters leave all rating controls available.

This product uses the TMDB API but is not endorsed or certified by TMDB. The application is independent, unofficial and non-commercial. [TMDB attribution](https://developer.themoviedb.org/docs/faq)

## Privacy and persistence

User files, scores and comparison history stay in the browser. There is no analytics, account sync, scraping or Letterboxd API client. Browser cleanup and private browsing can remove the library. Storage writes commit atomically, including score changes, events and undo. A stale tab is asked to reload before it can overwrite a newer revision. If a write fails, the previous committed state is kept.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The browser suite builds and serves the production bundle under a repository subpath, imports synthetic fixtures and tests IndexedDB persistence, undo, export, restore and the desktop controls. It uses a system Chromium at /usr/bin/chromium when available, or the Playwright browser. Set CHROMIUM_PATH for a different local executable. TMDB tests use synthetic responses.

## GitHub Pages

**If Pages shows a white screen**, check the publishing source first. Serving the repository branch root exposes the development HTML, which references /src/main.tsx. A working Pages deployment serves the compiled dist/index.html and its JavaScript assets. Switching the source alone still requires a workflow run.

The workflow runs checks on pushes and pull requests. To deploy when ready, choose **Settings → Pages → Build and deployment → GitHub Actions**. From **Actions → Check desktop app and deploy Pages**, select **Run workflow** on the default branch. On success the deployment job reports the Pages URL. Running the app locally does not deploy it. Relative asset paths and hash navigation support project sites and refreshed deep links. [Vite deployment guide](https://vite.dev/guide/static-deploy.html) · [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

## Code map

- `src/domain/` contains the independent Elo, anchored estimator, identity, matchmaking, normalisation and statistics functions.
- `src/application/` contains the library transitions, undo boundaries and typed import/export/metadata capabilities.
- `src/adapters/` contains CSV/ZIP, backup validation, IndexedDB and TMDB. A future approved ratings adapter can consume the same rating DTOs.
- `src/ui/` contains the eight desktop destinations and original visual assets are in `public/`.

The [implementation status](IMPLEMENTATION_STATUS.md) records executed checks and remaining external verification.
