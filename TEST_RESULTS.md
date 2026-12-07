# Executed verification

Build workstation: Windows, Node 24.14.0. Sources collected December 6, 2026 Pacific (canonical UTC in manifests). This file records executed results, not a checklist of intended tests.

## Analytics and real-data integration

`npm test`: **30 passed**. Includes a real PostgreSQL-compatible NetlifyDB migration/account/settings test and concurrent one-time invite redemption. The shared engine tests missing versus zero, negative points, commissioner override including zero, passing/K/DEF weighted formulas, QB/Superflex/flex exact assignment, duplicates, explicit exclusions, equal optimization, blowout versus win flips, gained/lost cancellation, tied outcomes, real year-specific rules and stable owners.

All **348 completed team-week** starter totals reconcile to the returned Sleeper weekly totals. **One** distinct season aggregate differs by one cent: 2025 roster 2 weekly sum 1630.00 versus roster-reported 1629.99 PF. Official standings retain 1629.99; the difference remains in `reports/data-integrity.json`. Raw NFL box-score formula validation is **not** claimed.

Actual coverage: 2025 through week 17, 2026 through week 12 finalized; week 13 unfinalized scores; 18 weekly endpoints per season; 992 transactions; 312 draft selections; 12 stable owners across both seasons; 681 attributed market rows. See manifests for exact retrieval timestamps.

Probability tests run the actual **10,000-simulation** schedule/bracket model twice and compare all counts for reproducibility; each 12-position row sums to one; playoff/bye/title totals match available outcomes. Tests cover forced actual-game winners, unsupported divisions/custom scoring, missing schedule fail-closed, conservative mathematical final-week clinches/elimination, and weighted lottery mass. Rolling-origin Brier/reliability and the 50/50 baseline are calculated from actual completed matchups; values are in the saved report. This is not an independently validated live prediction model.

Trade tests cover 3/4-team cycles, unowned assets, duplicates, future-pick ownership, unpriced-grade suppression, FAAB overflow, actual Gibbs/Brown transaction and draft-slot provenance, unavailable draft candidates, partial replay and no automatic causal credit for picks.

## Production frontend build

`npm run build`: **passed** (TypeScript + Vite). Initial production output approximately 305 kB JS / 95 kB gzip and 30 kB CSS / 7 kB gzip. No private snapshot is bundled into frontend assets. `npm audit` at installation: **0 vulnerabilities** reported.

## Desktop and mobile browser tests

Playwright Chromium: **desktop 1440×1050 and mobile 390×844 passed**. Tested actual sign-in, six matchup cards/twelve teams, ordered lineup modal, PNG share-card download, standings/power filter, full seed table, scenario recomputation, team profile, three-way trade, provider attribution, draft what-if, history search, waiver board, clipboard prompt and disabled public-sharing control. No browser runtime errors or page-level horizontal overflow in checked views. Screenshots were rendered and visually inspected: `reports/desktop-overview.png`, `reports/mobile-overview.png`.

Browser trace showed **zero outgoing LLM requests and zero KTC calls**. Windows clipboard newline normalization is handled in the test; the copied text equals the preview after standard CRLF normalization.

## Security and member permissions

HTTP checks: unauthorized snapshot 401, public gateway 404 by default, static raw-data path does not expose JSON; malicious Origin rejected; viewer cannot administer or save scenarios; admin-private scenarios do not appear in viewer account; invite cannot be reused; revoked account cannot log in. Public prompt contains no password, token or unresolved placeholder. Role checks run once because they are independent of viewport (the duplicate mobile role test is explicitly skipped).

Read-only MCP unauthenticated rejection is tested; additional initialize/list/read/forbidden-write checks are part of the same HTTP suite. No real member ChatGPT account was accessed. Public reference browser retrieval is **blocked by hosting deferred by the user (anonymous subset publication consent is recorded)**, so no end-to-end ChatGPT source-access claim is made.

## Deployment and synchronization

Local server running and authenticated. Netlify deployment files and PostgreSQL adapter prepared; the user explicitly chose local/private-GitHub delivery and deferred production hosting. Connected Netlify project tools lack code upload, local CLI is not signed in, and use of the existing Personal team's metered credits is unapproved. Public sharing remains disabled.

Private GitHub repository created: `andrewjelkhal-arch/dynasty-nexus`. Remote push and workflow status are recorded separately in `reports/github-status.json` after execution. Scheduled refresh is not claimed operational until that evidence reports success.
