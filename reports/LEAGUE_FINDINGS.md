# Verified league findings

Source snapshot: 2026-12-12T08:47:57.019Z; SHA-256 content fingerprint: 0946654f8ee5ef61271872f449cc01b810dbc470a9d55a2124c5304eda02475e. These are source observations, not advice.

## 1. What are the actual rules?

12 teams; 0.5 reception points; 4-point passing TD; QB, RB, RB, WR, WR, TE, FLEX, SUPER_FLEX, K, DEF; ten bench spots, two reserve spots, three taxi spots; $1,000 annual FAAB. Seven playoff teams beginning week 15. No divisions or median-game flag returned. Kicker scoring changed: 40–49-yard FG was 3.4 in 2025 and 3.8 in 2026. Commissioner custom seeding, lottery and game locks are not certified.

Source: https://api.sleeper.app/v1/league/1326664980761686016 and the linked 2025 league.

## 2. Was Brown in the Gibbs trade?

Yes. Completed transaction 1296360546240598016, 2025-11-18T04:09:52.024Z, sent Jahmyr Gibbs (9221) and Marvin Harrison Jr. (11628) to roster 12. A.J. Brown (5859), Emeka Egbuka (12514), and Colston Loveland (12517) went to roster 2. Nine draft picks also went from roster 12 to roster 2 in this transaction. One of the 2026 thirds originated with roster 1.

Source: https://api.sleeper.app/v1/league/1258178785254047744/transactions/11 . Raw transaction is preserved; no narrative is hardcoded into the engine.

## 3. Did that 2026 first become Antonio Williams or KC Concepcion?

The 2026 first originally owned by roster 12 mapped to slot 8 and selected KC Concepcion Jr. (player 13298), picked by roster 6. Chain: 12 → 2; 2 → 6. The separate first originally owned by roster 2 mapped to slot 10 and selected Antonio Williams (player 13301), also picked by roster 6. These are distinct assets.

Sources: https://api.sleeper.app/v1/draft/1326664980774273024 and /picks, plus the transaction chains in reports/pick-provenance.json.

## 4. Where are the 2027/2028 picks from that trade?

- 2027 round 1, original roster 12: Gibbs transaction 12 → 2; latest observed owner 2.
- 2027 round 2, original roster 12: Gibbs transaction 12 → 2; latest observed owner 2.
- 2027 round 3, original roster 12: Gibbs transaction 12 → 2; latest observed owner 2.
- 2028 round 1, original roster 12: Gibbs transaction 12 → 2; latest observed owner 2.
- 2028 round 2, original roster 12: Gibbs transaction 12 → 2; latest observed owner 2.
- 2028 round 3, original roster 12: Gibbs transaction 12 → 2; latest observed owner 2.

Source: latest /league/1326664980761686016/traded_picks and all observed transaction chains. Ownership claims are last-known source observations, not future draft outcomes.

## 5. Who leads, and how credible are the odds?

SuckAll’n my GIBBS  (roster 12) has the leading official regular-season record, 10–3–0, with 1607.92 PF. Scoring and odds are different measures. The pre-week historical model uses 10000 draws through week 13; rolling Brier score 0.2420 across 42 held-out matchups versus 0.2500 for 50/50. It is not a calibrated live NFL model and does not use in-progress points.

Source: current league /rosters; reproducible model inputs and output in reports/probability-baseline.json.

## Integrity caveat

All 360 completed team-week submitted-starter totals reconcile to the weekly source. 1 season-total discrepancy is retained: [{"season":"2025","roster":2,"weeklySumPF":1630,"officialRosterPF":1629.99,"pfDifference":0.01,"weeklySumPA":1526.82,"officialRosterPA":1526.82}]. We do not invent a reason for this one-cent source difference. Standings use the official roster PF; audits expose the weekly sum separately. NFL box-score formulas cannot be independently verified without a permitted raw-stat provider.
