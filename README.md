# Dynasty Nexus

An open, evidence-based dynasty football dashboard built from actual Sleeper league records. The owner approved publication of this repository, including owner identities and raw league history. Browsing and calculations require no login; member accounts, saved scenarios and administrator actions stay protected. See [START_HERE_FOR_CHATGPT.md](START_HERE_FOR_CHATGPT.md) and [CAPABILITY_COVERAGE.md](CAPABILITY_COVERAGE.md).

Real 2025/2026 records, ordered weekly starters, legal lineup solver, official standings, all-play, seeded season simulation with rolling backtests, multi-team hypothetical trades, draft/pick history, waiver analysis, private member access and impartial copy-paste ChatGPT integration. No hosted AI chat or LLM API calls.

```sh
npm ci
npm run sync
npm run admin
npm run build
npm start
```

Open http://127.0.0.1:4173. The initial admin credentials are written privately to `data/bootstrap-admin.txt`.

```sh
npm test
npm run test:e2e
npm run report
```

Node 24 required. Browser tests require `npx playwright install chromium` and a running local app. CI tests concurrent invite redemption against an isolated PostgreSQL 17 service; local tests use the single-session NetlifyDB emulator with a one-connection pool. Auth/private scenarios use SQLite locally and durable PostgreSQL on the prepared Netlify deployment. Never publish `data/` as static assets.

- [Actual source-backed league findings](reports/LEAGUE_FINDINGS.md)
- [Data provenance](DATA_PROVENANCE.md)
- [Probability model](PROJECTIONS_AND_PROBABILITIES.md)
- [Source permissions](LICENSES_AND_DATA_SOURCES.md)
- [Member onboarding](MEMBER_QUICK_START.md)
- [Deployment and costs](DEPLOYMENT_AND_COSTS.md)
- [Test evidence](TEST_RESULTS.md)

The public repository is the read-only reference included in ChatGPT prompts. The dashboard still runs locally unless separately deployed; opening access does not give localhost an internet address. A pasted prompt cannot grant access to protected member data or give ChatGPT tools it lacks. Keeper/trade grades are independent heuristics, never official KTC values.
