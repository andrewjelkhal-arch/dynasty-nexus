# Observed forecast fixture

`2026-through-week12.json` preserves the actual season state collected at the timestamp and content hash inside the file. It contains no synthetic scores or projected results. Probability scenario tests use this fixed historical state so that later live weeks and the postseason do not invalidate a week-13 intervention. Live ingestion, score reconciliation, ownership and source-hash tests still use the current snapshot. `npm run report` generates current model results independently of this fixture.
