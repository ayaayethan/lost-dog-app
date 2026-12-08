# Good Look — Lost Dog Recall Study

A responsive React study app with a Node/Express API, PostgreSQL storage, and a password-protected research dashboard. The supplied photos live in `lost dog photos/`.

## Run locally

Requires Node 22.13 or later. PostgreSQL is now a separate service: use the local Docker option below or a hosted database such as Neon. `npm run dev` starts the frontend and API; it does not start PostgreSQL.

### Option A: local PostgreSQL with Docker

Start Docker Desktop, then:

```sh
npm ci
# On a fresh checkout only; keep your existing .env if you already have one.
cp .env.example .env
docker compose up -d --wait postgres
```

The included Compose file runs PostgreSQL 17 on **localhost:5433**, bound only to the local machine. Set a unique `ADMIN_PASSWORD` of at least 12 characters in `.env`. The database setting should be:

```dotenv
DATABASE_URL=postgresql://study:local-only-study-password@localhost:5433/dog_study
```

This database password is for local development only. Do not use it on a public database.

```sh
npm run dev
```

Open http://localhost:5173 for the study and http://localhost:5173/admin for the dashboard. Vite proxies API and image requests to port 3001. The API checks the database connection and creates its tables automatically at startup; a missing password, missing URL, or unavailable database produces a startup error.

Stop the app with Ctrl+C. Stop the database with `docker compose stop postgres`; its data remains in the named Docker volume `study-postgres`. Start it again with `docker compose up -d --wait postgres`. Deleting that volume deletes its data. The app no longer writes responses to `data/responses.sqlite`.

### Option B: hosted PostgreSQL (Neon, Supabase, or another provider)

