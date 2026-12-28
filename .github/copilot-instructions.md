# FixerCtrl Repository Instructions

## Repository overview

- This is a static GitHub Pages site, not a package-managed application. The public entry point is `fixerctrl-site.html`; the deploy workflow copies it to `_site/index.html`.
- `client-desk.js` contains the Client, Staff, Management, and Student portal; `client-desk.css` contains its shared and responsive styles.
- `client-desk-config.js` contains the public Supabase URL and publishable/anon key only. Never add service-role keys or server secrets to browser or static files.
- Supabase SQL migrations live in `supabase/migrations/`, ordered by timestamp. Edge Functions live in `supabase/functions/`, with deployment settings in `supabase/config.toml`.
- Deployment behavior and production expectations are documented in `README.md` and `supabase/SETUP.md`. Read those files before changing auth, RLS, payments, email, Storage, cron, or account deletion.

## Working conventions

- Preserve the existing vanilla HTML/CSS/JavaScript style. Do not introduce a framework or build system for a localized change.
- Keep browser logic in `client-desk.js`, presentation in `client-desk.css`, and public configuration in `client-desk-config.js`.
- Escape user and database-derived text before inserting it into HTML. Reuse existing `escapeHtml`, status, navigation, and role-guard patterns.
- Preserve role boundaries across the UI and backend. `customer`, `freelancer`, `owner`, `student`, and `deleted` have separate portal behavior.
- Student state and course progress must remain account-owned and server-backed when database-backed behavior is added. Do not treat browser `localStorage` or UI checks as authorization.
- Follow existing `var`/`function` patterns in `client-desk.js` unless the repository is intentionally converted to a module-based design.
- Keep public-facing copy, labels, and role names consistent with the existing portal. The database role `owner` is displayed as `Owner` or `Admin` according to the existing UI context.

## Supabase migrations

- Add new schema changes as timestamped `supabase/migrations/<YYYYMMDDHHMM>_<description>.sql` migrations; do not modify an applied migration.
- Apply migrations in chronological filename order. `202612280001_student_course_environment.sql` belongs after the existing 202611 and 20261227 migrations.
- Use `create table if not exists`, `drop policy if exists`/matching policy patterns, and idempotent `create or replace` functions when extending existing migration conventions.
- Enable RLS on user-owned and private tables. Test both `using` and `with check` policies, and revoke/grant only the operations the portal requires.
- Keep `security definer` functions narrow, set `search_path = public, pg_temp`, and explicitly revoke/grant function execution when required.
- Preserve tenant and role isolation: customers see only their own data, freelancers see only assigned projects and permitted files/messages, owners see management data, and students see published courses plus their own enrollment/progress.
- Owners must not be assigned through public signup metadata or a customer-controlled control. Student role assignment is server-controlled as in the existing profile trigger.
- Use `(select auth.uid())` and the existing `is_client_desk_owner()` helper for RLS checks rather than duplicating role checks in page-only code.
- Update [supabase/SETUP.md](../supabase/SETUP.md) when a migration changes deployment order or production setup.

## Frontend and content security

- The public pages deploy from `fixerctrl-site.html` and the workflow copies `client-desk.css`, `client-desk.js`, `client-desk-config.js`, and `assets/`.
- If `fixerctrl-site.html` includes an inline script or the inline CSP hash changes, update the matching CSP `script-src` SHA-256 value and verify the page.
- Keep the Supabase SDK pinned and use the existing integrity-hash process if its CDN URL changes. Supabase browser operations use the publishable key and must rely on RLS.
- Preserve responsive behavior, keyboard access, visible status messages, reduced-motion handling, and existing theme storage behavior.
- Do not log auth tokens, passwords, service-role secrets, provider credentials, or full private response bodies.

## Edge Functions

- Server-only secrets belong in Supabase Function secrets or an approved secret manager, never in static files or migrations.
- Preserve CORS/allowed-origin validation and verify signed-in users for functions with `verify_jwt = true`.
- Webhooks and schedulers must validate their own signatures or bearer secrets even when JWT verification is disabled.
- Use the service-role/admin helper only in server code and only for the operation the function authorizes.
- For payment changes, verified webhooks remain the source of truth. Keep exact amount/currency checks, idempotency behavior, duplicate event handling, and provider-reference validation.
- Update `supabase/config.toml` and `supabase/SETUP.md` when adding or changing function JWT, scheduler, secret, or deployment requirements.

## Validation

- Before finishing a frontend change, run `node --check client-desk.js`.
- Serve locally and request the deployed files:

  ```sh
  python3 -m http.server 4173
  curl -I http://localhost:4173/
  curl -I http://localhost:4173/client-desk.js
  ```

- Check the relevant UI at desktop and mobile widths, including dark/light themes and account roles affected by the change.
- For SQL changes, validate in a disposable PostgreSQL/Supabase environment before documenting them as applied. The Supabase CLI may not be available locally; do not claim a real Auth, Storage, RLS, or webhook test unless it was run.
- For migration changes, at minimum verify creation on a clean disposable database and upgrade from the preceding migration set. Test cross-user and cross-role access when RLS changes.
- For payment, auth, email, Storage, cron, or account-deletion changes, follow the production readiness checklist in `supabase/SETUP.md`; do not enable live providers or run destructive account operations against production.
- Verify the GitHub Pages workflow still copies every required static file.
- No repository test runner or package scripts are currently present. Do not add dependencies solely to validate a small static or SQL change.
