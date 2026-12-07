# v4 capability coverage

**Publication update:** The owner subsequently authorized the full repository to become public. The dashboard now opens without sign-in for league facts and calculations. Member accounts, administrative actions and saved scenarios remain protected. Hosting is still local; older private-delivery descriptions below are historical. The optional anonymous gateway is separate from the public GitHub reference. See reports/DELIVERY_DECISIONS.md.


This file deliberately distinguishes working capabilities, conditional analysis, external blockers and unimplemented extensions. This build is a working system with gaps; it is not a claim that every aspirational v4 feature is complete.

| Capability | State and limit |
|---|---|
| Public responsive dashboard with protected member accounts | Working locally without sign-in for browsing; desktop 1440×1050 and mobile 390×844 browser checks; private accounts/roles/invites/revocation; no client secrets. |
| Actual weekly scoreboard and matchup detail | Working with 12 real teams, ordered starters, bench points, season/week selectors, audit/export, last-sync state. Actual snapshots, not an NFL event feed. |
| Standings, all-play, Max PF, power lenses | Working. Official roster record/PF/PA/Max PF; derived all-play, luck, recent form and market coverage separate. One-cent source discrepancy exposed in reports. |
| Live win probability / players remaining | **Unavailable upstream**: no permitted player finalization/game clock/bye feed or licensed projections. No guessed percentages or progress-as-odds. |
| Season/playoff/bye/title simulation | Working pre-week empirical 10,000-run model with real schedule, bracket, per-seed rows, rolling Brier/reliability and scenarios. Not injury/lineup/trade-conditioned; unknown custom rules inhibit clinch certification. Postseason-in-progress predictions withheld. |
| What-if scenarios | Working real-game winner interventions and API score swings, all-team net change, private saving. Future injury/nonstarter/lineup/trade probabilities require a player-level model and reliable inputs. |
| 2–4 team trade tool | Working selectable players, owned future picks and FAAB; duplicates, ownership, roster limits, explicit drops, symmetric indices, independent party cases, copy prompt. Picks/FAAB intentionally unpriced; incomplete score/market coverage withholds Nexus index. No future lineup/title projections. |
| Trade replay | Working **partial player-only same-season** observed-pool hindsight reversal, actual vs equally optimized with/without, gains/losses/net. Skips missing data, later disposition and capacity violations. Full cross-season draft/waiver replacement lineage and plausible-start D counterfactual **not implemented/certifiable**; never credits speculative draft points. |
| Draft history and pick provenance | Working actual boards, original-owner chains, slot-to-roster mapping, final selection; Gibbs/Brown/KC/Antonio conflict resolved from source. Actual later selection proves what-if availability. Full trade-up/down economics, contract/aging projections and prospect rankings unavailable. |
| Lineup Lab | Working per-week actual vs legal hindsight ceiling and recorded roster pools. Historical taxi/IR eligibility unresolved; ceiling is not certified Max PF or advice. Future bye planner/game locks and source-backed start/sit recommendations unavailable. |
| Waiver/FAAB Lab | Working recorded budgets, successful claims, bids and observed later starting points up to next observed drop. No hidden bids, causal replacement value or speculative stash rankings. |
| League history | Working seasons, actual champion/brackets, score summary, rivalry, searchable transactions, pick chains and stable-ID owner mapping. Full player-week combined search, historical intra-season ownership and transaction-derived IR/taxi lineage incomplete. |
| Share cards | Weekly scoreboard PNG download implemented/tested. Probability/rivalry/trade-specific image templates not yet implemented. |
| Market values | Licensed attributed TheTradeCalc adapter, explicit baseline/date; KTC/FantasyCalc/FantasyPros/Dynasty Daddy links only. No fake external grades. |
| GitHub synchronization | Public repository with explicit full-publication approval, immutable archives, manifests, season snapshots, manual/scheduled Actions with minimum scopes, content-change detection and last-good safety. See TEST_RESULTS for actual remote verification. |
| Member ChatGPT handoff | Working impartial self-contained league/team/matchup/trade copy, export fallback, no credentials/placeholder URLs. Public GitHub reference included and unauthenticated retrieval verified. No clean member ChatGPT account access test authorized. |
| Read-only MCP | Implemented allowlisted JSON-RPC initialize/tools/list/tools/call, private bearer auth, validation/rate limit. Compatible manual-token clients only; OAuth/ordinary ChatGPT connector and directory submission not implemented. |
| Public sharing | Explicitly allowlisted anonymous JSON gateway, HTML report and small standings/team/week views implemented and tested with ordinary unauthenticated fetch in an isolated local instance, including revocation and identity exclusion. Disabled in the delivered app pending future deployment and URL verification; anonymous subset consent is already recorded. |
| Cloud deployment | Deployable Netlify Server/Postgres package and tested DB adapter. User chose to defer hosting. Upload/sign-in, metered-credit authorization and production verification remain outstanding for any future deployment. |
| PWA/offline | Explicit JSON/CSV downloads supported. Service-worker private cache/offline PWA not implemented to avoid persistent private data leakage on shared devices. |
| Observability | Sync status, manifest, coverage, source audits, access/config change audit log. Full operational alert routing and production telemetry await deployment. |

No unsupported feature has a fake success button or invented data. Unavailable outcomes are displayed explicitly. Further completion requires both the named data inputs and additional engineering for the extensions above.