Create a database and set `DATABASE_URL` in `.env` to its connection string. For Neon, choose a pooled connection string and keep its TLS parameters, such as `?sslmode=require`. Do not disable certificate verification in application code.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@YOUR-HOST/DATABASE?sslmode=require
```

Then run `npm run dev`. No local PostgreSQL installation or Docker container is needed for this option, but internet access is required. Use a separate development database or branch so local testing does not mix with real participant data.

For an existing PostgreSQL installation, create an empty database and use its connection URL instead. The database user needs permission to create the app's tables and indexes.

### Production build on your computer

```sh
npm run build
npm start
```

Open http://localhost:3001. Do not set `NODE_ENV=production` for local HTTP testing; production cookies require HTTPS. `npm run build` creates the React bundle and copies the photos into `dist/photos/` for static hosting.

## Import existing SQLite responses

Your old SQLite file is preserved. To copy its participants and trial responses into the PostgreSQL database selected by `.env`:

```sh
npm run db:import-sqlite
# Or choose a different source file:
npm run db:import-sqlite -- ./path/to/responses.sqlite
```

Stop any older SQLite-backed app before importing. The importer opens the source read-only and imports inside a PostgreSQL transaction. It preserves IDs, photo assignments, descriptions, and timestamps. Identical records are skipped on repeated imports; conflicting records cause a rollback, and existing records are never overwritten. Reimport before using the imported sessions: if a participant has progressed in PostgreSQL since the first import, the old SQLite rows can conflict. Admin login sessions and rate-limit counters are not copied. Never commit or upload response files to GitHub.

The importer uses Node's SQLite API only to read the legacy file. All live application requests use PostgreSQL.

## Participant flow

1. Click Start the study to open a short instructions modal. Choose Begin study when ready; only then does the server start a session and select three photos without replacement. Checking Don't show again saves a preference in this browser's localStorage and skips the modal on future starts (including after reloads). Cancel or Escape starts nothing and does not save a changed preference. If browser storage is unavailable, participation still works and the modal continues to appear.
2. Each photo loads before its five-second timer starts. The timer pauses while the tab is hidden.
3. The photo disappears and a free-text description field appears. The study does not suggest traits, to avoid priming responses.
4. Next saves that description and advances. Finish saves the third description and shows a confirmation.

Descriptions are saved when participants continue. Retried and concurrent submissions keep the first saved response. Reloading resumes the current round or restores the completed screen. A photo whose viewing period has elapsed stays hidden on reload. Unsubmitted text is not saved. Participant cookies last seven days; clearing cookies or starting another browser creates a new session. Counts describe sessions, not verified unique people. The study does not prevent deliberate replays or use of browser developer tools.

Click **Back to landing page** or the **good look.** logo to leave. An unfinished study requires confirmation. **Keep studying** (or Escape) keeps the current round; **Reset and go back** ends the browser session, so the next start begins at dog 1. Submitted responses remain saved; unsubmitted text is discarded. Completed studies return home without a modal.

## Admin dashboard

Visit `/admin` and enter `ADMIN_PASSWORD`.

- View totals for descriptions, contributing participants, and completed studies.
- Filter descriptions and summaries by dog photo.
- Browse original responses, including responses from unfinished studies. Click a response photo to open a larger image alongside that exact description, participant ID, round, and submission time. Close the modal with its close button or Escape.
- See an overall category breakdown below the summary cards, ranked by the percentage of descriptions mentioning breed, color, size, ears, tail, coat length, markings, or other features. Each description counts once per category, even if it mentions several colors or breeds. Descriptions from the same person each count separately, and descriptions with no recognized traits remain in the denominator. For example, 2 of 10 descriptions mentioning breed gives 20%, with “2 out of 10 descriptions” beneath it. Ear traits and tail traits have their own groups; spots, brindle, patches, and similar patterns appear under Markings. Remaining recognized traits, such as coat texture, collars, harnesses, eyes, and facial features, appear under Other features. Unknown prose is not automatically treated as a trait. The breakdown covers all dogs, independent of the filters below; the collapsible explanation includes these examples.
- See ranked individual trait lists for breed, color, size, ears, tail, coat length, markings, and other features, controlled by the photo and category filters.
- Export the filtered responses to CSV. Formula-like values are escaped for spreadsheet safety.
- **Clear all responses** opens a confirmation modal. Confirming permanently deletes descriptions for every dog, regardless of the photo filter, and resets participant study sessions. Admins remain signed in. Cancel or Escape leaves the data intact. Export a CSV before clearing if needed. This affects only the PostgreSQL database configured for that running app; it does not remove legacy SQLite files or backups.

Percentages use **all descriptions in the current photo filter** as the denominator. Each trait counts at most once per description. Descriptions can mention several traits, so totals may exceed 100%. Traits are keyword-based participant impressions, not verified attributes or AI classifications. Breed names and aliases live in `server/breeds.js`; other trait rules and category counting live in `server/traits.js`. Breed matching ignores capitalization, supports extra whitespace, hyphens, underscores, and joined words (for example, `englishCream` maps to English Cream Retriever), and prefers specific names over overlapping generic names. Basic local negation handling is included; nuanced language, misspellings, and unlisted breeds can be missed. No text is sent to an external AI service. Original responses remain available for review.

Admin sessions last eight hours, using HTTP-only, same-site cookies with Secure enabled in production. Participant/admin sessions and rate-limit counters are all stored in PostgreSQL, shared across API instances. The admin API requires authentication. Displayed/exported participant identifiers are pseudonymous hashes, not session credentials.

## Deploy to Vercel with Neon PostgreSQL

1. Push the code, `vercel.json`, and `lost dog photos/` to GitHub. Keep `.env` and `data/` private.
2. Import the repository into Vercel, using the **Vite** framework preset. The included `vercel.json` sets the build command, `dist` output, API function, photo bundle, and admin/API routes.
3. Create/connect a Neon PostgreSQL database through Vercel's Marketplace, or use another hosted PostgreSQL service.
4. In Vercel environment variables, set **DATABASE_URL** to the provider's pooled PostgreSQL URL and **ADMIN_PASSWORD** to a long, unique password. Keep the provider's TLS parameters. Set the deployment's Node version to **22.x**, and use `NODE_ENV=production` (normally supplied by Vercel).
5. Deploy. The first API request creates the schema automatically. Test `/api/health`, complete a study, then check `/admin` and CSV export. Redeploy once and verify responses remain.

`api/index.js` runs Express as a Vercel Function. `server/database.js` uses a small connection pool, and the Vercel entry point attaches the pool to Vercel's lifecycle. Transactions use dedicated connections and participant row locks so concurrent requests cannot overwrite responses. Database initialization is serialized across simultaneous cold starts. Use different database branches/URLs for production and preview deployments.

Vercel does not need a persistent disk for this version: responses live in the external PostgreSQL database. Photos are shipped as static assets. A new hosted database starts empty unless you explicitly import existing responses into it. Review both hosting and database provider pricing before provisioning. No hosting account or cloud database is created by the local build.

The optional `render.yaml` also works with hosted PostgreSQL, prompting for `DATABASE_URL` and `ADMIN_PASSWORD`; it no longer provisions a SQLite disk.

### Configuration

| Variable | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Required server-only admin password, at least 12 characters |
| `DATABASE_URL` | Required PostgreSQL connection URL; keep server-only, with TLS for hosted databases |
| `PORT` | Local Node API port, defaults to 3001 |
| `NODE_ENV` | `production` behind HTTPS; leave unset for local HTTP |
| `TEST_DATABASE_URL` | Optional dedicated test database URL; defaults to the local Docker database |

Do not prefix secrets with `VITE_`, which exposes values to the browser. The production proxy setting assumes one trusted reverse proxy. Plan regular PostgreSQL backups with the provider (or `pg_dump`), export CSV for analysis, and decide an appropriate retention period. Exported CSV is useful for analysis but is not a full database backup. Session-rate rows are renewed on access and expired rows are cleaned up at admin login.

References: [node-postgres connections](https://node-postgres.com/features/connecting), [transactions](https://node-postgres.com/features/transactions), [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app), [Vercel storage integrations](https://vercel.com/docs/marketplace-storage).

## Verify

Start the local Docker database first. Tests create unique temporary schemas and remove them after use; they do not clear the application's tables. An optional `TEST_DATABASE_URL` can target a dedicated database instead (the user needs schema creation permission). Tests deliberately do not read `DATABASE_URL` from `.env`.

```sh
docker compose up -d --wait postgres
npm test
npx playwright install chromium
npm run test:browser
```

Server tests cover timing, unique photos, validation, retries, reset behavior, authentication, filtering, percentages, proxy behavior, concurrent API instances, PostgreSQL persistence, shared rate limits, and legacy import safety. Browser tests exercise the three-photo study, admin review, mobile layout, and reset confirmation. They use an isolated PostgreSQL schema, which is deleted when the test server exits. Screenshots are written to `test-results/` (ignored by Git).
