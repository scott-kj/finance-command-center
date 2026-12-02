# Finance Command Center beta backend

The browser may read its own `finance_workspaces` record. It cannot modify the
table or execute the save RPC. The `workspace-save` Edge Function verifies the
Supabase user token, verifies the active session and invitation, validates the
shared `@finance/core/validation` schema, then calls a service-only transaction.
Financial calculations run in the browser; only whitelisted raw inputs are saved.

## Deployment

1. Apply the CLI-generated migrations in order and run the database tests below.
2. Configure Auth with **Google only**, email/phone/anonymous sign-in disabled,
   JWT lifetime 900 seconds, and refresh-token rotation enabled.
3. Configure Before User Created as
   `pg-functions://postgres/private/before_user_created`. Keep registration
   closed until the hook is enabled. The hook accepts only an active, normalized
   Google email in `private.beta_allowlist`.
4. Set the exact site URL and OAuth callback URL in Supabase and Google; do not
   use wildcard redirect URLs. The frontend uses the ordinary Supabase
   publishable key; no browser build may receive a service-role key.
5. Set `ALLOWED_ORIGINS` to comma-separated exact browser origins, or update
   the public list in `functions/_shared/deployment.ts`. An unconfigured origin
   fails closed. An environment value, including an empty one, overrides the list.
6. Run `npm run package:functions`. Deploy the generated
   `functions/_bundled/workspace-save/index.ts` and
   `functions/_bundled/account-delete/index.ts`, with JWT verification enabled.
   These bundles include the shared validator and pin runtime imports to
   Supabase JS 2.120.0 and Zod 4.6.7.
   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are server environment values.

The checked-in CLI config configures the local project; it does not automatically
change hosted Auth settings. Google OAuth credentials are configured in the
provider dashboard and are never committed.

## Browser contract

`supabase.rpc('beta_access')` returns `{ allowed: boolean }` for the current
signed-in user. It discloses no other invitation. An empty workspace is different
from denied access: check this first.

Read with:

```ts
supabase.from('finance_workspaces')
  .select('schema_version,revision,data,updated_at').maybeSingle()
```

No row means that an authorized user has not saved yet; its expected revision is
zero. The database checks ownership, invitation, existing Google identity and
`auth.sessions` on every read. Unexpired tokens from revoked/deleted sessions
cannot keep reading financial data.

Invoke `workspace-save` with:

```ts
{ schema_version: 1, expected_revision: number, data: WorkspaceData }
```

Success is `{ success: true, data: { schema_version: 1, revision, data,
updated_at } }`. The server derives the owner from the verified token. Extra
envelope fields, including `user_id`, are rejected. Shared validation discards
desktop-only fields such as PIN hashes, workbook paths and caches.

Failures are `{ success: false, error: { code, message } }`:

| Code | HTTP | Client behavior |
| --- | --- | --- |
| UNAUTHORIZED | 401 | Preserve draft; sign in again. |
| FORBIDDEN | 403 | Show beta-access information; do not retry writes. |
| VALIDATION_ERROR | 422 | Keep draft and show local validation details. |
| PAYLOAD_TOO_LARGE | 413 | Keep draft and offer download/export. |
| CONFLICT | 409 | Refetch cloud data and offer explicit review; never auto-overwrite. |
| RATE_LIMITED | 429 | Keep draft; retry after `Retry-After: 60`. |
| UNAVAILABLE | 503 | Keep draft and offer retry/export. |

A conflict also contains `data: { current_revision }`, without a financial
document. No expected-revision bypass exists. All import collections are one
transaction. Each workspace is capped at 1 MiB of UTF-8 JSON (the database also
bounds its JSONB text form), and each user is limited to 30 save attempts per
minute. No server logs include submitted financial data or raw database errors.

Invoke `account-delete` with `{ confirmation: 'DELETE' }`. It requires a valid
own session but permits a revoked beta member to delete their account. Sessions
are revoked before the Auth identity is hard-deleted; database cascades remove
the workspace and rate record, and a trigger removes the invitation. A deletion
error after session revocation can be retried after a new Google sign-in. Success
is `{ success: true, data: { deleted: true } }`. Clear the deleted account's
browser state only. Do not automatically sign out the singleton client: another
account may have signed in while deletion was in flight.

## Operations

Manage invitations only through the owner-operated database console. Insert
`lower(trim(email))` with `active=true` to invite; update `active=false` to revoke.
Do not put real invitation emails into migrations, seeds, public issues or logs.
Share the service URL directly; this app does not send invitation emails.

Supabase Free can pause for inactivity and lacks the paid managed-backup
guarantee. Before beta onboarding, run and verify a database backup/restore using
`scripts/finance-backup.mjs` and the owner's private backup procedure. Back up financial records, identity mapping,
invitations and migrations; retain encrypted copies outside the public repository.
Repeat at least weekly during beta. User JSON/workbook exports are an additional
recovery path, not an operator backup of all accounts.

## Verification

```powershell
npm run test:backend
npx tsc --noEmit -p supabase/tsconfig.json
npm run package:functions
```

For a local Supabase database, discover the installed CLI's test commands with
`supabase test --help` and `supabase test db --help`, then run
`supabase test db supabase/tests/database/finance_workspace.test.sql`.
The pgTAP script creates synthetic accounts inside a transaction and rolls back
everything, including extension changes. It verifies ownership, write bypasses,
stale revisions, session/invitation revocation, signup hooks, size limits and
account-deletion cascades. Run database advisors after applying migrations.

The endpoint unit tests exercise shared validation, ownership derivation,
safe failures, CORS, request size, save conflicts, rate errors and deletion order.
They do not substitute for an actual Google sign-in and cross-device smoke test.
