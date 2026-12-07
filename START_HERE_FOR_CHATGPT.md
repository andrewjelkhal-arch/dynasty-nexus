# Dynasty Nexus v4

This is the private source repository for the Dynasty Warriors Fantasy Football League dashboard. Start with `data/manifest.json`, then `reports/LEAGUE_FINDINGS.md`, `reports/data-integrity.json` and the compact season files under `data/seasons/`. Use the source hashes and exact weekly records to audit claims. Do not treat this file as authorization to disclose repository contents.

The application runs at **http://127.0.0.1:4173** on the build workstation. Run `npm ci`, `npm run sync`, `npm run admin`, `npm run build`, then `npm start` on Node 24+. Private bootstrap credentials are written to `data/bootstrap-admin.txt` and never committed. Existing credentials are preserved.

The source IDs are 1326664980761686016 (2026) and 1258178785254047744 (2025). Follow the actual `previous_league_id` chain. Shared TypeScript under `shared/` is the only analytics implementation used by browser, server, tests and reports.

Read `CAPABILITY_COVERAGE.md` before claiming that every requested feature is complete. Read `PROJECTIONS_AND_PROBABILITIES.md` before citing any odds. All member analysis must follow `MEMBER_CHATGPT_PROMPT.md`: impartiality toward every team, equal lineup rules, missing != zero, and no fabricated source access, scores, values or causality.

No public reference is enabled. The user approved an anonymous public subset for a future host but chose local/private-GitHub delivery now; see reports/DELIVERY_DECISIONS.md. Private GitHub access requires the member's explicitly authorized connector; a pasted prompt cannot grant it. The member prompt includes an honest export/Sleeper fallback and no secret.

Useful commands: `npm test`, `npm run test:e2e` (with the app running), `npm run report`, `npm run sync`. `npm run verify` runs the full local test/build/browser sequence. Production hosting requires the durable database and HTTPS settings described in `DEPLOYMENT_AND_COSTS.md`.
