import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Clipboard,
  Download,
  ExternalLink,
  GitBranch,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
} from "lucide-react";
import type { ViewProps } from "./App.tsx";
import type { Asset } from "../shared/trades.ts";
import { pickInventory, valueFor } from "../shared/trades.ts";
import {
  completedWeek,
  mean,
  round,
  score,
  standings,
  teamName,
} from "../shared/analytics.ts";
import {
  api,
  Audit,
  Avatar,
  Badge,
  download,
  fmt,
  Note,
  Section,
  SourceLink,
  time,
} from "./ui.tsx";
export function TradeCenter(p: ViewProps) {
  const [from, setFrom] = useState(1),
    [to, setTo] = useState(2),
    [kind, setKind] = useState<Asset["kind"]>("player"),
    [assetId, setAssetId] = useState(""),
    [amount, setAmount] = useState(50),
    [assets, setAssets] = useState<Asset[]>([]),
    [marketWeight, setMarketWeight] = useState(0.6),
    [result, setResult] = useState<any>(null),
    [error, setError] = useState(""),
    [drops, setDrops] = useState<Record<string, string[]>>({});
  const picks = pickInventory(p.season),
    roster = p.season.rosters.find((r) => r.roster_id === from)!;
  useEffect(() => {
    setAssets([]);
    setResult(null);
    setAssetId("");
    setDrops({});
  }, [p.season.league.season]);
  const options =
    kind === "player"
      ? roster.players.map((id) => ({
          id,
          label: p.snapshot.players[id]?.full_name || id,
        }))
      : picks
          .filter((k) => k.owner === from)
          .map((k) => ({
            id: k.id,
            label: `${k.season} round ${k.round} · original roster ${k.originalOwner}`,
          }));
  const ids = [...new Set(assets.flatMap((a) => [a.from, a.to]))];
  const name = (a: Asset) =>
    a.kind === "player"
      ? p.snapshot.players[a.id]?.full_name || a.id
      : a.kind === "faab"
        ? `$${a.amount} FAAB`
        : a.id.replaceAll(":", " / ");
  return (
    <>
      <Note>
        <strong>Hypothetical trade workspace.</strong> Build exchanges between
        two, three or four teams. Assets are validated against current
        ownership. Trades are never sent to Sleeper. The league's trade deadline
        is week {p.season.league.settings.trade_deadline}.
      </Note>
      <div className="two-column trade-layout">
        <section className="panel">
          <Section
            eyebrow="BUILD THE EXCHANGE"
            title="Every side of the deal"
            aside={<Badge tone="purple">HYPOTHETICAL</Badge>}
          />
          <div className="form-grid">
            <label>
              From team
              <select
                aria-label="Trade from team"
                value={from}
                onChange={(e) => {
                  setFrom(+e.target.value);
                  setAssetId("");
                }}
              >
                {p.season.rosters.map((r) => (
                  <option key={r.roster_id} value={r.roster_id}>
                    {teamName(p.season, r.roster_id)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              To team
              <select
                aria-label="Trade to team"
                value={to}
                onChange={(e) => setTo(+e.target.value)}
              >
                {p.season.rosters.map((r) => (
                  <option key={r.roster_id} value={r.roster_id}>
                    {teamName(p.season, r.roster_id)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="segmented">
            {(["player", "pick", "faab"] as const).map((k) => (
              <button
                key={k}
                className={kind === k ? "active" : ""}
                onClick={() => {
                  setKind(k);
                  setAssetId("");
                }}
              >
                {k === "faab"
                  ? "FAAB"
                  : k === "pick"
                    ? "Future pick"
                    : "Player"}
              </button>
            ))}
          </div>
          {kind === "faab" ? (
            <label>
              FAAB amount
              <input
                type="number"
                min="1"
                max="1000"
                value={amount}
                onChange={(e) => setAmount(+e.target.value)}
              />
            </label>
          ) : (
            <label>
              {kind === "pick" ? "Owned future pick" : "Owned player"}
              <select
                aria-label="Trade asset"
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
              >
                <option value="">Choose an asset…</option>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            className="secondary wide"
            disabled={from === to || (kind !== "faab" && !assetId)}
            onClick={() => {
              const id = kind === "faab" ? String(from) : assetId;
              if (assets.some((a) => a.kind === kind && a.id === id)) {
                setError("That asset is already in the deal.");
                return;
              }
              const all = new Set([...ids, from, to]);
              if (all.size > 4) {
                setError("Maximum four teams per trade.");
                return;
              }
              setAssets([
                ...assets,
                { kind, id, from, to, ...(kind === "faab" ? { amount } : {}) },
              ]);
              setError("");
              setResult(null);
            }}
          >
            <Plus size={16} /> Add trade leg
          </button>
          <div className="trade-legs">
            {assets.length === 0 ? (
              <p className="empty">
                Choose real assets to begin. Nothing is prefilled or
                recommended.
              </p>
            ) : (
              assets.map((a, i) => (
                <div className="trade-leg" key={i}>
                  <div>
                    <strong>{name(a)}</strong>
                    <small>
                      {teamName(p.season, a.from)} → {teamName(p.season, a.to)}
                    </small>
                  </div>
                  <button
                    className="icon-btn"
                    aria-label={`Remove ${name(a)}`}
                    onClick={() => {
                      setAssets(assets.filter((_, j) => j !== i));
                      setResult(null);
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
          <label>
            Philosophy · {Math.round(marketWeight * 100)}% market /{" "}
            {Math.round((1 - marketWeight) * 100)}% historical lineup
            <input
              aria-label="Market philosophy weight"
              type="range"
              min="0"
              max="1"
              step=".05"
              value={marketWeight}
              onChange={(e) => setMarketWeight(+e.target.value)}
            />
          </label>
          <details>
            <summary>Explicit roster drops</summary>
            <p className="fine">
              Use the same capacity limits on every side. Choose retained
              players to release if a deal exceeds active capacity.
            </p>
            {ids.map((id) => (
              <label key={id}>
                {teamName(p.season, id)}
                <select
                  multiple
                  aria-label={`Drops roster ${id}`}
                  value={drops[id] || []}
                  onChange={(e) =>
                    setDrops({
                      ...drops,
                      [id]: Array.from(e.target.selectedOptions).map(
                        (o) => o.value,
                      ),
                    })
                  }
                >
                  {p.season.rosters
                    .find((r) => r.roster_id === id)!
                    .players.filter(
                      (pid) =>
                        !assets.some(
                          (a) => a.kind === "player" && a.id === pid,
                        ),
                    )
                    .map((pid) => (
                      <option value={pid} key={pid}>
                        {p.snapshot.players[pid]?.full_name || pid}
                      </option>
                    ))}
                </select>
              </label>
            ))}
          </details>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <button
            className="primary wide"
            disabled={assets.length === 0}
            onClick={async () => {
              try {
                setError("");
                setResult(
                  await api("/api/trade", {
                    season: p.season.league.season,
                    assets,
                    weights: { market: marketWeight, lineup: 1 - marketWeight },
                    drops,
                  }),
                );
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              }
            }}
          >
            Analyze all {ids.length || "involved"} teams{" "}
            <ArrowRight size={16} />
          </button>
          <div className="button-row">
            <button
              className="text-btn"
              disabled={!assets.length}
              onClick={async () => {
                try {
                  const x = await api("/api/prompt", {
                    season: p.season.league.season,
                    context: {
                      type: "trade",
                      assets,
                      drops,
                      weights: {
                        market: marketWeight,
                        lineup: 1 - marketWeight,
                      },
                    },
                  });
                  await navigator.clipboard.writeText(x.prompt);
                  p.notify(
                    "Impartial trade prompt copied with every trade leg.",
                  );
                } catch (e) {
                  p.notify(String(e));
                }
              }}
            >
              <Clipboard size={14} /> Copy trade prompt
            </button>
            <button
              className="text-btn"
              disabled={
                !assets.length || !["admin", "manager"].includes(p.user.role)
              }
              onClick={async () => {
                try {
                  await api("/api/scenarios", {
                    name: "Trade proposal",
                    body: { season: p.season.league.season, assets, drops },
                  });
                  p.notify("Trade proposal saved privately.");
                } catch (e) {
                  p.notify(String(e));
                }
              }}
            >
              {p.user.role === "guest" ? "Sign in to save" : "Save privately"}
            </button>
          </div>
        </section>
        <section className="panel">
          <Section
            eyebrow="INDEPENDENT. TRANSPARENT. SYMMETRIC."
            title="The evidence, separated"
          />
          <SourceLink />
          <p className="fine">
            Provider: {p.snapshot.market.baseline}. Refreshed{" "}
            {p.snapshot.market.fetchedAt
              ? time(p.snapshot.market.fetchedAt)
              : "unavailable"}
            .
          </p>
          {result ? (
            <>
              {result.rows.map((r: any) => (
                <div className="trade-result" key={r.id}>
                  <div className="team-cell">
                    <Avatar id={r.id} name={r.name} />
                    <h3>{r.name}</h3>
                  </div>
                  <div className="result-metrics">
                    <div>
                      <small>NEXUS INDEX</small>
                      <strong>{r.grade ?? "—"}</strong>
                      <span>{r.gradeStatus}</span>
                    </div>
                    <div>
                      <small>ADJUSTED MARKET Δ</small>
                      <strong>{fmt(r.market.adjustedDelta, 0)}</strong>
                      <span>Consolidation heuristic</span>
                    </div>
                    <div>
                      <small>HISTORICAL LINEUP Δ</small>
                      <strong>{fmt(r.lineup.delta)}</strong>
                      <span>
                        {r.lineup.weeks.length} complete scoring weeks
                      </span>
                    </div>
                  </div>
                  <p className="fine">
                    Active roster {r.activeCount}/{r.capacity} · Future
                    projected points / title impact unavailable.
                  </p>
                  {r.violations.map((v: string) => (
                    <Note key={v}>{v}</Note>
                  ))}
                  {r.market.unpriced.length > 0 && (
                    <p className="amber-text">
                      {r.market.unpriced.length} unpriced asset(s): overall
                      grade withheld.
                    </p>
                  )}
                  <p>
                    <b>Case for:</b> {r.for}
                  </p>
                  <p>
                    <b>Counterargument:</b> {r.against}
                  </p>
                  <p className="fine">{r.reversal}</p>
                </div>
              ))}
              <Audit data={result} />
            </>
          ) : (
            <div className="empty-state">
              <GitBranch size={45} />
              <h3>Trade value isn't one number.</h3>
              <p>
                Compare market evidence, legal lineup sensitivity and roster
                constraints independently. Every party gets the same
                calculation.
              </p>
            </div>
          )}
          <div className="external-links">
            <a
              href="https://keeptradecut.com/trade-calculator"
              target="_blank"
              rel="noreferrer"
            >
              Open in KeepTradeCut <ExternalLink size={13} />
            </a>
            <a href="https://fantasycalc.com" target="_blank" rel="noreferrer">
              FantasyCalc <ExternalLink size={13} />
            </a>
            <a
              href="https://www.fantasypros.com/nfl/"
              target="_blank"
              rel="noreferrer"
            >
              FantasyPros <ExternalLink size={13} />
            </a>
            <a
              href="https://dynasty-daddy.com"
              target="_blank"
              rel="noreferrer"
            >
              Dynasty Daddy <ExternalLink size={13} />
            </a>
          </div>
          <p className="fine">
            External reference sites. No KTC data is scraped or reproduced.
            Nexus grades are independent heuristics, never official provider
            grades.
          </p>
        </section>
      </div>
    </>
  );
}
export function DraftLab(p: ViewProps) {
  const d = p.season.drafts[0],
    [pickNo, setPickNo] = useState(1),
    [alternative, setAlternative] = useState(""),
    [result, setResult] = useState<any>(null);
  useEffect(() => {
    setPickNo(1);
    setAlternative("");
    setResult(null);
  }, [p.season.league.season]);
  if (!d) return <Note>No draft returned by Sleeper.</Note>;
  const chosen = d.picks.find((x) => x.pick_no === pickNo),
    candidates = d.picks.filter((x) => x.pick_no >= pickNo);
  return (
    <>
      <section className="panel">
        <Section
          eyebrow="THE ACTUAL DRAFT"
          title={`${p.season.league.season} draft board`}
          aside={<Badge tone="green">{d.picks.length} VERIFIED PICKS</Badge>}
        />
        <div className="draft-board">
          {d.picks.map((x) => (
            <button
              className={
                x.pick_no === pickNo ? "draft-pick selected" : "draft-pick"
              }
              key={x.pick_no}
              onClick={() => {
                setPickNo(x.pick_no);
                setAlternative("");
                setResult(null);
              }}
            >
              <small>
                {x.round}.{String(x.draft_slot).padStart(2, "0")}{" "}
                <span>#{x.pick_no}</span>
              </small>
              <b>{p.snapshot.players[x.player_id]?.full_name || x.player_id}</b>
              <span>
                {p.snapshot.players[x.player_id]?.position} ·{" "}
                {teamName(p.season, x.roster_id)}
              </span>
            </button>
          ))}
        </div>
        <Audit
          data={{
            source: `https://api.sleeper.app/v1/draft/${d.draft_id}/picks`,
            updatedAt: p.snapshot.updatedAt,
            slotToOriginalRoster: d.slot_to_roster_id,
            picks: d.picks,
          }}
        />
      </section>
      <div className="two-column">
        <section className="panel">
          <Section
            eyebrow="VERIFIED AVAILABILITY ONLY"
            title={`What if at pick ${pickNo}?`}
          />
          <p>
            Actual pick:{" "}
            <strong>
              {chosen
                ? p.snapshot.players[chosen.player_id]?.full_name
                : "Unknown"}
            </strong>
            .
          </p>
          <label>
            Alternative still available at this slot
            <select
              aria-label="Draft alternative"
              value={alternative}
              onChange={(e) => setAlternative(e.target.value)}
            >
              <option value="">Choose from later actual selections…</option>
              {candidates.map((x) => (
                <option value={x.player_id} key={x.pick_no}>
                  {p.snapshot.players[x.player_id]?.full_name || x.player_id} ·
                  selected #{x.pick_no}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={!alternative}
            onClick={async () => {
              try {
                setResult(
                  await api("/api/draft", {
                    season: p.season.league.season,
                    draftId: d.draft_id,
                    pickNo,
                    playerId: alternative,
                  }),
                );
              } catch (e) {
                p.notify(String(e));
              }
            }}
          >
            Compare observed scoring <ArrowRight size={15} />
          </button>
          <Note>
            Draft trade-up/down execution and full alternative roster lineage
            are not modeled. This comparison verifies availability and reports
            individual observed scores, without assigning hypothetical team
            wins.
          </Note>
        </section>
        <section className="panel">
          <Section
            eyebrow="HYPOTHETICAL · NOT TEAM POINTS"
            title="Opportunity cost"
          />
          {result ? (
            <>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>WEEK</th>
                      <th>ACTUAL PLAYER</th>
                      <th>ALTERNATIVE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.weeks.map((w: any) => (
                      <tr key={w.week}>
                        <td>{w.week}</td>
                        <td>{fmt(w.actualPlayerPoints)}</td>
                        <td>{fmt(w.alternativePlayerPoints)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Audit data={result} />
            </>
          ) : (
            <p className="empty">
              Choose an actual slot and a verified available alternative.
            </p>
          )}
        </section>
      </div>
      <section className="panel">
        <Section
          eyebrow="LOTTERY IS SEPARATE FROM PLAYOFF SEEDS"
          title="Draft lottery"
        />
        <Lottery p={p} />
      </section>
    </>
  );
}
function Lottery({ p }: { p: ViewProps }) {
  const [text, setText] = useState(""),
    [result, setResult] = useState<any>(null);
  return (
    <>
      <Note>
        The Sleeper settings do not expose this league's lottery weights. No
        official pick probabilities are claimed. Enter explicit hypothetical
        weights below, or have the administrator record confirmed rules.
      </Note>
      <label>
        Hypothetical roster weights (JSON)
        <textarea
          placeholder={'{"1": 5, "2": 3, "3": 1}'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <button
        className="secondary"
        onClick={async () => {
          try {
            setResult(await api("/api/lottery", { weights: JSON.parse(text) }));
          } catch (e) {
            p.notify(String(e));
          }
        }}
      >
        Simulate weighted draw
      </button>
      {result && (
        <Audit
          title="Lottery results · 10,000 hypothetical draws"
          data={result}
        />
      )}
    </>
  );
}
export function History(p: ViewProps) {
  const [query, setQuery] = useState(""),
    [replayResult, setReplayResult] = useState<any>(null),
    [provenance, setProvenance] = useState<any>(null),
    [a, setA] = useState(1),
    [b, setB] = useState(2);
  useEffect(() => {
    api("/api/provenance")
      .then(setProvenance)
      .catch((e) => p.notify(String(e)));
    setReplayResult(null);
  }, [p.snapshot.contentHash, p.season.league.season]);
  const ts = [...p.season.transactions].reverse().filter((t) => {
    const text = [
      t.transaction_id,
      t.type,
      ...Object.keys(t.adds || {}).map(
        (id) => p.snapshot.players[id]?.full_name || id,
      ),
    ]
      .join(" ")
      .toLowerCase();
    return text.includes(query.toLowerCase());
  });
  const champion = p.season.winnersBracket.find((x) => x.p === 1)?.w;
  const allScores = Object.entries(p.season.weeks)
    .filter(([w]) => +w <= completedWeek(p.season))
    .flatMap(([, ms]) =>
      ms.map((m) => score(m)).filter((v): v is number => v !== null),
    );
  return (
    <>
      <div className="overview-strip">
        <div>
          <span className="metric-label">CHAMPION</span>
          <strong>
            {champion ? teamName(p.season, champion) : "Undecided"}
          </strong>
          <small>Actual winner from playoff bracket</small>
        </div>
        <div>
          <span className="metric-label">OBSERVED SCORES</span>
          <strong>{allScores.length}</strong>
          <small>Through finalized week {completedWeek(p.season)}</small>
        </div>
        <div>
          <span className="metric-label">MEAN WEEKLY SCORE</span>
          <strong>{fmt(mean(allScores))}</strong>
          <small>Includes returned postseason records</small>
        </div>
        <div>
          <span className="metric-label">HIGHEST SCORE</span>
          <strong>{fmt(Math.max(...allScores))}</strong>
          <small>Observed official team total</small>
        </div>
      </div>
      <section className="panel">
        <Section
          eyebrow="RAW RECORDS, NOT PRIOR CHAT ASSUMPTIONS"
          title="Transaction timeline"
          aside={
            <input
              aria-label="Search transactions"
              placeholder="Search player, trade, or ID…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          }
        />
        <div className="timeline">
          {ts.slice(0, 80).map((t) => (
            <div className="transaction" key={t.transaction_id}>
              <div className="transaction-meta">
                <Badge tone={t.type === "trade" ? "purple" : "muted"}>
                  {t.type.toUpperCase()}
                </Badge>
                <small>
                  {time(new Date(t.status_updated || t.created).toISOString())}{" "}
                  · {t.status}
                </small>
              </div>
              <div>
                {Object.entries(t.adds || {}).map(([id, rid]) => (
                  <span className="asset-chip" key={id}>
                    {p.snapshot.players[id]?.full_name || id}
                    <small> → {teamName(p.season, rid)}</small>
                  </span>
                ))}
                {t.draft_picks?.length > 0 && (
                  <span className="asset-chip">
                    {t.draft_picks.length} draft picks
                  </span>
                )}
              </div>
              <div className="transaction-actions">
                <Audit title={`Raw transaction ${t.transaction_id}`} data={t} />
                {t.type === "trade" && t.status === "complete" && (
                  <button
                    className="text-btn"
                    onClick={async () => {
                      try {
                        setReplayResult(
                          await api(
                            `/api/replay?season=${p.season.league.season}&transaction=${t.transaction_id}`,
                          ),
                        );
                        p.notify(
                          "Player-only replay loaded below the timeline.",
                        );
                      } catch (e) {
                        p.notify(String(e));
                      }
                    }}
                  >
                    Replay trade <ArrowRight size={13} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="fine">
          Showing {Math.min(80, ts.length)} of {ts.length} matches. Search
          narrows the complete stored transaction history.
        </p>
      </section>
      {replayResult && (
        <section className="panel">
          <Section
            eyebrow="ACTUAL STARTS / EQUAL HINDSIGHT COUNTERFACTUALS"
            title="Trade replay"
          />
          <Note>{replayResult.method}</Note>
          {replayResult.results.map((r: any) => (
            <div key={r.id}>
              <h3>{r.name}</h3>
              <p className="teal">
                +{r.swing?.gained} gained / −{r.swing?.lost} lost / net{" "}
                {r.swing?.net} modeled wins · {r.unavailable.length} excluded
                weeks
              </p>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>WEEK</th>
                      <th>A: ACTUAL</th>
                      <th>B: OPTIMAL WITH</th>
                      <th>C: OPTIMAL WITHOUT</th>
                      <th>B − C</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.weekly.map((w: any) => (
                      <tr key={w.week}>
                        <td>{w.week}</td>
                        <td>{fmt(w.actual)}</td>
                        <td>{fmt(w.withTrade)}</td>
                        <td>{fmt(w.withoutTrade)}</td>
                        <td>{fmt(w.delta)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          <Note>
            D: plausible-start counterfactual unavailable. Future-pick players
            and later seasons are not automatically credited. Historical
            reserve/taxi eligibility is unverified.
          </Note>
          <Audit data={replayResult} />
        </section>
      )}
      <section className="panel">
        <Section
          eyebrow="ORIGINAL OWNER → TRANSFERS → DRAFTED PLAYER"
          title="Pick provenance"
        />
        {provenance ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>ASSET</th>
                    <th>OBSERVED CHAIN</th>
                    <th>LAST OWNER</th>
                    <th>SELECTION</th>
                    <th>ISSUES</th>
                  </tr>
                </thead>
                <tbody>
                  {provenance.picks.map((x: any) => (
                    <tr key={x.id}>
                      <td>
                        {x.season} R{x.round} · original #{x.originalOwner}
                      </td>
                      <td>
                        {x.transfers
                          .map((t: any) => `${t.from} → ${t.to}`)
                          .join(" · ")}
                      </td>
                      <td>#{x.lastKnownOwner}</td>
                      <td>
                        {x.selection
                          ? `${x.selection.name} (#${x.selection.pickNo})`
                          : "Not selected / unresolved"}
                      </td>
                      <td>
                        {x.issues.length
                          ? x.issues.join("; ")
                          : "No observed chain gaps"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Audit data={provenance.picks} />
          </>
        ) : (
          <p>Loading original source chains…</p>
        )}
      </section>
      <section className="panel">
        <Section eyebrow="HEAD TO HEAD" title="Rivalry report" />
        <div className="form-grid">
          {[
            [a, setA],
            [b, setB],
          ].map(([v, set], i) => (
            <label key={i}>
              Team {i + 1}
              <select
                value={v as number}
                onChange={(e) => (set as (n: number) => void)(+e.target.value)}
              >
                {p.season.rosters.map((r) => (
                  <option key={r.roster_id} value={r.roster_id}>
                    {teamName(p.season, r.roster_id)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        {Object.entries(p.season.weeks)
          .filter(([w]) => +w <= completedWeek(p.season))
          .flatMap(([w, ms]) => {
            const x = ms.find((m) => m.roster_id === a),
              y = ms.find((m) => m.roster_id === b);
            return x &&
              y &&
              a !== b &&
              x.matchup_id != null &&
              x.matchup_id === y.matchup_id
              ? [
                  <div className="player-row" key={w}>
                    <span>Week {w}</span>
                    <span>
                      {fmt(score(x))} — {fmt(score(y))}
                    </span>
                  </div>,
                ]
              : [];
          })}
        <Audit
          title="Actual playoff brackets"
          data={{
            winners: p.season.winnersBracket,
            losers: p.season.losersBracket,
          }}
        />
      </section>
    </>
  );
}
export function Waivers(p: ViewProps) {
  const claims = p.season.transactions.filter(
      (t) => t.type === "waiver" && t.status === "complete",
    ),
    totals = p.season.rosters
      .map((r) => ({
        id: r.roster_id,
        name: teamName(p.season, r.roster_id),
        used: r.settings.waiver_budget_used,
        remaining:
          p.season.league.settings.waiver_budget -
          r.settings.waiver_budget_used,
      }))
      .sort((a, b) => b.used - a.used);
  const pickups = claims
    .flatMap((t) =>
      Object.entries(t.adds || {}).map(([id, owner]) => {
        const nextDrop = p.season.transactions
          .filter(
            (x) =>
              x.status === "complete" &&
              (x.status_updated || x.created) >
                (t.status_updated || t.created) &&
              x.drops?.[id] === owner,
          )
          .sort(
            (a, b) =>
              (a.status_updated || a.created) - (b.status_updated || b.created),
          )[0];
        const later = Object.entries(p.season.weeks)
          .filter(
            ([w]) =>
              +w > t.leg &&
              +w <= completedWeek(p.season) &&
              (!nextDrop || +w < nextDrop.leg),
          )
          .map(([w, ms]) => {
            const m = ms.find((m) => m.roster_id === owner);
            return {
              week: +w,
              started: !!m?.starters.includes(id),
              points: m?.players_points?.[id] ?? null,
            };
          });
        return {
          t,
          id,
          owner,
          later,
          starterPoints: round(
            later
              .filter((x) => x.started && x.points !== null)
              .reduce((sum, x) => sum + x.points!, 0),
          ),
          missing: later.filter((x) => x.started && x.points === null).length,
        };
      }),
    )
    .sort((a, b) => b.starterPoints - a.starterPoints);
  return (
    <>
      <section className="panel">
        <Section eyebrow="VERIFIED BUDGETS" title="FAAB spending board" />
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>TEAM</th>
                <th>SPENT</th>
                <th>REMAINING</th>
                <th>USAGE</th>
              </tr>
            </thead>
            <tbody>
              {totals.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>${r.used}</td>
                  <td className="teal">${r.remaining}</td>
                  <td>
                    <div className="bar-track">
                      <span
                        style={{
                          width:
                            (r.used / p.season.league.settings.waiver_budget) *
                              100 +
                            "%",
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Audit
          data={{
            formula:
              "Remaining = annual league waiver budget − roster waiver_budget_used. Traded FAAB allocation may require a commissioner correction if Sleeper roster budget diverges.",
            rows: totals,
            settings: p.season.league.settings,
          }}
        />
      </section>
      <section className="panel">
        <Section
          eyebrow="SUCCESSFUL CLAIMS · HISTORICAL CONTRIBUTION"
          title="What the waiver wire produced"
        />
        <Note>
          Counts points in submitted starting lineups after each acquisition
          while observed on the acquiring roster. This is descriptive scoring,
          not causal wins or value above replacement. Hidden competing bids and
          future-role predictions are unavailable.
        </Note>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>PLAYER</th>
                <th>MANAGER</th>
                <th>WEEK</th>
                <th>WINNING BID</th>
                <th>LATER STARTER POINTS</th>
                <th>MISSING</th>
              </tr>
            </thead>
            <tbody>
              {pickups.slice(0, 75).map((x) => (
                <tr key={x.t.transaction_id + x.id}>
                  <td>{p.snapshot.players[x.id]?.full_name || x.id}</td>
                  <td>{teamName(p.season, x.owner)}</td>
                  <td>{x.t.leg}</td>
                  <td>
                    {x.t.settings?.waiver_bid == null
                      ? "—"
                      : "$" + x.t.settings.waiver_bid}
                  </td>
                  <td>{fmt(x.starterPoints)}</td>
                  <td>{x.missing}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Audit
          data={pickups.map((x) => ({
            transaction: x.t.transaction_id,
            player: x.id,
            roster: x.owner,
            observations: x.later,
          }))}
        />
      </section>
    </>
  );
}
export function ChatGPT(p: ViewProps) {
  const [prompt, setPrompt] = useState(""),
    [settings, setSettings] = useState<any>(null),
    [context, setContext] = useState("league"),
    [saved, setSaved] = useState<any[]>([]);
  useEffect(() => {
    api("/api/settings")
      .then(setSettings)
      .catch((e) => p.notify(String(e)));
    if (p.user.role !== "guest")
      api("/api/scenarios")
        .then(setSaved)
        .catch((e) => p.notify(String(e)));
  }, []);
  const copy = async () => {
    try {
      const x = await api("/api/prompt", {
        season: p.season.league.season,
        context:
          context === "team"
            ? { rosterId: p.team }
            : context === "matchup"
              ? { week: p.week, rosterId: p.team }
              : { scope: "all league teams" },
      });
      setPrompt(x.prompt);
      await navigator.clipboard.writeText(x.prompt);
      p.notify("Impartial prompt copied with the public league reference.");
    } catch (e) {
      p.notify(String(e));
    }
  };
  return (
    <>
      <section className="chat-hero panel">
        <div className="chat-icon">
          <Shield size={35} />
        </div>
        <Badge tone="green">YOUR ACCOUNT. INDEPENDENT ANALYSIS.</Badge>
        <h2>
          Take the evidence
          <br />
          to your own ChatGPT.
        </h2>
        <p>
          A standalone prompt that evaluates every team by the same standard.
          <br />
          Your subscription, your limits. Zero LLM API calls from this app.
        </p>
        <div className="button-row">
          <button className="primary" onClick={copy}>
            <Clipboard size={16} /> Copy impartial ChatGPT prompt
          </button>
          <a
            className="secondary"
            href={`/api/export?season=${p.season.league.season}`}
          >
            <Download size={16} /> Download league context
          </a>
        </div>
        <div className="segmented">
          <button
            className={context === "league" ? "active" : ""}
            onClick={() => setContext("league")}
          >
            Whole league
          </button>
          <button
            className={context === "team" ? "active" : ""}
            onClick={() => setContext("team")}
          >
            Roster {p.team}
          </button>
          <button
            className={context === "matchup" ? "active" : ""}
            onClick={() => setContext("matchup")}
          >
            Week {p.week} matchup
          </button>
        </div>
      </section>
      <div className="two-column">
        <section className="panel">
          <Section
            eyebrow="HONEST ACCESS STATUS"
            title="One prompt. Real boundaries."
          />
          {settings?.referenceUrl ? (
            <>
              <Badge tone="green">PUBLIC REFERENCE VERIFIED</Badge>
              <p>
                <a href={settings.referenceUrl}>{settings.referenceUrl}</a>
              </p>
              <p>This URL is included inside the copied prompt.</p>
            </>
          ) : (
            <>
              <Badge tone="amber">
                PUBLISH / AUTHORIZE TO ENABLE PUBLIC REFERENCE
              </Badge>
              <p>
                Your private league database stays private. The copy button
                provides analyst instructions and explicitly explains the access
                limitation. Use the permitted JSON export in your own ChatGPT if
                its tools cannot retrieve Sleeper.
              </p>
            </>
          )}
          <Note>
            A copied prompt cannot create browsing permissions, connect a
            private GitHub repository, install a plugin, or remove account
            limits. Clean-member-account browsing has not been authorized or
            tested.
          </Note>
          <p>
            Optional read-only MCP is available for compatible
            token-authenticated clients. Ordinary ChatGPT integration may
            require OAuth and account/admin approval; support is not presumed.
          </p>
        </section>
        <section className="panel">
          <Section
            eyebrow="THE IMPARTIALITY CHARTER"
            title="Accuracy over affirmation"
          />
          <ul className="charter">
            <li>Evaluate every trade party independently.</li>
            <li>Separate facts, projections, hypotheticals and opinion.</li>
            <li>Never invent scores, grades, injuries or probabilities.</li>
            <li>Use equal lineup rules and account for roster capacity.</li>
            <li>Verify pick provenance and source freshness.</li>
            <li>
              Give counterarguments and conditions that reverse the advice.
            </li>
            <li>State when evidence is missing or inaccessible.</li>
          </ul>
        </section>
      </div>
      {prompt && (
        <section className="panel">
          <Section eyebrow="READY TO PASTE" title="Your complete prompt" />
          <textarea
            className="prompt-preview"
            aria-label="Generated impartial prompt"
            readOnly
            value={prompt}
          />
          <button
            className="text-btn"
            onClick={() =>
              download("MEMBER_CHATGPT_PROMPT.md", prompt, "text/markdown")
            }
          >
            Download prompt Markdown
          </button>
        </section>
      )}
      <section className="panel">
        <Section
          eyebrow="VISIBLE ONLY TO YOUR ACCOUNT"
          title="Saved scenarios & watchlists"
        />
        {saved.length ? (
          saved.map((x) => (
            <div className="saved-item" key={x.id}>
              <strong>{x.name}</strong>
              <small>{time(x.created_at)}</small>
              <Audit title="View saved inputs" data={x.body} />
              <button
                className="text-btn"
                onClick={async () => {
                  await api("/api/scenarios/" + x.id, undefined, "DELETE");
                  setSaved(saved.filter((y) => y.id !== x.id));
                }}
              >
                Delete
              </button>
            </div>
          ))
        ) : (
          <p className="empty">
            {p.user.role === "guest"
              ? "Sign in to keep scenarios and watchlists private to your account."
              : "No saved private scenarios yet."}
          </p>
        )}
      </section>
    </>
  );
}
export function Admin(p: ViewProps) {
  const [settings, setSettings] = useState<any>(null),
    [members, setMembers] = useState<any[]>([]),
    [provenance, setProvenance] = useState<any>(null),
    [note, setNote] = useState(""),
    [validated, setValidated] = useState(false),
    [reseed, setReseed] = useState(false),
    [invite, setInvite] = useState(""),
    [role, setRole] = useState("manager"),
    [rosterId, setRosterId] = useState(""),
    [consent, setConsent] = useState(false);
  const admin = p.user.role === "admin";
  async function reload() {
    setSettings(await api("/api/settings?season=" + p.season.league.season));
    setProvenance(await api("/api/provenance"));
    if (admin) setMembers(await api("/api/admin/members"));
  }
  useEffect(() => {
    reload().catch((e) => p.notify(String(e)));
  }, [p.season.league.season]);
  useEffect(() => {
    if (settings) {
      setNote(settings.rules.note);
      setValidated(settings.rules.validated);
      setReseed(settings.rules.reseed);
    }
  }, [settings]);
  async function act(url: string, body: unknown) {
    try {
      const r = await api(url, body);
      p.notify(r.note || "Saved.");
      await reload();
      return r;
    } catch (e) {
      p.notify(String(e));
      return null;
    }
  }
  return (
    <>
      <section className="panel">
        <Section
          eyebrow="SYSTEM HEALTH & AUDITABILITY"
          title="Sources you can inspect"
        />
        <div className="health-grid">
          <div>
            <Badge
              tone={settings?.sync?.status === "success" ? "green" : "amber"}
            >
              {settings?.sync?.status || "No sync status"}
            </Badge>
            <p>
              {settings?.sync?.checkedAt
                ? time(settings.sync.checkedAt)
                : "Local check unavailable"}
            </p>
            <small>
              Last upstream check · {settings?.sync?.calls ?? "—"} calls
            </small>
          </div>
          <div>
            <Badge>ZERO LLM CALLS</Badge>
            <p>No AI SDK, API keys or hosted chat</p>
          </div>
          <div>
            <Badge tone="purple">{p.snapshot.market.status}</Badge>
            <p>
              <SourceLink />
            </p>
            <small>{p.snapshot.market.baseline}</small>
          </div>
        </div>
        {admin && (
          <button
            className="secondary"
            onClick={() => act("/api/admin/sync", {})}
          >
            <RefreshCw size={15} /> Refresh upstream sources
          </button>
        )}
        <button className="text-btn" onClick={reload}>
          Check refresh status
        </button>
        <ul className="limitations">
          {p.snapshot.coverage.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Audit
          title="Every source URL, hash & ingestion timestamp"
          data={p.snapshot.sources}
        />
        <Audit
          title="Verified season settings and scoring"
          data={{
            settings: p.season.league.settings,
            scoring: p.season.league.scoring_settings,
            positions: p.season.league.roster_positions,
          }}
        />
      </section>
      {admin && (
        <>
          <div className="two-column">
            <section className="panel">
              <Section
                eyebrow="ADMINISTRATOR RULE CONFIRMATION"
                title="Seeding assumptions"
              />
              <Note>
                Only confirm after checking this league's actual bylaws. Default
                support is record → PF → higher PA, random residual tie,
                standard single-week bracket. Custom divisions and median-game
                rules return unavailable odds.
              </Note>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={validated}
                  onChange={(e) => setValidated(e.target.checked)}
                />{" "}
                I verified these are the official league rules
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={reseed}
                  onChange={(e) => setReseed(e.target.checked)}
                />{" "}
                Reseed the remaining playoff teams each round
              </label>
              <label>
                Evidence / commissioner rule note
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <button
                className="primary"
                onClick={() =>
                  act("/api/admin/rules", {
                    season: p.season.league.season,
                    rules: {
                      validated,
                      reseed,
                      divisions: false,
                      tiebreaker: "wins-pf",
                      note,
                    },
                  })
                }
              >
                Save audited rule configuration
              </button>
            </section>
            <section className="panel">
              <Section
                eyebrow="INVITATION-ONLY BY DEFAULT"
                title="Member access"
              />
              <label>
                Role
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="manager">Invited manager</option>
                  <option value="viewer">Read-only viewer</option>
                </select>
              </label>
              <label>
                Optional roster binding
                <select
                  value={rosterId}
                  onChange={(e) => setRosterId(e.target.value)}
                >
                  <option value="">No team binding</option>
                  {p.season.rosters.map((r) => (
                    <option key={r.roster_id} value={r.roster_id}>
                      {teamName(p.season, r.roster_id)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="secondary"
                onClick={async () => {
                  const r = await act("/api/admin/invite", {
                    role,
                    rosterId: rosterId ? +rosterId : null,
                  });
                  if (r) setInvite(r.token);
                }}
              >
                Create one-time invitation
              </button>
              {invite && (
                <label>
                  Private invite token · never paste into ChatGPT
                  <input readOnly value={invite} />
                </label>
              )}
              {members.map((m) => (
                <div className="player-row" key={m.id}>
                  <span>
                    {m.username}
                    <small>
                      {m.role} · {m.revoked ? "revoked" : "active"}
                    </small>
                  </span>
                  {m.id !== p.user.id && !m.revoked && (
                    <button
                      className="text-btn"
                      onClick={() => act("/api/admin/revoke", { id: m.id })}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </section>
          </div>
          <section className="panel">
            <Section
              eyebrow="EXPLICIT PUBLICATION CONSENT"
              title="Optional anonymous reference"
            />
            <p>
              The dashboard and GitHub repository are public. These controls apply only to the optional anonymous gateway. Its approved subset: anonymous roster IDs, league scoring/slots,
              standings, player names and weekly fantasy scores. Excludes owner
              identifiers, owner names, invitations, private scenarios, auth
              data and raw message metadata.
            </p>
            <Badge tone={settings?.publicEnabled ? "green" : "amber"}>
              {settings?.publicEnabled ? "ANONYMOUS GATEWAY ENABLED" : "ANONYMOUS GATEWAY DISABLED"}
            </Badge>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />{" "}
              I authorize publishing this anonymized subset on the configured
              HTTPS host
            </label>
            <div className="button-row">
              <button
                className="primary"
                disabled={!consent}
                onClick={() =>
                  act("/api/admin/public", {
                    enabled: true,
                    consent: "PUBLISH ANONYMIZED READ-ONLY LEAGUE FACTS",
                  })
                }
              >
                Publish & verify reference
              </button>
              <button
                className="secondary"
                onClick={() => act("/api/admin/public", { enabled: false })}
              >
                Disable anonymous gateway
              </button>
            </div>
            <p className="fine">
              Requires a deployed HTTPS APP_ORIGIN. Publication is verified
              before the URL appears in member prompts. Revocation stops future
              retrieval; copies already downloaded cannot be recalled.
            </p>
          </section>
        </>
      )}
      <section className="panel">
        <Section
          eyebrow="STABLE SLEEPER USER IDS · NEVER NAME MATCHING"
          title="Ownership across seasons"
        />
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>USER ID</th>
                <th>YEAR / ROSTER / DISPLAY NAME</th>
                <th>MAPPING</th>
              </tr>
            </thead>
            <tbody>
              {provenance?.owners.map((o: any) => (
                <tr key={o.userId}>
                  <td>{o.userId}</td>
                  <td>
                    {o.seasons
                      .map((s: any) => `${s.season}: #${s.rosterId} ${s.name}`)
                      .join(" / ")}
                  </td>
                  <td>
                    {o.needsConfirmation
                      ? "Admin review required"
                      : "Stable ID match"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {admin && (
          <IdentityForm p={p} owners={provenance?.owners || []} act={act} />
        )}
      </section>
      <section className="panel">
        <Section eyebrow="PRIVACY" title="Your league, on your terms" />
        <p>
          League records and source archives are publicly available with the
          league owner's approval. Password hashes, session hashes, account
          roles and saved scenarios stay private. We do not collect advertising
          analytics, payments, hidden league messages, email addresses or LLM
          prompts from a hosted chat. Local source archives are included in the
          public GitHub repository. Only administrators can manage member access
          or change publication settings.
        </p>
        <p>
          Retain source records to audit corrections. Account removal/revocation
          invalidates sessions. Exported files are under the recipient's
          control. Contact your league administrator for deletion requests.
        </p>
      </section>
    </>
  );
}
function IdentityForm({
  p,
  owners,
  act,
}: {
  p: ViewProps;
  owners: any[];
  act: (u: string, b: unknown) => Promise<any>;
}) {
  const [id, setId] = useState(""),
    [note, setNote] = useState("");
  return (
    <details>
      <summary>Record an ownership confirmation or ambiguity</summary>
      <label>
        Sleeper user
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Select user…</option>
          {owners.map((o) => (
            <option key={o.userId} value={o.userId}>
              {o.userId}
            </option>
          ))}
        </select>
      </label>
      <label>
        Evidence / correction note
        <textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button
        className="secondary"
        disabled={!id || note.length < 10}
        onClick={() => act("/api/admin/identity", { userId: id, note })}
      >
        Record confirmation
      </button>
    </details>
  );
}
