# RASKOL Real Estate Admin Worker

**Status: foundation only — not deployed and not connected to the public site.**

This Worker is isolated from GitHub Pages and is intended to provide the server-side boundary for the real-estate editorial admin panel.

## Responsibilities

- Staff identities, roles, invitations, sessions, TOTP recovery and audit metadata live in D1.
- Editorial property records and images remain in the website Git repository.
- A GitHub App will be used server-side for narrowly scoped repository writes.
- The Worker must never mutate game-owned fields: owner, sale state, sale price, dimensions or game restrictions.
- No GitHub token, password, TOTP secret, invitation token or session secret may be shipped to the browser or committed to this repository.

## Current implementation

- `src/index.js`: strict-origin CORS handling and a D1 readiness endpoint at `GET /api/admin/v1/health`.
- `migrations/0001_initial.sql`: D1 tables for staff, invitations, hashed sessions, recovery codes and append-only audit events.
- `wrangler.example.jsonc`: deployment template; copy it to `wrangler.jsonc` only after creating the D1 database and replacing the database ID.

The Worker deliberately exposes no login, invitation, editor or GitHub-write routes yet. Those routes must not be added until password hashing, TOTP enrollment/verification, CSRF, session rotation, RBAC and request validation are implemented together.

## Required Cloudflare resources

1. A Worker named `raskol-real-estate-admin`.
2. A D1 database named `raskol-real-estate-admin`, bound as `DB`.
3. A custom HTTPS API hostname, preferably `api.raskolpro.play.ski` or another dedicated subdomain after DNS ownership is confirmed.
4. Secrets configured with Wrangler/Cloudflare secret storage, never in `vars` or source files:
   - `PASSWORD_PEPPER` (high-entropy secret, versioned for rotation).
   - `TOTP_ENCRYPTION_KEY` (encryption key for TOTP secrets at rest).
   - `SESSION_SIGNING_KEY` (only if the final session design requires signing in addition to opaque random tokens).
   - GitHub App credentials and installation identifiers, added only when repository-write integration is implemented.

Do not deploy the example configuration as-is. The database ID is intentionally a placeholder.

## Initial setup sequence

1. Create the D1 database in the correct Cloudflare account.
2. Copy this directory's `wrangler.example.jsonc` to `wrangler.jsonc`, set the real D1 database ID and exact public site origin.
3. Apply the migration to a non-production database first; inspect the schema and test rollback/recovery.
4. Configure the secrets through Cloudflare's secret interface.
5. Deploy to a staging Worker and verify the health endpoint.
6. Only after security tests pass, configure the production custom domain and connect the site.

GitHub Pages is hosted at `https://hayferdahmer.github.io/Raskol-Website/`; the browser Origin is `https://hayferdahmer.github.io`, not the full path.

## Security requirements for the next implementation stage

- Argon2id password hashing with a reviewed implementation and explicit memory/time parameters.
- Mandatory TOTP, encrypted TOTP seeds, one-time hashed recovery codes and enrollment confirmation.
- Invitation tokens stored only as hashes; short expiry and one-time consumption.
- Opaque high-entropy session cookies with `HttpOnly; Secure; SameSite=Strict`, rotation after authentication and privilege changes, server-side revocation and idle/absolute expiry.
- CSRF token validation on every state-changing request; CORS is not a CSRF defense.
- Server-side RBAC for every route; editors cannot publish or manage staff.
- Rate limiting for login, invite acceptance, TOTP and recovery-code attempts.
- Strict content type and body-size checks, schema validation and path allowlists.
- GitHub App installation tokens generated server-side with repository Contents write permission only.
- Optimistic concurrency using the current Git blob SHA; never silently overwrite a conflicting edit.
- Audit events for authentication, invitation, role changes, publishing and failed authorization. Never log passwords, tokens, TOTP values or recovery codes.

## Deployment and verification

No Cloudflare account resources have been created by this repository change. No Worker has been deployed, no D1 database has been provisioned, and no credentials have been configured. The health endpoint will return `503 not_ready` until a D1 binding is configured and reachable.
