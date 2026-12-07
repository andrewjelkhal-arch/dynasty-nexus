# Dynasty Nexus delivery

**Publication update:** The owner subsequently authorized the full repository to become public. The dashboard now opens without sign-in for league facts and calculations. Member accounts, administrative actions and saved scenarios remain protected. Hosting is still local; older private-delivery descriptions below are historical. The optional anonymous gateway is separate from the public GitHub reference. See reports/DELIVERY_DECISIONS.md.


## Open the system

- Local dashboard: http://127.0.0.1:4173 on the build workstation. This address is not reachable by remote league members.
- Private source and refresh history: https://github.com/andrewjelkhal-arch/dynasty-nexus . Repository visibility was verified private.
- Initial administrator: username `admin`; password is in the local-only `data/bootstrap-admin.txt`. It is excluded from Git. Future starts: `npm start` in the project directory (Node 24+). Existing credentials persist in local SQLite.
- Onboarding: `MEMBER_QUICK_START.md`. Administrators issue individual manager/viewer invitations after the portal is available to the intended members. Passwords, invite tokens and MCP tokens must not enter copied analyst prompts.

## Delivered

Authenticated desktop/mobile league workspace; six real matchups and all twelve teams; ordered starter and bench details; scoring audits; standings, all-play, luck and recent-form comparisons; historical lineup optimization; 10,000-run pre-week playoff/seed/bye/title model with scenarios and rolling calibration; 2–4 team player/pick/FAAB trade analysis with symmetric evidence and missing-value handling; partial same-season trade replay; draft opportunity comparison and original-pick lineage; waiver/FAAB history; private scenarios/watchlists; weekly PNG share card; impartial league/team/matchup/trade ChatGPT prompts and exports; admin roles, revocation, source audits and privacy controls.

Actual 2025/2026 records: 12 stable owners, 992 transactions, 312 draft selections, 97 active source records and 681 attributed TheTradeCalc values. Completed data covers 2025 through week 17 and 2026 through week 12; week 13 is unfinalized. Last verified GitHub refresh: **December 6, 2026, 10:12 PM Pacific** (`2026-12-07T06:12:54.129Z`). Snapshot fingerprint: `4a2f5033f5805664b2f16cc38b571ef8125fdd924571dc82157d4691a9c947e4`.

Model: `nexus-empirical-team-v1.0.0`, 10,000 seeded runs. Team-level historical baseline only; no fabricated player projections, live game states or external rankings. See `PROJECTIONS_AND_PROBABILITIES.md` for assumptions and `reports/probability-baseline.json` for reproducible results. Five source-backed answers, including the Gibbs/Brown trade and KC Concepcion versus Antonio Williams pick distinction, are in `reports/LEAGUE_FINDINGS.md`.

## Executed checks

32 local engine/database/public-access tests pass; TypeScript and production build pass; desktop 1440×1050 and mobile 390×844 flows pass. All 348 completed team-week starter sums reconcile with Sleeper totals. A separate one-cent 2025 roster-2 season-PF discrepancy remains visible. No independent raw NFL box-score verification is claimed.

Private GitHub CI passed on Linux with PostgreSQL 17 and desktop/mobile browser tests. A manually dispatched refresh fetched 97 sources, tested them and committed the new snapshot; schedules are enabled. Exact final workflow outcomes are in `reports/github-status.json`. The local app does not automatically pull GitHub commits; its administrator can refresh upstream sources, or use `git pull --ff-only`.

Public JSON/HTML and granular team/week/standings endpoints passed ordinary unauthenticated HTTP and revocation tests in an isolated local database. Owner IDs, free-text administrator notes and unknown metadata are excluded. The delivered app's public endpoints return 404. Temporary test accounts/scenarios were removed and the integration-test MCP token was disabled.

## Deferred, blocked and incomplete

The user chose local/private-GitHub delivery and deferred hosting. No Netlify deployment, paid provider subscription, custom domain or hosted AI service was activated. The approved anonymous public subset is recorded for future deployment; it is not published. A deployed HTTPS host and a permitted member-account test are still needed to verify an actual ChatGPT connection. No copied prompt claims otherwise.

Reliable live win odds, player remaining-game counts, game locks and player-level lineup/injury/trade forecasts need a permitted game-state/projection input. Full cross-season trade counterfactuals, plausible-start replay, downstream draft/waiver replacement attribution, additional share-card templates, private offline PWA and OAuth connector onboarding remain incomplete. They are not silently substituted with invented outputs. See `CAPABILITY_COVERAGE.md` for the full feature boundary.

No LLM API calls occur. Sleeper and the attributed TheTradeCalc feed use verified free access terms. GitHub Actions consume account allowances; no spending limits or paid plans were enabled. Future hosting/database usage can be metered and requires separate authorization; see `DEPLOYMENT_AND_COSTS.md`.
