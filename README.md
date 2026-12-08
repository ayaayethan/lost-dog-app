# Good Look — Lost Dog Recall Study

A responsive React study app with a Node/Express API, persistent SQLite storage, and a password-protected research dashboard. The ten supplied photos are served directly from `lost dog photos/`.

## Run locally

Requires Node 22.13 or later (Node 22.22 recommended).

```sh
npm ci
cp .env.example .env
```

Set a unique `ADMIN_PASSWORD` of at least 12 characters in `.env`, then:

```sh
npm run dev
```

Open http://localhost:5173 for the study and http://localhost:5173/admin for the dashboard. Vite proxies API and image requests to port 3001. The API intentionally refuses to start without an admin password. No password is shipped in the app.

To run the production build locally:

```sh
npm run build
npm start
```

Open http://localhost:3001. Do not set `NODE_ENV=production` for local HTTP testing; production cookies require HTTPS.

## Participant flow

1. Start an anonymous session; the server randomly samples three photos without replacement.
2. Each photo loads before its five-second timer starts. The timer pauses while the tab is hidden.
3. The photo disappears and a free-text description field appears. The study does not suggest traits to participants, to avoid priming their responses.
4. Next saves that description and advances. Finish saves the third description and shows a confirmation.

Every description is saved immediately when the participant continues. Retried submissions do not create duplicates. Reloading resumes the current round, or restores the completed screen. A photo whose server-side viewing period has elapsed stays hidden on reload. Unsubmitted text is not saved. A participant cookie lasts seven days; clearing cookies or starting another browser creates a new participant. Counts describe sessions, not verified unique people. The study is not designed to prevent deliberate replays or use of browser developer tools.

To leave the study, click **Back to landing page** above the round indicator or click the **good look.** logo. For an unfinished study, a confirmation modal explains that leaving resets the study. After completion, returning home skips the modal. Choose **Keep studying** (or press Escape) to stay in the current round. Choose **Reset and go back** to end the browser session and return home; the next start begins at dog 1 with three randomly selected photos. Submitted responses remain saved for the study team, while unsubmitted text is discarded. Reloading the landing page after a confirmed reset stays on the landing page.

## Admin dashboard

Visit `/admin` and enter `ADMIN_PASSWORD`.

- View total descriptions, contributing participants, and completed studies.
- Filter descriptions and summaries by dog photo.
- Browse all original responses, including responses from unfinished studies.
- See ranked trait lists for breed, color, coat length, size, and other features.
- Export the filtered responses to CSV. Formula-like values are escaped for spreadsheet safety.

Percentages use **all descriptions in the current photo filter** as the denominator. A trait is counted at most once per description. Multiple traits can occur in a description, so totals can exceed 100%. Traits are keyword-based participant impressions, not verified attributes or AI classifications. The dictionary and local negation handling live in `server/traits.js`; nuanced language, misspellings, and unlisted breeds can be missed. No text is sent to an external AI service. Original responses remain available for review. The app ships with no fabricated research data.

Admin sessions last eight hours and use HTTP-only, same-site cookies, with Secure enabled in production. Login attempts and participant creation are rate-limited. Admin API endpoints require authentication; hiding the dashboard is not the security mechanism. Participant identifiers displayed/exported are pseudonymous hashes, not session credentials.

## Deploy and host

The repository includes `render.yaml` for one Node web service with a **persistent disk**. It serves the React build, API, images, and SQLite database on the same origin. This configuration uses a paid service because the database must survive restarts and deployments. Check the current plan cost in the hosting dashboard before provisioning.

1. Push this repository, including `lost dog photos/`, to your GitHub account.
2. In Render, create a **Blueprint** and connect that repository. Render reads `render.yaml`.
3. Supply a strong, unique `ADMIN_PASSWORD` when prompted and review the service/disk cost.
4. Deploy. The public service URL serves the participant app; append `/admin` for the dashboard.
5. Submit a test study, verify it in the dashboard, and export your test data before recruiting participants.

Configuration:

| Variable | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Required server-only admin password, at least 12 characters |
| `DATABASE_PATH` | Defaults to `./data/responses.sqlite`; hosting blueprint uses `/var/data/responses.sqlite` |
| `PORT` | Defaults to 3001; host can set its own value |
| `NODE_ENV` | Set to `production` behind HTTPS |

Do not deploy the SQLite file onto an ephemeral filesystem or host just the static `dist` folder: both lose the intended shared storage behavior. This deployment runs as a single instance; for multiple instances, migrate to managed PostgreSQL and a shared rate-limit store. The proxy setting assumes one trusted reverse proxy, as on the supplied hosting configuration.

**Backups:** export CSV regularly and configure your host's persistent-disk backups. For a restorable database snapshot, use SQLite's backup mechanism (`VACUUM INTO` or the backup API) or stop the app before copying the database; do not copy a live WAL database file by itself. Do not commit `.env`, database files, or response exports. Decide an appropriate retention period for the study and remove data when it is no longer needed.

Hosting references: [Render Blueprint specification](https://render.com/docs/blueprint-spec), [persistent disks](https://render.com/docs/disks), [Node SQLite API](https://nodejs.org/docs/latest-v22.x/api/sqlite.html).

The app is prepared for deployment; no hosting account has been provisioned and no public URL is created by the local build.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Server tests exercise session creation, random selection without replacement, timing validation, empty input, retry safety, admin authentication, photo filtering, percentages, and cross-origin rejection. Browser tests run the entire three-photo study and admin review, plus check the mobile viewport. Browser tests create a disposable database in a temporary directory. Screenshots are written to `test-results/` (ignored by Git).
