# COA Forms Portal · COA forms with Supabase

Edit, calculate, print and save Purchase Orders (Appendix 61), Purchase Requests (Appendix 60) and Disbursement Vouchers (Appendix 32). The main site is static HTML, CSS and JavaScript. It uses Supabase Auth and PostgreSQL directly from the browser.

## Run the app

Use Node.js 22 and npm in the repository directory.

```sh
npm ci
npm run build
```

Open `dist/index.html` in Chrome or serve the `dist` directory with a static web server. GitHub Pages builds and deploys this directory on pushes to main. The old PHP API, MySQL scripts and separate Apps Script snapshot remain in the repository for reference and are excluded from the site.

## Connect a new project

1. [Create a Supabase project](https://supabase.com/dashboard/new). Keep its database password private.
2. In **SQL Editor → New query**, run [the records migration](supabase/migrations/202612130001_form_records.sql) once, then [the workspace migration](supabase/migrations/202612130002_workspaces.sql). Keep the Data API enabled for the public schema.
3. In **Authentication → Users → Add user**, create a confirmed email and password login for each person. Disable public sign-ups in Supabase Auth if access should be invitation-only.
4. Configure [js/config.js](js/config.js) with your project's URL and publishable key before building. Sign in with your Supabase Auth user on the first screen.
5. Open a form, fill it in and choose **Save to DB → Save as New**. Reload and open **Records** to verify the saved form. Select the **Supabase** badge to sign out.

The project URL and [publishable key](https://supabase.com/docs/guides/getting-started/api-keys) are public. Never include a database password, secret or service-role key in browser files.

## Data and backups

- The app requires a verified Supabase login. Only the Auth session is kept in tab storage. The database enforces private access with [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).
- The app autosaves working forms, links, lock states, paper settings and auto-calculation preferences to `form_workspaces`. Wait for **Draft saved** before closing the tab. Click **Unsaved · Retry** if a write fails. If another device changed your draft, export your edits before reloading.
- **Save to DB** and **Update** publish deliberate changes to your own saved records in `form_records`. Editing a draft leaves the last saved record intact. Drafts from previous local-only versions are not uploaded automatically.
- Search runs on your account's records, refreshed on page load and when you open Records. Recently Deleted allows restoration or permanent deletion. Sample records are never automatically uploaded.
- **Dashboard → Export** creates a JSON backup of the active records and working forms. Protect backup files as sensitive data. Review the backup before importing, especially local sample records.
- To transfer records, export a dashboard backup from the previous app, sign in to the new app and use **Import**. A JSON array of MySQL `form_records` rows with `form_data` is also accepted when signed in. Import skips unsupported forms, deleted rows and repeated form/label pairs. It assigns new IDs and timestamps. Verify counts and totals before retiring the original database.

## Tests

Run `npm test` with Chrome installed. Set `BROWSER_CHANNEL=msedge` for Microsoft Edge. The browser tests use the bundled Supabase SDK with simulated HTTP responses. The database test runs the migration in PGlite with test roles and a simulated Supabase user identity. Neither test needs a live project.
