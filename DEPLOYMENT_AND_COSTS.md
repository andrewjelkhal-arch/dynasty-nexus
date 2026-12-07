# Deployment and costs

**Publication update:** The owner subsequently authorized the full repository to become public. The dashboard now opens without sign-in for league facts and calculations. Member accounts, administrative actions and saved scenarios remain protected. Hosting is still local; older private-delivery descriptions below are historical. The optional anonymous gateway is separate from the public GitHub reference. See reports/DELIVERY_DECISIONS.md.


## Confirmed delivery choice

The user selected **local app and private GitHub for now**, and separately approved the anonymous public subset for a future hosted reference. Hosting is deliberately deferred, not a pending request to deploy. See `reports/DELIVERY_DECISIONS.md`. No new paid resources will be activated.

## Working local system

Node 24+, `npm ci`, `npm run sync`, `npm run admin`, `npm run build`, `npm start`. Bind defaults to loopback at http://127.0.0.1:4173. Credentials are in the ignored private `data/bootstrap-admin.txt`. SQLite persists auth, invitations, private scenarios and normalized league records. Source snapshots/archives live in `data/`; do not publish that directory as static content.

## Netlify deployment package

`netlify.toml`, `netlify/server/index.ts` and the committed PostgreSQL migration prepare a Vite frontend plus authenticated Express backend on Netlify Server. Only `dist/` is public static output. The server bundles snapshot/source files privately. Netlify Database persists account/scenario state across instance replacement. The app refuses to start on Netlify without durable DB configuration. Local PostgreSQL adapter integration is tested. The cloud service itself is **not yet deployed or verified**.

Required final authorizations/configuration:

1. Netlify CLI sign-in or equivalent deployment authorization. The connected plugin can inspect/manage projects but does not expose a code-upload/deploy operation; local Netlify CLI has no auth token. Existing GitHub authorization works independently.
2. Confirm use of the existing **OHSU Pharmacy / andrewjelkhal** Personal team's metered credits, or provide an approved alternative free/persistent host. We have not started a paid subscription, enabled auto-recharge, changed billing or provisioned a hosted database. Current remaining credits/auto-recharge state were not exposed by the connector.
3. Set scoped Functions secrets: `APP_ORIGIN` to the actual HTTPS site origin; `NEXUS_BOOTSTRAP_HASH` to the existing local admin's scrypt hash (not plaintext). Deploy automatically applies the committed DB migration; never apply it directly to a hosted DB through a CLI migration command. Remove the bootstrap secret after verifying the admin account. No secret is part of a frontend build variable.
4. Connect the private GitHub `main` branch for continuous deployment. Optional `NEXUS_GITHUB_REFRESH_TOKEN` must be a fine-grained token limited to Actions write on this one repository if the cloud dashboard should dispatch manual refresh. The Actions UI works without that token.
5. Verify unauthenticated 401s, private sign-in, invitation creation/revocation, saved scenario isolation and no static source exposure on the real HTTPS host. A clean member's ChatGPT compatibility test requires that member's authorized account; none has been accessed.

The server is capped to one small instance and scales to zero. No keep-alive requests or paid AI are configured. PostgreSQL pool idle timeout is 30 seconds and shutdown drains the pool. API responses set security/no-store headers in code; Netlify static headers cover only CDN files. No catch-all SPA rewrite swallows backend routes. `.netlify` is ignored.

## Publication consent

Private deployment and public league sharing are distinct. **Public snapshots remain disabled.** The anonymous read-only subset is approved by the user. Enabling it still requires a verified deployed HTTPS endpoint, which is deliberately deferred. No owner names/IDs, invitations, secrets, private scenarios, messages or financial records are published. The copied prompt receives an actual URL only after verification. Until then, it openly describes private-access limits and permits an export fallback.

## Cost estimates and limits

The local app reloads its last-good snapshot every minute. GitHub's schedule updates the private repository independently; it does not push files onto the workstation. Use **Settings & sources → Refresh upstream sources** for a local upstream refresh, or `git pull --ff-only` to retrieve a GitHub refresh. No workstation scheduler was installed.

Future approved publication supports `/public/league` (full allowlisted JSON), `/public/report` (HTML), `/public/standings`, `/public/team?rosterId=1` and `/public/week?week=1`. Each accepts `season=2026`. All five share the same opt-in/revocation setting, no-store policy and anonymous-field serializer. Administrator free-text notes and unknown upstream metadata are excluded. Local tests exercised access and revocation; internet hosting and a real member ChatGPT fetch remain untested and deferred.

- Local use: no new service subscription; existing workstation/network costs apply. LLM API cost is exactly $0 because no LLM client or calls exist.
- Sleeper noncommercial API and attributed TheTradeCalc feed: no API charge under the verified public terms.
- GitHub Actions: daily plus seasonal half-hour game-window refreshes; roughly 480–530 refresh runs in a five-week in-season month, typically around 1–2 billed Linux minutes each, plus CI. Actual billing and included minutes depend on the GitHub account. No credit pack or spending-limit increase was enabled. Schedules may be delayed by GitHub; this is not a licensed real-time feed.
- Netlify [credit-based pricing](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-plans/): documentation lists Free at $0/300 hard-cap credits and Personal at $9/month/1,000 credits with optional recharge. Your connected team reports Personal, already existing. Incremental spend can be $0 if usage stays within existing allowances, but **not guaranteed**. Database compute, requests, bandwidth and deploys consume credits; current remaining balance/recharge state was not available. [How credits work](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/).
- [Netlify Server](https://docs.netlify.com/build/server/) is Early Access, with server compute stated free during evaluation; requests still count and GA pricing can change. No paid hosting/database activation is performed without approval.

The Dockerfile is an alternative for an approved persistent Node host. Mount `/app/data`, use an HTTPS reverse proxy, set APP_ORIGIN, create an admin privately and arrange scheduled sync externally. A Docker image has not been runtime-tested in this Windows session because no Docker daemon was used. Do not deploy this SQLite mode to an ephemeral function filesystem.
