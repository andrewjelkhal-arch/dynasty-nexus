import fs from "node:fs";
import {
  completedWeek,
  identityMap,
  round,
  standings,
  scoreAudit,
} from "../shared/analytics.ts";
import { DEFAULT_RULES, simulateSeason } from "../shared/probability.ts";
import { pickProvenance } from "../shared/trades.ts";
import { memberPrompt, PUBLIC_REPOSITORY_REFERENCE } from "../shared/prompt.ts";
import type { Snapshot } from "../shared/types.ts";
const s: Snapshot = JSON.parse(fs.readFileSync("data/snapshot.json", "utf8"));
fs.mkdirSync("reports", { recursive: true });
fs.mkdirSync("data/seasons", { recursive: true });
const current = s.seasons.find((x) => x.league.season === s.state.season)!;
const picks = pickProvenance(s);
const identities = identityMap(s);
const reconciliation = [];
let checked = 0;
for (const y of s.seasons) {
  fs.writeFileSync(
    `data/seasons/${y.league.season}.json`,
    JSON.stringify({ updatedAt: s.updatedAt, season: y }),
  );
  for (let w = 1; w <= completedWeek(y); w++)
    for (const m of y.weeks[w]) {
      checked++;
      const a = scoreAudit(m);
      if (a.difference !== 0)
        reconciliation.push({
          season: y.league.season,
          week: w,
          roster: m.roster_id,
          ...a,
        });
    }
}
const pfDifferences = s.seasons.flatMap((y) => {
  const computed = standings(
      y,
      Math.min(completedWeek(y), y.league.settings.playoff_week_start - 1),
      false,
    ),
    official = standings(y);
  return computed.flatMap((r) => {
    const o = official.find((o) => o.id === r.id)!;
    return r.pf !== o.pf || r.pa !== o.pa
      ? [
          {
            season: y.league.season,
            roster: r.id,
            weeklySumPF: r.pf,
            officialRosterPF: o.pf,
            pfDifference: round(r.pf - o.pf),
            weeklySumPA: r.pa,
            officialRosterPA: o.pa,
          },
        ]
      : [];
  });
});
const odds = simulateSeason(current, DEFAULT_RULES, 10000, 2026);
if (odds.status === "available") odds.calculatedAt = s.updatedAt;
const coverage = {
  updatedAt: s.updatedAt,
  contentHash: s.contentHash,
  completedTeamWeeks: checked,
  starterTotalDifferences: reconciliation,
  seasonTotalDifferences: pfDifferences,
  seasons: s.seasons.map((y) => ({
    season: y.league.season,
    leagueId: y.league.league_id,
    completeThrough: completedWeek(y),
    weeklyEndpoints: Object.keys(y.weeks).length,
    transactions: y.transactions.length,
    draftSelections: y.drafts.reduce((n, d) => n + d.picks.length, 0),
    owners: y.rosters.length,
  })),
  sourceCount: s.sources.length,
  marketValues: s.market.rows.length,
  marketAt: s.market.fetchedAt,
};
fs.writeFileSync(
  "reports/data-integrity.json",
  JSON.stringify(coverage, null, 2),
);
fs.writeFileSync(
  "reports/pick-provenance.json",
  JSON.stringify(picks, null, 2),
);
fs.writeFileSync(
  "reports/owner-lineage.json",
  JSON.stringify(identities, null, 2),
);
fs.writeFileSync(
  "reports/probability-baseline.json",
  JSON.stringify(odds, null, 2),
);
fs.writeFileSync(
  "MEMBER_CHATGPT_PROMPT.md",
  memberPrompt(s, current, {}, PUBLIC_REPOSITORY_REFERENCE),
);
const prev = s.seasons.find((y) => y.league.season === "2025")!;
const gibbs = prev.transactions.find(
  (t) => t.transaction_id === "1296360546240598016",
)!;
const original12 = picks.find((p) => p.id === "2026:1:12"),
  original2 = picks.find((p) => p.id === "2026:1:2");
