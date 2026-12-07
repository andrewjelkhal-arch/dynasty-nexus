import {
  completedWeek,
  mean,
  optimize,
  playerScore,
  round,
  score,
  slots,
  teamName,
  weekPool,
  winSwings,
} from "./analytics.ts";
import type { Snapshot, Season, Transaction, MarketRow } from "./types.ts";
export type Asset = {
  kind: "player" | "pick" | "faab";
  id: string;
  from: number;
  to: number;
  amount?: number;
};
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/(jr|iii|ii|sr)$/, "");
export function valueFor(snapshot: Snapshot, id: string): MarketRow | null {
  const p = snapshot.players[id];
  if (!p) return null;
  const direct = snapshot.market.rows.find((r) => r.id === id);
  if (direct) return direct;
  const matches = snapshot.market.rows.filter(
    (r) =>
      normalize(r.name) === normalize(p.full_name) && r.position === p.position,
  );
  return matches.length === 1 ? matches[0] : null;
}
export function pickKey(p: {
  season: string;
  round: number;
  roster_id: number;
}) {
  return `${p.season}:${p.round}:${p.roster_id}`;
}
export function pickInventory(s: Season) {
  const result = new Map<
    string,
    {
      id: string;
      season: string;
      round: number;
      originalOwner: number;
      owner: number;
      source: string;
    }
  >();
  for (let year = +s.league.season + 1; year <= +s.league.season + 3; year++)
    for (const r of s.rosters)
      for (let round = 1; round <= s.league.settings.draft_rounds; round++) {
        const id = `${year}:${round}:${r.roster_id}`;
        result.set(id, {
          id,
          season: String(year),
          round,
          originalOwner: r.roster_id,
          owner: r.roster_id,
          source: "League draft rounds + original roster; untraded assumption",
        });
      }
  for (const p of s.tradedPicks || []) {
    if (+p.season <= +s.league.season) continue;
    result.set(pickKey(p), {
      id: pickKey(p),
      season: p.season,
      round: p.round,
      originalOwner: p.roster_id,
      owner: p.owner_id,
      source: "Sleeper league traded_picks",
    });
  }
  return [...result.values()];
}
export function pickProvenance(snapshot: Snapshot) {
  const chain = new Map<string, any>();
  for (const s of [...snapshot.seasons].sort(
    (a, b) => +a.league.season - +b.league.season,
  )) {
    for (const t of s.transactions.filter(
      (t) => t.type === "trade" && t.status === "complete",
    ))
      for (const p of t.draft_picks || []) {
        const id = pickKey(p),
          entry = chain.get(id) || {
            id,
            season: p.season,
            round: p.round,
            originalOwner: p.roster_id,
            transfers: [],
            selection: null,
            issues: [],
          };
        if (
          !entry.transfers.some((x: any) => x.transaction === t.transaction_id)
        ) {
          const last = entry.transfers.at(-1);
          if (last && last.to !== p.previous_owner_id)
            entry.issues.push("Ownership chain gap before " + t.transaction_id);
          entry.transfers.push({
            from: p.previous_owner_id,
            to: p.owner_id,
            at: new Date(t.status_updated || t.created).toISOString(),
            transaction: t.transaction_id,
            league: s.league.league_id,
          });
        }
        chain.set(id, entry);
      }
  }
  for (const entry of chain.values()) {
    const season = snapshot.seasons.find(
      (s) => s.league.season === entry.season,
    );
    for (const d of season?.drafts || []) {
      const slot = Object.entries(d.slot_to_roster_id || {}).find(
        ([, id]) => id === entry.originalOwner,
      )?.[0];
      if (!slot) {
        entry.issues.push("Original roster→draft slot mapping unavailable");
        continue;
      }
      const pick = d.picks.find(
        (p) => p.round === entry.round && p.draft_slot === +slot,
      );
      if (pick)
        entry.selection = {
          playerId: pick.player_id,
          name: snapshot.players[pick.player_id]?.full_name || pick.player_id,
          pickNo: pick.pick_no,
          slot: pick.draft_slot,
          selectedByRoster: pick.roster_id,
          draftId: d.draft_id,
        };
    }
    const newest = [...snapshot.seasons].sort(
      (a, b) => +b.league.season - +a.league.season,
    )[0];
    const latest = newest.tradedPicks.find((p) => pickKey(p) === entry.id);
    entry.lastKnownOwner = latest?.owner_id ?? entry.transfers.at(-1)?.to;
    entry.currentSource = latest
      ? "Latest league traded_picks"
      : "Last observed transaction";
  }
  return [...chain.values()];
}
export function simulateTrade(
  snapshot: Snapshot,
  s: Season,
  assets: Asset[],
  weights = { market: 0.6, lineup: 0.4 },
  drops: Record<string, string[]> = {},
) {
  if (!assets.length) throw Error("Choose at least one asset");
  const ids = [...new Set(assets.flatMap((a) => [a.from, a.to]))];
  if (ids.length < 2 || ids.length > 4)
    throw Error("Trades require two to four teams");
  const keys = new Set<string>();
  const picks = pickInventory(s);
  const rosters = new Map(s.rosters.map((r) => [r.roster_id, r]));
  for (const a of assets) {
    if (a.from === a.to || !rosters.has(a.from) || !rosters.has(a.to))
      throw Error("Invalid trade party");
    const key = a.kind + ":" + (a.kind === "faab" ? a.from : a.id);
    if (keys.has(key))
      throw Error("An asset may appear in only one outgoing leg");
    keys.add(key);
    if (a.kind === "player" && !rosters.get(a.from)!.players.includes(a.id))
      throw Error("Player ownership mismatch");
    if (a.kind === "pick" && picks.find((p) => p.id === a.id)?.owner !== a.from)
      throw Error("Pick ownership mismatch");
    if (
      a.kind === "faab" &&
      (!Number.isInteger(a.amount) ||
        a.amount! <= 0 ||
        a.amount! >
          s.league.settings.waiver_budget -
            rosters.get(a.from)!.settings.waiver_budget_used)
    )
      throw Error("Invalid FAAB transfer");
  }
  if (
    weights.market < 0 ||
    weights.lineup < 0 ||
    weights.market + weights.lineup <= 0
  )
    throw Error("Nonnegative philosophy weights required");
  const rows = ids.map((id) => {
    const roster = rosters.get(id)!;
    const outgoing = assets.filter((a) => a.from === id),
      incoming = assets.filter((a) => a.to === id);
    let after = roster.players.filter(
      (p) => !outgoing.some((a) => a.kind === "player" && a.id === p),
    );
    after.push(...incoming.filter((a) => a.kind === "player").map((a) => a.id));
    for (const drop of drops[id] || []) {
      if (!after.includes(drop) || incoming.some((a) => a.id === drop))
        throw Error("Drop must be a retained player");
      after = after.filter((p) => p !== drop);
    }
    const active = after.filter(
      (p) => !roster.reserve?.includes(p) && !roster.taxi?.includes(p),
    );
    const capacity = s.league.roster_positions.length;
    const excess = Math.max(0, active.length - capacity);
    const maxQB = s.league.settings.position_limit_qb;
    const qbs = after.filter(
      (p) => snapshot.players[p]?.position === "QB",
    ).length;
    const violations = [
      ...(excess ? [`${excess} explicit roster drop(s) needed`] : []),
      ...(maxQB && qbs > maxQB
        ? [
            `QB position limit ${maxQB} exceeded (conservative count includes reserves)`,
          ]
        : []),
    ];
    const value = (a: Asset) =>
      a.kind === "player" ? (valueFor(snapshot, a.id)?.value ?? null) : null;
    const released = (drops[id] || []).map((pid) => ({
      kind: "player" as const,
      id: pid,
      from: id,
      to: id,
    }));
    const unpriced = [...outgoing, ...incoming, ...released].filter(
      (a) => value(a) === null,
    );
    const incomingValues = incoming
        .map(value)
        .filter((v): v is number => v !== null),
      outgoingValues = [...outgoing, ...released]
        .map(value)
        .filter((v): v is number => v !== null);
    const adjusted = (vs: number[]) =>
      [...vs]
        .sort((a, b) => b - a)
        .reduce((sum, v, i) => sum + v * Math.pow(0.85, i), 0);
    const vin = adjusted(incomingValues),
      vout = adjusted(outgoingValues);
    const marketDelta = unpriced.length ? null : round(vin - vout);
    const history = [];
    for (
      let w = Math.max(1, completedWeek(s) - 5);
      w <= completedWeek(s);
      w++
    ) {
      const pool = weekPool(s, w).points;
      const before = optimize(
        roster.players,
        slots(s),
        pool,
        snapshot.players,
        [...(roster.reserve || []), ...(roster.taxi || [])],
      );
      const optimized = optimize(after, slots(s), pool, snapshot.players, [
        ...(roster.reserve || []),
        ...(roster.taxi || []),
      ]);
      const relevant = [...new Set([...roster.players, ...after])].filter(
        (p) => !roster.reserve?.includes(p) && !roster.taxi?.includes(p),
      );
      if (
        relevant.every((p) => pool[p] != null) &&
        before.complete &&
        optimized.complete
      )
        history.push({
          week: w,
          before: before.points!,
          after: optimized.points!,
          delta: round(optimized.points! - before.points!),
        });
    }
    const lineupDelta = history.length
      ? round(mean(history.map((h) => h.delta)))
      : null;
    const denom = weights.market + weights.lineup;
    const grade =
      violations.length || marketDelta === null || lineupDelta === null
        ? null
        : Math.round(
            Math.max(
              0,
              Math.min(
                100,
                50 +
                  50 *
                    ((weights.market / denom) *
                      Math.tanh(marketDelta / Math.max(1000, vout)) +
                      (weights.lineup / denom) * Math.tanh(lineupDelta / 15)),
              ),
            ),
          );
    return {
      id,
      name: teamName(s, id),
      outgoing,
      incoming,
      beforeCount: roster.players.length,
      afterCount: after.length,
      activeCount: active.length,
      capacity,
      violations,
      market: {
        incoming: incomingValues.reduce((a, b) => a + b, 0),
        outgoing: outgoingValues.reduce((a, b) => a + b, 0),
        adjustedDelta: marketDelta,
        unpriced,
      },
      lineup: {
        delta: lineupDelta,
        weeks: history,
        label:
          "Historical scoring sensitivity of current roster, equal best-lineup optimization; not a future projection",
      },
      grade,
      gradeStatus:
        grade === null
          ? "Insufficient coverage or roster constraints"
          : "Nexus independent sensitivity index",
      for:
        marketDelta !== null && marketDelta > 0
          ? "Improves consolidation-adjusted observed market package."
          : "May improve positional fit or future optionality; inspect the legal lineup comparison.",
      against:
        "Historical production may not persist. Injury, future picks, contracts and provider/scoring mismatch can reverse this result.",
      reversal:
        "Change philosophy weights, explicit drops or future production assumptions; market and hindsight are separate evidence, not guaranteed wins.",
    };
  });
  return {
    kind: "hypothetical",
    rows,
    weights,
    formula:
      "Nexus index = clamp(50 + 50 × [marketWeight × tanh(adjusted market delta / max(1000, outgoing adjusted value)) + lineupWeight × tanh(historical lineup delta / 15)], 0, 100). Weights normalized. Package values discounted 0.85^rank to represent consolidation; heuristic, not calibrated. No grade when assets lack values or constraints fail.",
    marketAt: snapshot.market.fetchedAt,
    source: snapshot.market.url,
    baseline: snapshot.market.baseline,
    futureProjection: null,
    notes: [
      "FAAB and future picks are tracked but intentionally unpriced without a matching licensed league-specific value.",
      "Historical lineup impact excludes current taxi/IR equally on both sides; it is not a reconstructed historical roster.",
      "No title-odds delta is issued from team-total probability model.",
      "In-season execution may be blocked by Sleeper trade deadline; this is a what-if tool and never executes trades.",
    ],
  };
}
export function replay(snapshot: Snapshot, s: Season, transactionId: string) {
  const t = s.transactions.find(
    (t) =>
      t.transaction_id === transactionId &&
      t.type === "trade" &&
      t.status === "complete",
  );
  if (!t) throw Error("Completed trade not found");
  const moves = Object.entries(t.adds || {}).map(([id, to]) => ({
    id,
    to,
    from: t.drops?.[id],
  }));
  const results = t.roster_ids.map((id) => {
    const weekly: any[] = [];
    const unavailable: any[] = [];
    for (let w = Math.max(1, t.leg + 1); w <= completedWeek(s); w++) {
      const m = s.weeks[w]?.find((m) => m.roster_id === id);
      if (!m) {
        unavailable.push({ week: w, reason: "Missing weekly roster" });
        continue;
      }
      const incoming = moves.filter((p) => p.to === id).map((p) => p.id),
        outgoing = moves.filter((p) => p.from === id).map((p) => p.id);
      if (incoming.some((p) => !m.players.includes(p))) {
        unavailable.push({
          week: w,
          reason:
            "Later roster changes break simple reversal; alternative transaction decisions cannot be inferred",
        });
        continue;
      }
      const without = [
        ...new Set([
          ...m.players.filter((p) => !incoming.includes(p)),
          ...outgoing,
        ]),
      ];
      const capacity =
        s.league.roster_positions.length +
        (s.league.settings.reserve_slots || 0) +
        (s.league.settings.taxi_slots || 0);
      if (without.length > capacity) {
        unavailable.push({
          week: w,
          reason:
            "Counterfactual exceeds total roster capacity; explicit replacement/drop decisions required",
        });
        continue;
      }
      const pool = weekPool(s, w);
      const withOpt = optimize(
          m.players,
          slots(s),
          pool.points,
          snapshot.players,
        ),
        withoutOpt = optimize(without, slots(s), pool.points, snapshot.players);
      if (!withOpt.complete || !withoutOpt.complete) {
        unavailable.push({
          week: w,
          reason: "Missing player score or legal lineup coverage",
        });
        continue;
      }
      const opp = s.weeks[w].find(
        (o) => o.matchup_id === m.matchup_id && o.roster_id !== id,
      );
      weekly.push({
        week: w,
        actual: score(m),
        withTrade: withOpt.points,
        withoutTrade: withoutOpt.points,
        delta: round(withOpt.points! - withoutOpt.points!),
        opponentId: opp?.roster_id ?? null,
        opponentActual: opp ? score(opp) : null,
        withLineup: withOpt.lineup,
        withoutLineup: withoutOpt.lineup,
      });
    }
    return { id, name: teamName(s, id), weekly, unavailable };
  });
  for (const r of results) {
    const before: any[] = [],
      after: any[] = [];
    for (const w of r.weekly) {
      const affected = results.find((o) => o.id === w.opponentId);
      const ow = affected?.weekly.find((o: any) => o.week === w.week);
      if (affected && !ow) continue;
      const opBefore = ow?.withoutTrade ?? w.opponentActual,
        opAfter = ow?.withTrade ?? w.opponentActual;
      if (opBefore == null || opAfter == null) continue;
      before.push({ week: w.week, team: w.withoutTrade, opponent: opBefore });
      after.push({ week: w.week, team: w.withTrade, opponent: opAfter });
    }
    Object.assign(r, { swing: winSwings(before, after) });
  }
  return {
    transaction: t,
    kind: "hypothetical",
    results,
    method:
      "Player-only trade reversal starting the following reported week, same observed-pool hindsight optimization on both sides. Both involved opponents change; uninvolved opponents fixed at official scores. Future picks/FAAB do not automatically produce points.",
    limitations: [
      "Historical reserve/taxi eligibility is not exposed; these are observed-pool ceilings, not executable historical starting lineups.",
      "No causality claim; actual submitted lineups are separate. Constrained plausible-start counterfactual unavailable.",
      "Post-trade picks, subsequent linked transactions, cross-season retention and downstream waiver decisions require explicit lineage assumptions and are not credited.",
      "Weeks with missing scores, later disposition or excess roster capacity are excluded and displayed.",
    ],
  };
}
export function draftWhatIf(
  snapshot: Snapshot,
  s: Season,
  draftId: string,
  pickNo: number,
  playerId: string,
) {
  const d = s.drafts.find((d) => d.draft_id === draftId);
  const pick = d?.picks.find((p) => p.pick_no === pickNo);
  if (!d || !pick) throw Error("Draft pick not found");
  const selected = d.picks.find((p) => p.player_id === playerId);
  if (!selected || selected.pick_no < pickNo)
    throw Error(
      "Availability is verified only for players selected at this slot or later in this actual draft",
    );
  const weeks = Object.keys(s.weeks)
    .map(Number)
    .filter((w) => w <= completedWeek(s))
    .map((w) => ({
      week: w,
      actualPlayerPoints: weekPool(s, w).points[pick.player_id] ?? null,
      alternativePlayerPoints: weekPool(s, w).points[playerId] ?? null,
    }));
  return {
    kind: "hypothetical",
    pick,
    alternative: {
      id: playerId,
      name: snapshot.players[playerId]?.full_name,
      actualSelectedAt: selected.pick_no,
    },
    weeks,
    legalLineupImpact: null,
    note: "Player scoring opportunity cost only; neither player’s total is credited as team wins or legal lineup points. Later actual selection proves availability; undrafted eligibility is not inferred.",
  };
}
