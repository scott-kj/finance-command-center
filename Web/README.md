# Finance Command Center web beta

A Thai/English web app for invited users, with Google sign-in, cloud saving, overview, cash flow, balance sheet, editing and Excel/JSON import/export. The beta is intended to be free to users. It targets $0 initial infrastructure cost at small scale, subject to provider limits; it makes no promise of permanent free hosting, uninterrupted availability or managed recovery.

Deployment requires the configuration and live checks below. A successful build or public landing page alone does not establish that accounts and cloud saving are ready.

## Architecture

| Component | Responsibility |
| --- | --- |
| `Web/` | Next.js static export; React UI, Google OAuth through Supabase, in-memory drafts and browser workbook parsing |
| `packages/finance-core/` | Shared desktop/web calculations, canonical validation, nine-sheet workbook codec and versioned JSON backups |
| `supabase/` | Auth, invitation checks, owner-scoped database reads, validated saves and account deletion |
| Cloudflare Pages | Serves the static files in `Web/out`; no desktop API or database is deployed here |

Each account owns one versioned JSONB workspace. Saving validates the whole document and checks the expected revision in one database transaction. A stale revision produces a conflict for the user to review. Import first produces a preview, then replaces the draft; cloud data changes only after an explicit save. There is no automatic merge of competing edits.

All eight record collections plus profile assumptions are retained even though specialist desktop pages are deferred. Property market values and rent schedules, liability rows and investment asset reconciliation affect core totals. See the [shared engine's data semantics](../packages/finance-core/README.md) before changing calculations.

## Local setup

Use Node.js 22.13 or newer in the Node 22 line and npm 10 or newer. Run these commands from the **repository root**:

```powershell
npm ci
Copy-Item Web/.env.example Web/.env.local
```

Fill `Web/.env.local` with the project's public settings:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
```

These values are included in the browser bundle. Keep Google client secrets, database passwords, backup passphrases and Supabase service-role keys out of this file and every `NEXT_PUBLIC_` variable. The local file is ignored by Git. Without Supabase configuration, the sample-data demo remains available but cloud sign-in does not.

```powershell
npm run dev:web
```

Open `http://127.0.0.1:3000`. For authenticated development, authorize that exact origin and redirect URL in the backend configuration. Restart development after changing environment values. Production environment changes require a new build.

## Build and deploy

```powershell
npm run typecheck
npm run typecheck:backend
npm test
npm run test:backend
npm run test:tools
npm run package:functions
npm run build:web
```

`npm test` includes the shared financial/workbook tests and Web editor/auth-action tests. Database pgTAP tests, advisors and recovery verification are described in the [backend runbook](../supabase/README.md). The existing desktop tests remain separate under `Dev/`.

For a Cloudflare Pages Git deployment, use the static-export preset and override its settings for this workspace:

| Setting | Value |
| --- | --- |
| Root directory | Repository root, not `Web` |
| Build command | `npm run build:web` |
| Build output directory | `Web/out` |
| Node version | Node 22 |
| Build environment | Both `NEXT_PUBLIC_SUPABASE_*` values above |
| Production branch | The branch approved for release |

Install dependencies from the root lockfile. The build already uses `output: 'export'`; it needs no Next.js server or `next-on-pages` adapter. Cloudflare documents this hosting mode in its [static Next.js deployment guide](https://developers.cloudflare.com/pages/framework-guides/nextjs/deploy-a-static-nextjs-site/).

Configure production and preview environments deliberately. Preview deployments must not gain access through wildcard OAuth redirects or wildcard CORS origins. An approved fixed preview origin can be configured separately; other previews can use the demo.

## Required launch checks

Keep onboarding closed until an operator completes and records these checks for the actual hosted environment:

1. Apply the backend migrations, run database tests and review advisors. Bundle and deploy `workspace-save` and `account-delete` with JWT verification enabled. Follow the [backend deployment instructions](../supabase/README.md#deployment).
2. Configure Google's consent audience and test users, where applicable, with the standard identity scopes (`openid`, email and profile). Store the OAuth credentials in Supabase. Register the app origin and exact Supabase Auth callback URL in Google. In Supabase, set the final site URL and exact app redirect URL, including the trailing `/` used by this frontend. Enable only Google sign-in and the prescribed session settings. See [Supabase's Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).
3. Enable the Before User Created hook at `pg-functions://postgres/private/before_user_created` before allowing registration. Add invited accounts only through the private operator workflow. Verify an uninvited Google account is rejected. The [hook controls account creation](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook); the app also checks invitation and active-session status for data access.
4. Set `ALLOWED_ORIGINS` for Edge Functions to the exact approved browser origins. Confirm the built public URL/key target the intended Supabase project and that no privileged credentials are present in static assets.
5. Using synthetic financial data, complete a real Google sign-in, save, reload and second-browser load. Verify two accounts cannot read or overwrite each other's workspace, simultaneous edits show a conflict, imports and exports retain totals, sign-out clears data, and deleting a disposable test account removes its live workspace. Verify blocked origins and revoked invitations cannot save.
6. Complete an encrypted backup/restore drill into an empty recovery project, verify restored counts and totals, and retain a private recovery record. Establish the weekly backup procedure before accepting financial data.

Automated tests cover these mechanisms but do not replace the live OAuth, browser and recovery checks. Do not publish real emails, tokens, financial records or backup files in commits, issues or test reports.

## Privacy, data and beta limits

Supabase stores the Google account identity and the financial inputs users explicitly save. Database access is scoped to each owner; service administrators can access data through administrative systems. This is not end-to-end encryption. The browser keeps the login session and language preference. Unsaved financial drafts live in tab memory and can be lost on refresh or close.

Workbook parsing happens in a browser worker. The original file is not uploaded. Export downloads the current draft, including unsaved changes. Excel export retains the nine supported sheets; macros, extra worksheets and unknown columns are not retained. Extra worksheets produce a preview warning. JSON backups preserve validated fields and include a schema version. Both user export formats contain readable financial data and should be stored privately.

| Limit | Beta behavior |
| --- | --- |
| Workspace | 1 MiB of serialized financial data and 10,000 total records; database JSONB size is also checked |
| Import file | 5 MiB in the web UI; JSON restores additionally enforce the backup format's 2 MiB cap |
| Excel parsing | 500,000 expanded cells and a 30-second worker timeout |
| Cloud saves | 30 attempts per user per minute; conflicts require explicit review |
| Prices and accounts | Manual inputs; no bank connection or live market feed |
| Recovery | User exports plus the operator's tested backup procedure; no availability or recovery guarantee |

Cash flow is a reference-month schedule under the engine's rules. Property loan details also need a liability entry to reduce net worth. Holdings can update matching asset values only through the reviewable reconciliation action. Review records and assumptions before relying on figures.

Account deletion removes the live account and workspace; retained provider or operator backups follow their retention procedure. See the in-app privacy notice, [backend operations](../supabase/README.md#operations) and [security policy](../SECURITY.md).