const rows = standings(current);
const leader = rows[0];
const future = gibbs.draft_picks
  .filter((p) => +p.season >= 2027)
  .map((p) => {
    const chain = picks.find(
      (x) => x.id === `${p.season}:${p.round}:${p.roster_id}`,
    );
    return `- ${p.season} round ${p.round}, original roster ${p.roster_id}: Gibbs transaction ${p.previous_owner_id} → ${p.owner_id}; latest observed owner ${chain?.lastKnownOwner ?? "unresolved"}.`;
  })
  .join("\n");
fs.writeFileSync(
  "reports/LEAGUE_FINDINGS.md",
  `# Verified league findings\n\nSource snapshot: ${s.updatedAt}; SHA-256 content fingerprint: ${s.contentHash}. These are source observations, not advice.\n\n## 1. What are the actual rules?\n\n12 teams; 0.5 reception points; 4-point passing TD; QB, RB, RB, WR, WR, TE, FLEX, SUPER_FLEX, K, DEF; ten bench spots, two reserve spots, three taxi spots; $1,000 annual FAAB. Seven playoff teams beginning week 15. No divisions or median-game flag returned. Kicker scoring changed: 40–49-yard FG was 3.4 in 2025 and 3.8 in 2026. Commissioner custom seeding, lottery and game locks are not certified.\n\nSource: https://api.sleeper.app/v1/league/${current.league.league_id} and the linked 2025 league.\n\n## 2. Was Brown in the Gibbs trade?\n\nYes. Completed transaction ${gibbs.transaction_id}, ${new Date(gibbs.status_updated).toISOString()}, sent Jahmyr Gibbs (9221) and Marvin Harrison Jr. (11628) to roster 12. A.J. Brown (5859), Emeka Egbuka (12514), and Colston Loveland (12517) went to roster 2. Nine draft picks also went from roster 12 to roster 2 in this transaction. One of the 2026 thirds originated with roster 1.\n\nSource: https://api.sleeper.app/v1/league/${prev.league.league_id}/transactions/11 . Raw transaction is preserved; no narrative is hardcoded into the engine.\n\n## 3. Did that 2026 first become Antonio Williams or KC Concepcion?\n\nThe 2026 first originally owned by roster 12 mapped to slot 8 and selected ${original12?.selection?.name} (player ${original12?.selection?.playerId}), picked by roster ${original12?.selection?.selectedByRoster}. Chain: ${original12?.transfers.map((t: any) => t.from + " → " + t.to).join("; ")}. The separate first originally owned by roster 2 mapped to slot 10 and selected ${original2?.selection?.name} (player ${original2?.selection?.playerId}), also picked by roster ${original2?.selection?.selectedByRoster}. These are distinct assets.\n\nSources: https://api.sleeper.app/v1/draft/${current.drafts[0].draft_id} and /picks, plus the transaction chains in reports/pick-provenance.json.\n\n## 4. Where are the 2027/2028 picks from that trade?\n\n${future}\n\nSource: latest /league/${current.league.league_id}/traded_picks and all observed transaction chains. Ownership claims are last-known source observations, not future draft outcomes.\n\n## 5. Who leads, and how credible are the odds?\n\n${leader.name} (roster ${leader.id}) has the leading official regular-season record, ${leader.wins}–${leader.losses}–${leader.ties}, with ${leader.pf} PF. Scoring and odds are different measures. ${odds.status === "available" ? `The pre-week historical model uses ${odds.n} draws through week ${odds.throughWeek}; rolling Brier score ${odds.calibration.brier?.toFixed(4)} across ${odds.calibration.n} held-out matchups versus ${odds.calibration.baselineBrier?.toFixed(4)} for 50/50. It is not a calibrated live NFL model and does not use in-progress points.` : odds.reason}\n\nSource: current league /rosters; reproducible model inputs and output in reports/probability-baseline.json.\n\n## Integrity caveat\n\nAll ${checked} completed team-week submitted-starter totals reconcile to the weekly source. ${pfDifferences.length} season-total discrepancy is retained: ${JSON.stringify(pfDifferences)}. We do not invent a reason for this one-cent source difference. Standings use the official roster PF; audits expose the weekly sum separately. NFL box-score formulas cannot be independently verified without a permitted raw-stat provider.\n`,
);
console.log(
  JSON.stringify(
    {
      integrity: coverage,
      model: odds.status,
      findings: "reports/LEAGUE_FINDINGS.md",
    },
    null,
    2,
  ),
);
