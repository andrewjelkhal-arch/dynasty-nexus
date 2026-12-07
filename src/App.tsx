import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowDownUp,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  Clipboard,
  Download,
  GitBranch,
  LayoutDashboard,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import type { Snapshot, Season, Matchup } from "../shared/types.ts";
import {
  completedWeek,
  lineupReport,
  mean,
  pairs,
  playerScore,
  round,
  score,
  scoreAudit,
  slots,
  standings,
  teamName,
} from "../shared/analytics.ts";
import { valueFor } from "../shared/trades.ts";
import {
  api,
  Audit,
  Avatar,
  Badge,
  download,
  fmt,
  Modal,
  Note,
  pct,
  Section,
  SourceLink,
  time,
} from "./ui.tsx";
import {
  TradeCenter,
  DraftLab,
  History,
  Waivers,
  ChatGPT,
  Admin,
} from "./labs.tsx";
export type ViewProps = {
  snapshot: Snapshot;
  season: Season;
  week: number;
  team: number;
  setTeam: (id: number) => void;
  notify: (text: string) => void;
  user: any;
};
const nav = [
  ["overview", "League overview", LayoutDashboard],
  ["standings", "Standings & power", BarChart3],
  ["playoffs", "Playoff race", Trophy],
  ["team", "Team & lineup lab", Users],
  ["trade", "Trade center", ArrowDownUp],
  ["draft", "Draft lab", Target],
  ["history", "League history", BookOpen],
  ["waivers", "Waiver & FAAB lab", Wallet],
  ["chatgpt", "Your ChatGPT", Sparkles],
  ["admin", "Settings & sources", Settings],
] as const;
const guest = { id: null, username: "Guest", role: "guest", roster_id: null };
export default function App() {
  const [user, setUser] = useState<any>(undefined),
    [dashboardPublic, setDashboardPublic] = useState(false),
    [showLogin, setShowLogin] = useState(false),
    [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [seasonYear, setSeasonYear] = useState("2026"),
    [week, setWeek] = useState(13),
    [team, setTeam] = useState(1),
    [view, setView] = useState("overview"),
    [toast, setToast] = useState(""),
    [error, setError] = useState("");
  const notify = (text: string) => {
    setToast(text);
    setTimeout(() => setToast(""), 7000);
  };
  async function refresh() {
    try {
      const s = await api("/api/snapshot");
      setSnapshot(s);
    } catch (e) {
      setError(String(e));
    }
  }
  useEffect(() => {
    Promise.all([api("/api/auth/me"), api("/api/access")])
      .then(([account, access]) => {
        setDashboardPublic(access.dashboardPublic);
        setUser(account || (access.dashboardPublic ? guest : null));
      })
      .catch((e) => setError(String(e)));
  }, []);
  useEffect(() => {
    if (user) {
      api("/api/snapshot")
        .then((s) => {
          setSnapshot(s);
          setSeasonYear(s.state.season);
          setWeek(s.state.week);
          if (user.roster_id) setTeam(user.roster_id);
        })
        .catch((e) => setError(String(e)));
      const timer = setInterval(refresh, 60000);
      return () => clearInterval(timer);
    }
  }, [user]);
  if (user === undefined)
    return (
      <div className="loading">
        <span className="brand-mark">N</span>
        <p>Connecting to your league…</p>
        {error && <p>{error}</p>}
      </div>
    );
  if (!user || showLogin)
    return (
      <Login
        onLogin={(account) => {
          setUser(account);
          setShowLogin(false);
        }}
        onCancel={
          dashboardPublic
            ? () => {
                setShowLogin(false);
                setUser(guest);
              }
            : undefined
        }
      />
    );
  if (!snapshot)
    return (
      <div className="loading">
        <h1>Dynasty Nexus</h1>
        <p>{error || "Loading verified league snapshot…"}</p>
        <button onClick={refresh}>Retry</button>
      </div>
    );
  const season = snapshot.seasons.find((s) => s.league.season === seasonYear)!;
  const props = { snapshot, season, week, team, setTeam, notify, user };
  const age = (Date.now() - new Date(snapshot.updatedAt).getTime()) / 60000;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setView("overview")}>
          <span className="brand-mark">N</span>
          <span>
            DYNASTY
            <strong>
              NEXUS<span className="v4"> / 04</span>
            </strong>
          </span>
        </a>
        <div className="league-label">
          <span className="live-dot" /> DYNASTY WARRIORS{" "}
          <span>
            {dashboardPublic ? "OPEN LEAGUE DASHBOARD" : "MEMBER WORKSPACE"}
          </span>
        </div>
        <nav aria-label="Main navigation">
          {nav.map(([key, label, Icon]) => (
            <button
              key={key}
              className={view === key ? "nav-item active" : "nav-item"}
              onClick={() => setView(key)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {key === "chatgpt" && <span className="tiny-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="integrity">
            <Shield size={17} />
            <div>
              Evidence over opinion<small>Real sources. Equal standards.</small>
            </div>
          </div>
          <button
            className="user-pill"
            aria-label={user.role === "guest" ? "Member sign in" : "Sign out"}
            onClick={async () => {
              if (user.role === "guest") {
                setShowLogin(true);
                return;
              }
              await api("/api/auth/logout", {});
              setUser(dashboardPublic ? guest : null);
              setSnapshot(null);
            }}
          >
            <span className="user-circle">
              {user.username[0].toUpperCase()}
            </span>
            <span>
              {user.role === "guest" ? "Member sign in" : user.username}
              <small>
                {user.role === "guest"
                  ? "Browsing without an account"
                  : user.role}
              </small>
            </span>
            <LogOut size={15} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            League workspace <ChevronRight size={12} />
            <strong>{season.league.season}</strong>
          </div>
          <div className="top-controls">
            <label className="sr-only" htmlFor="season">
              Season
            </label>
            <select
              id="season"
              value={seasonYear}
              onChange={(e) => {
                setSeasonYear(e.target.value);
                setWeek(
                  e.target.value === snapshot.state.season
                    ? snapshot.state.week
                    : 14,
                );
              }}
            >
              {snapshot.seasons.map((s) => (
                <option key={s.league.season} value={s.league.season}>
                  {s.league.season} season
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="week">
              Week
            </label>
            <select
              id="week"
              value={week}
              onChange={(e) => setWeek(+e.target.value)}
            >
              {Array.from({ length: 18 }, (_, i) => (
                <option key={i} value={i + 1}>
                  Week {i + 1}
                </option>
              ))}
            </select>
            <button
              aria-label={user.role === "guest" ? "Member sign in" : "Sign out"}
              className="icon-btn mobile-signout"
              onClick={async () => {
                if (user.role === "guest") {
                  setShowLogin(true);
                  return;
                }
                await api("/api/auth/logout", {});
                setUser(dashboardPublic ? guest : null);
                setSnapshot(null);
              }}
            >
              <LogOut size={15} />
            </button>
            <button
              aria-label="Reload last synced snapshot"
              className="icon-btn"
              onClick={async () => {
                await refresh();
                notify(
                  "Loaded the latest saved snapshot. Admin settings can refresh upstream sources.",
                );
              }}
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                <span className="live-dot" /> {season.league.name}
              </p>
              <h1>
                {view === "overview"
                  ? "Every edge. In one place."
                  : nav.find((n) => n[0] === view)?.[1]}
              </h1>
              <p className="subtitle">
                12 teams <span>·</span> {season.league.scoring_settings.rec} PPR{" "}
                <span>·</span> Superflex <span>·</span>{" "}
                {season.league.settings.playoff_teams} playoff spots
              </p>
            </div>
            <button className="primary" onClick={() => setView("chatgpt")}>
              <Sparkles size={16} /> Ask your own ChatGPT{" "}
              <ArrowRight size={15} />
            </button>
          </div>
          <div className="freshness">
            <span className={age > 30 ? "status amber" : "status"}>
              {age > 30 ? "CACHED SNAPSHOT" : "SOURCE SNAPSHOT"}
            </span>
            <span>Synced {time(snapshot.updatedAt)}</span>
            <span className="freshness-end">
              Sleeper NFL week {snapshot.state.week}{" "}
              <span className="muted">· UTC recorded / Pacific displayed</span>
            </span>
          </div>
          {error && <Note>{error}</Note>}
          {view === "overview" && <Overview {...props} onView={setView} />}
          {view === "standings" && <Standings {...props} />}{" "}
          {view === "playoffs" && <Playoffs {...props} />}{" "}
          {view === "team" && <TeamLab {...props} />}{" "}
          {view === "trade" && <TradeCenter {...props} />}{" "}
          {view === "draft" && <DraftLab {...props} />}{" "}
          {view === "history" && <History {...props} />}{" "}
          {view === "waivers" && <Waivers {...props} />}{" "}
          {view === "chatgpt" && <ChatGPT {...props} />}{" "}
          {view === "admin" && <Admin {...props} />}
          <footer>
            <span>
              <Shield size={13} /> Independent analysis. Not affiliated with
              Sleeper.
            </span>
            <span>
              Facts / Projections / Hypotheticals are labeled throughout.
            </span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
    </div>
  );
}
function Login({
  onLogin,
  onCancel,
}: {
  onLogin: (u: any) => void;
  onCancel?: () => void;
}) {
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [token, setToken] = useState(""),
    [joining, setJoining] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="login-page">
      <div className="login-story">
        <span className="brand-mark">N</span>
        <p className="eyebrow">DYNASTY NEXUS / MEMBER SIGN IN</p>
        <h1>
          The league.
          <br />
          The long game.
          <br />
          <em>The whole picture.</em>
        </h1>
        <p>
          A command center built on real league records.
          <br />
          Every team. Every season. The same standard.
        </p>
        <div className="login-stats">
          <span>
            12<small>MANAGERS</small>
          </span>
          <span>
            2<small>VERIFIED SEASONS</small>
          </span>
          <span>
            0<small>HOSTED AI CALLS</small>
          </span>
        </div>
      </div>
      <div className="login-card">
        <Lock size={25} />
        <h2>
          {joining ? "Join your league workspace" : "Welcome to your league"}
        </h2>
        <p className="muted">
          Sign in to save private scenarios or manage the league. Browsing the
          dashboard does not require an account.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            try {
              if (joining) {
                await api("/api/auth/join", { username, password, token });
                setJoining(false);
                setError("Account created. Sign in with your new credentials.");
              } else
                onLogin(await api("/api/auth/login", { username, password }));
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          {joining && (
            <label>
              Private invite token
              <input
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
                autoComplete="off"
              />
            </label>
          )}
          <label>
            Username
            <input
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={joining ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={joining ? 14 : 1}
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary wide" type="submit">
            {joining ? "Create private account" : "Enter workspace"}{" "}
            <ArrowRight size={17} />
          </button>
        </form>
        <button className="text-btn" onClick={() => setJoining(!joining)}>
          {joining ? "Back to sign in" : "Have an invite? Join the league"}
        </button>
        <p className="privacy-small">
          League records are public. Passwords, invitations, member settings and
          saved scenarios remain protected.
        </p>
        {onCancel && (
          <button className="secondary wide" onClick={onCancel}>
            Continue without signing in
          </button>
        )}
      </div>
    </div>
  );
}
function Overview(p: ViewProps & { onView: (v: string) => void }) {
  const { season: s, snapshot, week } = p;
  const [selected, setSelected] = useState<Matchup[] | null>(null);
  const [baseline, setBaseline] = useState<any>(null);
  useEffect(() => {
    setBaseline(null);
    api("/api/model?season=" + s.league.season)
      .then(setBaseline)
      .catch(() => {});
  }, [s.league.season, snapshot.contentHash]);
  const rows = standings(s),
    ms = s.weeks[week] || [],
    games = pairs(ms),
    leader = rows[0],
    last = completedWeek(s),
    reports = s.rosters
      .map((r) =>
        lineupReport(s, Math.min(week, last), r.roster_id, snapshot.players),
      )
      .filter(Boolean),
    regret = [...reports].sort(
      (a, b) => (b!.regret ?? -Infinity) - (a!.regret ?? -Infinity),
    )[0];
  return (
    <>
      <div className="overview-strip">
        <div>
          <span className="metric-label">POINTS LEADER</span>
          <strong>
            {teamName(s, [...rows].sort((a, b) => b.pf - a.pf)[0].id)}
          </strong>
          <small>{fmt(Math.max(...rows.map((r) => r.pf)))} season PF</small>
        </div>
        <div>
          <span className="metric-label">LEAGUE AVERAGE</span>
          <strong>{fmt(mean(rows.map((r) => r.pf)))}</strong>
          <small>regular-season points for</small>
        </div>
        <div>
          <span className="metric-label">PLAYOFF PICTURE</span>
          <strong>
            {s.league.settings.playoff_teams}
            <span className="unit"> of 12 teams</span>
          </strong>
          <small>Starts week {s.league.settings.playoff_week_start}</small>
        </div>
        <div>
          <span className="metric-label">CURRENT LEADER</span>
          <strong>
            {leader.wins}–{leader.losses}
            <span className="unit">{leader.ties ? `–${leader.ties}` : ""}</span>
          </strong>
          <small>{leader.name}</small>
        </div>
      </div>
      <Section
        eyebrow="THE WEEK, AT A GLANCE"
        title={`Week ${week} matchups`}
        aside={
          <Badge tone={week <= last ? "green" : "amber"}>
            {week <= last ? "Completed week" : "Unfinalized · actual points"}
          </Badge>
        }
      />
      <div className="scoreboard">
        {games.map((pair, i) => (
          <button
            className="match-card"
            key={i}
            onClick={() => setSelected(pair)}
          >
            <div className="match-top">
              <span>
                MATCHUP {pair[0].matchup_id?.toString().padStart(2, "0")}
              </span>
              <span>
                {week <= last ? "FINAL WEEK" : "SCORE SNAPSHOT"}{" "}
                <span className="mini-dot" />
              </span>
            </div>
            {pair.map((m) => (
              <div className="score-team" key={m.roster_id}>
                <Avatar id={m.roster_id} name={teamName(s, m.roster_id)} />
                <div>
                  <strong>{teamName(s, m.roster_id)}</strong>
                  <small>
                    {rows.find((r) => r.id === m.roster_id)?.wins}–
                    {rows.find((r) => r.id === m.roster_id)?.losses}{" "}
                    <span>· Roster {m.roster_id}</span>
                  </small>
                </div>
                <b
                  className={
                    score(m) === Math.max(...pair.map((m) => score(m) ?? 0))
                      ? "score leading"
                      : "score"
                  }
                >
                  {fmt(score(m))}
                </b>
              </div>
            ))}
            <div
              className="score-share"
              aria-label="Share of currently recorded points, not a probability"
            >
              <span
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(
                      100,
                      ((score(pair[0]) || 0) /
                        Math.max(
                          1,
                          pair.reduce((a, m) => a + (score(m) || 0), 0),
                        )) *
                        100,
                    ),
                  )}%`,
                }}
              />
            </div>
            <div className="match-bottom">
              <span>
                {week <= last
                  ? "Official score · audit available"
                  : "Live win odds: insufficient game-state data"}
              </span>
              <ChevronRight size={15} />
            </div>
            {baseline?.status === "available" &&
              baseline.games?.find(
                (g: any) =>
                  g.week === week && g.matchupId === pair[0].matchup_id,
              ) && (
                <div className="preweek-card">
                  <span>
                    PRE-WEEK BASELINE · W{baseline.throughWeek} INPUTS
                  </span>
                  <b>
                    {pct(
                      baseline.games.find(
                        (g: any) =>
                          g.week === week && g.matchupId === pair[0].matchup_id,
                      ).a === pair[0].roster_id
                        ? baseline.games.find(
                            (g: any) =>
                              g.week === week &&
                              g.matchupId === pair[0].matchup_id,
                          ).pA
                        : 1 -
                            baseline.games.find(
                              (g: any) =>
                                g.week === week &&
                                g.matchupId === pair[0].matchup_id,
                            ).pA,
                    )}{" "}
                    /{" "}
                    {pct(
                      baseline.games.find(
                        (g: any) =>
                          g.week === week && g.matchupId === pair[0].matchup_id,
                      ).a === pair[0].roster_id
                        ? 1 -
                            baseline.games.find(
                              (g: any) =>
                                g.week === week &&
                                g.matchupId === pair[0].matchup_id,
                            ).pA
                        : baseline.games.find(
                            (g: any) =>
                              g.week === week &&
                              g.matchupId === pair[0].matchup_id,
                          ).pA,
                    )}
                  </b>
                </div>
              )}
          </button>
        ))}
      </div>
      {games.length === 0 && (
        <Note>No paired schedule returned for this week.</Note>
      )}
      <div className="two-column">
        <section className="panel">
          <Section
            eyebrow="THE TABLE"
            title="Race to the postseason"
            aside={
              <button
                className="text-btn"
                onClick={() => p.onView("standings")}
              >
                Full standings <ArrowRight size={14} />
              </button>
            }
          />
          <StandingTable
            rows={rows}
            cut={s.league.settings.playoff_teams}
            compact
          />
        </section>
        <section className="panel pulse">
          <Section eyebrow="LEAGUE PULSE" title="The story in the numbers" />
          <div className="pulse-row">
            <span className="pulse-icon">
              <TrendingUp />
            </span>
            <div>
              <small>RECORD VS. ALL-PLAY EXPECTATION</small>
              <h3>{[...rows].sort((a, b) => b.luck - a.luck)[0].name}</h3>
              <p>
                {fmt(Math.max(...rows.map((r) => r.luck)))} wins above all-play
                expectation. Descriptive schedule luck, not skill.
              </p>
            </div>
          </div>
          <div className="pulse-row">
            <span className="pulse-icon purple">
              <Zap />
            </span>
            <div>
              <small>
                OBSERVED-POOL BENCH REGRET · WK {Math.min(week, last)}
              </small>
              <h3>
                {regret ? teamName(s, regret.rosterId) : "Insufficient data"}
              </h3>
              <p>
                {fmt(regret?.regret)} points below the same-week legal hindsight
                ceiling. Taxi/IR eligibility is unverified.
              </p>
            </div>
          </div>
          <div className="pulse-row">
            <span className="pulse-icon gold">
              <GitBranch />
            </span>
            <div>
              <small>LEAGUE MEMORY</small>
              <h3>
                {
                  s.transactions.filter(
                    (t) => t.type === "trade" && t.status === "complete",
                  ).length
                }{" "}
                completed trades
              </h3>
              <p>
                Trace original picks, every observed transfer, and the eventual
                draft selection.
              </p>
              <button className="text-btn" onClick={() => p.onView("history")}>
                Explore the archive <ArrowRight size={14} />
              </button>
            </div>
          </div>
          <Audit
            data={{
              source: snapshot.updatedAt,
              luck: rows.map((r) => ({
                id: r.id,
                luck: r.luck,
                allPlay: [r.allPlayWins, r.allPlayLosses, r.allPlayTies],
              })),
              regret,
            }}
          />
        </section>
      </div>
      <button
        className="secondary"
        onClick={() => shareCard(s, snapshot, week)}
      >
        <Download size={15} /> Download weekly share card
      </button>
      {selected && (
        <MatchupDetail
          p={p}
          pair={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
function MatchupDetail({
  p,
  pair,
  onClose,
}: {
  p: ViewProps;
  pair: Matchup[];
  onClose: () => void;
}) {
  return (
    <Modal
      title={`Week ${p.week} · Matchup ${pair[0].matchup_id}`}
      onClose={onClose}
    >
      <div className="two-column matchup-detail">
        {pair.map((m) => (
          <div key={m.roster_id}>
            <h3>
              {teamName(p.season, m.roster_id)}{" "}
              <span className="teal">{fmt(score(m))}</span>
            </h3>
            <p className="eyebrow">SUBMITTED STARTERS · SLOT ORDER</p>
            {m.starters.map((id, i) => (
              <div className="player-row" key={i}>
                <span className="slot">{slots(p.season)[i]}</span>
                <span>
                  {p.snapshot.players[id]?.full_name ||
                    (id === "0" ? "Empty slot" : id)}
                  <small>{p.snapshot.players[id]?.team || "—"}</small>
                </span>
                <b>{fmt(playerScore(m, id))}</b>
              </div>
            ))}
            <details>
              <summary>
                Bench ·{" "}
                {m.players.filter((id) => !m.starters.includes(id)).length}{" "}
                players
              </summary>
              {m.players
                .filter((id) => !m.starters.includes(id))
                .map((id) => (
                  <div className="player-row" key={id}>
                    <span>{p.snapshot.players[id]?.full_name || id}</span>
                    <b>{fmt(playerScore(m, id))}</b>
                  </div>
                ))}
            </details>
            <Audit data={scoreAudit(m)} />
          </div>
        ))}
      </div>
      <Note>
        Player games remaining, lock state and licensed projections are
        unavailable. A zero in the source does not establish that a game is
        final.
      </Note>
      <button
        className="secondary"
        onClick={async () => {
          const x = await api("/api/prompt", {
            season: p.season.league.season,
            context: {
              matchup: pair[0].matchup_id,
              week: p.week,
              rosters: pair.map((m) => m.roster_id),
            },
          });
          await navigator.clipboard.writeText(x.prompt);
          p.notify(
            "Impartial matchup prompt copied with its access limitation.",
          );
        }}
      >
        Copy matchup prompt
      </button>
    </Modal>
  );
}
function StandingTable({
  rows,
  cut,
  compact = false,
}: {
  rows: ReturnType<typeof standings>;
  cut: number;
  compact?: boolean;
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>TEAM</th>
            <th>W–L–T</th>
            <th>PF</th>
            {!compact && (
              <>
                <th>PA</th>
                <th>MAX PF¹</th>
                <th>ALL-PLAY</th>
                <th>LUCK²</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className={i === cut - 1 ? "cut-line" : ""}>
              <td className={i < cut ? "rank qualified" : "rank"}>
                {String(i + 1).padStart(2, "0")}
              </td>
              <td>
                <div className="team-cell">
                  <Avatar id={r.id} name={r.name} size="small" />
                  <strong>{r.name}</strong>
                </div>
              </td>
              <td>
                {r.wins}–{r.losses}–{r.ties}
              </td>
              <td>{fmt(r.pf)}</td>
              {!compact && (
                <>
                  <td>{fmt(r.pa)}</td>
                  <td>{fmt(r.maxPf)}</td>
                  <td>
                    {r.allPlayWins}–{r.allPlayLosses}–{r.allPlayTies}
                  </td>
                  <td className={r.luck > 0 ? "teal" : "muted"}>
                    {r.luck > 0 ? "+" : ""}
                    {fmt(r.luck)}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Standings(p: ViewProps) {
  const rows = standings(p.season),
    [power, setPower] = useState("scoring");
  const powerRows = rows
    .map((r) => {
      const roster = p.season.rosters.find((x) => x.roster_id === r.id)!;
      const vals = roster.players.map(
        (id) => valueFor(p.snapshot, id)?.value ?? null,
      );
      return {
        ...r,
        power:
          power === "scoring"
            ? r.pf
            : power === "recent"
              ? mean(r.recent.slice(-4))
              : power === "luck"
                ? r.allPlayWins + r.allPlayTies / 2
                : vals.every((v) => v !== null)
                  ? vals.reduce<number>((a, v) => a + v!, 0)
                  : null,
        coverage: vals.filter((v) => v !== null).length,
        rosterCount: vals.length,
      };
    })
    .sort((a, b) => (b.power ?? -Infinity) - (a.power ?? -Infinity));
  return (
    <>
      <section className="panel">
        <Section
          eyebrow="OFFICIAL RECORDS / DERIVED COMPARISONS"
          title="League standings"
          aside={
            <a
              className="secondary"
              href={`/api/export?format=csv&season=${p.season.league.season}`}
            >
              <Download size={15} /> CSV
            </a>
          }
        />
        <StandingTable
          rows={rows}
          cut={p.season.league.settings.playoff_teams}
        />
        <Note>
          Default order: record → PF → higher PA. Exact ties display by roster
          ID pending confirmed custom/coin-flip resolution. The cut line is
          provisional. ¹ Sleeper-reported Max PF. ² Recorded wins minus all-play
          expected wins.
        </Note>
        <Audit
          data={{
            updatedAt: p.snapshot.updatedAt,
            source: `https://api.sleeper.app/v1/league/${p.season.league.league_id}/rosters`,
            formula:
              "All-play compares each completed regular-season team score to every other team that week; ties count half. Luck = W + T/2 − all-play win rate × games.",
            rows,
          }}
        />
      </section>
      <section className="panel">
        <Section
          eyebrow="DISTINCT LENSES · NOT OFFICIAL SEEDS"
          title="Power room"
        />
        <div className="segmented">
          {[
            ["scoring", "Scoring"],
            ["recent", "Recent form"],
            ["luck", "All-play"],
            ["market", "Market inventory"],
          ].map(([v, l]) => (
            <button
              key={v}
              className={power === v ? "active" : ""}
              onClick={() => setPower(v)}
            >
              {l}
            </button>
          ))}
        </div>
        {power === "market" && (
          <>
            <SourceLink />
            <Note>
              Simple inventory total is shown only with complete player
              coverage. It is not a trade grade; missing kicker/defense values
              often prevent a total. Picks excluded. Provider baseline:{" "}
              {p.snapshot.market.baseline}.
            </Note>
          </>
        )}
        {powerRows.map((r, i) => (
          <div className="power-row" key={r.id}>
            <span className="rank">{i + 1}</span>
            <strong>{r.name}</strong>
            <div className="bar-track">
              <span
                style={{
                  width: `${r.power === null ? 0 : (r.power / Math.max(1, ...powerRows.map((x) => x.power || 0))) * 100}%`,
                }}
              />
            </div>
            <span>
              {r.power == null
                ? `${r.coverage}/${r.rosterCount} valued`
                : fmt(r.power)}
            </span>
          </div>
        ))}
        <Audit
          data={{
            kind: "derived historical comparison",
            metric: power,
            rows: powerRows,
          }}
        />
      </section>
    </>
  );
}
function Playoffs(p: ViewProps) {
  const [model, setModel] = useState<any>(null),
    [base, setBase] = useState<any>(null),
    [error, setError] = useState(""),
    [choices, setChoices] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setModel(null);
    setError("");
    setChoices({});
    api("/api/model?season=" + p.season.league.season)
      .then((x) => {
        setModel(x);
        setBase(x);
      })
      .catch((e) => setError(String(e)));
  }, [p.season.league.season, p.snapshot.contentHash]);
  if (error) return <Note>{error}</Note>;
  if (!model)
    return (
      <div className="panel">
        <p>Calculating 10,000 reproducible season paths…</p>
      </div>
    );
  if (model.status !== "available") return <Note>{model.reason}</Note>;
  return (
    <>
      <Note>
        <strong>Pre-week model · not live odds.</strong> Uses completed scores
        through week {model.throughWeek}. In-progress points are excluded
        because the documented feed lacks player finalization.{" "}
        {model.rules.validated
          ? "Administrator rules confirmed."
          : "Custom seeding and reseeding remain unconfirmed; no clinch claims."}
      </Note>
      <section className="panel">
        <Section
          eyebrow="EMPIRICAL HISTORICAL BASELINE"
          title="The playoff race"
          aside={<Badge tone="purple">PROJECTION</Badge>}
        />
        <div className="model-meta">
          <span>{model.n.toLocaleString()} simulations</span>
          <span>Seed {model.seed}</span>
          <span>{model.model}</span>
          <span>Calculated {time(model.calculatedAt)}</span>
        </div>
        <div className="table-scroll">
          <table className="odds-table">
            <thead>
              <tr>
                <th>TEAM</th>
                <th>PLAYOFFS</th>
                <th>BYE</th>
                <th>TITLE³</th>
                <th>Δ PLAYOFFS</th>
                <th>RECORD BOUNDS</th>
              </tr>
            </thead>
            <tbody>
              {model.rows.map((r: any) => (
                <tr key={r.id}>
                  <td>
                    <div className="team-cell">
                      <Avatar id={r.id} name={r.name} size="small" />
                      <strong>{r.name}</strong>
                    </div>
                  </td>
                  <td className="odds-cell">
                    <div className="probability-bar">
                      <span style={{ width: r.playoff * 100 + "%" }} />
                    </div>
                    <b>{pct(r.playoff, r.clinched || r.eliminated)}</b>
                  </td>
                  <td>{pct(r.bye, r.clinchedFirst)}</td>
                  <td>{pct(r.title)}</td>
                  <td>
                    {(
                      (r.playoff -
                        (base?.rows.find((x: any) => x.id === r.id)?.playoff ??
                          r.playoff)) *
                      100
                    ).toFixed(1)}{" "}
                    pp
                  </td>
                  <td>
                    {r.clinched
                      ? "Clinched"
                      : r.eliminated
                        ? "Eliminated"
                        : `Seeds ${r.bounds.best}–${r.bounds.worst}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="fine">
          ³ Standard bracket forecast; completed postseason results are shown in
          History. Sampled extremes are displayed as &lt;0.1% / &gt;99.9% unless
          certified. Maximum Monte Carlo 95% sampling error: ±
          {(model.monteCarloMax95Error * 100).toFixed(2)} percentage points;
          model uncertainty is larger.
        </p>
        <details>
          <summary>All 12 finishing-position probabilities</summary>
          <div className="table-scroll">
            <table className="seed-table">
              <thead>
                <tr>
                  <th>TEAM</th>
                  {Array.from({ length: 12 }, (_, i) => (
                    <th key={i}>#{i + 1}</th>
                  ))}
                  <th>SUM</th>
                </tr>
              </thead>
              <tbody>
                {model.rows.map((r: any) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    {r.seeds.map((v: number, i: number) => (
                      <td
                        key={i}
                        style={{ background: `rgba(90,224,189,${v * 0.65})` }}
                      >
                        {(v * 100).toFixed(1)}
                      </td>
                    ))}
                    <td>
                      {(
                        r.seeds.reduce((a: number, b: number) => a + b, 0) * 100
                      ).toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <Audit data={model} />
      </section>
      <div className="two-column">
        <section className="panel">
          <Section eyebrow="WHAT CHANGES IF…" title="Choose the results" />
          <p className="muted">
            Apply hypothetical winners to real scheduled games. Every team's
            odds updates.
          </p>
          {model.games.map((g: any) => (
            <label className="scenario-choice" key={g.week + ":" + g.matchupId}>
              <span>
                W{g.week} · {teamName(p.season, g.a)} vs{" "}
                {teamName(p.season, g.b)}
              </span>
              <select
                aria-label={`Winner week ${g.week} matchup ${g.matchupId}`}
                value={choices[g.week + ":" + g.matchupId] || ""}
                onChange={(e) =>
                  setChoices({
                    ...choices,
                    [g.week + ":" + g.matchupId]: e.target.value,
                  })
                }
              >
                <option value="">Model both outcomes</option>
                <option value={g.a}>{teamName(p.season, g.a)}</option>
                <option value={g.b}>{teamName(p.season, g.b)}</option>
              </select>
            </label>
          ))}
          <div className="button-row">
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const scenarios = Object.entries(choices)
                    .filter(([, v]) => v)
                    .map(([k, v]) => ({
                      week: +k.split(":")[0],
                      matchupId: +k.split(":")[1],
                      winner: +v,
                    }));
                  setModel(
                    await api("/api/simulate", {
                      season: p.season.league.season,
                      scenarios,
                    }),
                  );
                } catch (e) {
                  p.notify(String(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Calculating…" : "Run 10,000 paths"}{" "}
              <ArrowRight size={15} />
            </button>
            <button
              className="secondary"
              onClick={() => {
                setChoices({});
                setModel(base);
              }}
            >
              Reset
            </button>
          </div>
          <button
            className="text-btn"
            disabled={!["admin", "manager"].includes(p.user.role)}
            onClick={async () => {
              try {
                await api("/api/scenarios", {
                  name: "Playoff scenario " + new Date().toLocaleDateString(),
                  body: { season: p.season.league.season, choices },
                });
                p.notify("Scenario saved privately to your account.");
              } catch (e) {
                p.notify(String(e));
              }
            }}
          >
            {p.user.role === "guest"
              ? "Sign in to save scenarios"
              : "Save this private scenario"}
          </button>
        </section>
        <section className="panel">
          <Section
            eyebrow="OUT-OF-SAMPLE CHECK"
            title="How much should you trust it?"
          />
          <div className="calibration-stats">
            <div>
              <strong>{fmt(model.calibration.brier, 3)}</strong>
              <small>MODEL BRIER ↓ BETTER</small>
            </div>
            <div>
              <strong>{fmt(model.calibration.baselineBrier, 3)}</strong>
              <small>50/50 BASELINE</small>
            </div>
            <div>
              <strong>{model.calibration.n}</strong>
              <small>HELD-OUT MATCHUPS</small>
            </div>
          </div>
          <div className="reliability">
            {model.calibration.bins.map((b: any, i: number) => (
              <div key={i}>
                <div className="reliability-bars">
                  <span style={{ height: (b.predicted || 0) * 100 + "%" }} />
                  <span style={{ height: (b.observed || 0) * 100 + "%" }} />
                </div>
                <small>
                  {Math.round(b.low * 100)}–{Math.round(b.high * 100)}%
                </small>
                <small>n={b.n}</small>
              </div>
            ))}
          </div>
          <p className="fine">
            Teal: predicted. Violet: observed. Rolling-origin evaluation uses
            only earlier weeks. Small sample; no claim of accurate live or
            player-specific forecasting.
          </p>
          <ul className="limitations">
            {model.limitations.slice(1, 5).map((x: string) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
function TeamLab(p: ViewProps) {
  const [rival, setRival] = useState(2);
  const r = p.season.rosters.find((r) => r.roster_id === p.team)!;
  const report = lineupReport(p.season, p.week, p.team, p.snapshot.players);
  const m = p.season.weeks[p.week]?.find((m) => m.roster_id === p.team);
  const future = Object.entries(p.season.weeks)
    .filter(
      ([w]) =>
        +w > completedWeek(p.season) &&
        +w < p.season.league.settings.playoff_week_start,
    )
    .map(([w, ms]) => {
      const mine = ms.find((m) => m.roster_id === p.team);
      const opp = ms.find(
        (m) => m.matchup_id === mine?.matchup_id && m.roster_id !== p.team,
      );
      return { week: w, opponent: opp?.roster_id };
    });
  const [watch, setWatch] = useState<string[]>([]);
  return (
    <>
      <div className="section-head">
        <div className="team-heading">
          <Avatar id={p.team} name={teamName(p.season, p.team)} />
          <h2>{teamName(p.season, p.team)}</h2>
        </div>
        <select
          aria-label="Selected team"
          value={p.team}
          onChange={(e) => p.setTeam(+e.target.value)}
        >
          {p.season.rosters.map((r) => (
            <option value={r.roster_id} key={r.roster_id}>
              {teamName(p.season, r.roster_id)}
            </option>
          ))}
        </select>
      </div>
      <div className="overview-strip">
        <div>
          <span className="metric-label">FAAB REMAINING</span>
          <strong>
            $
            {p.season.league.settings.waiver_budget -
              r.settings.waiver_budget_used}
          </strong>
          <small>
            of ${p.season.league.settings.waiver_budget} annual allocation
          </small>
        </div>
        <div>
          <span className="metric-label">CURRENT ROSTER</span>
          <strong>{r.players.length}</strong>
          <small>
            {r.taxi?.length || 0} taxi · {r.reserve?.length || 0} reserve
          </small>
        </div>
        <div>
          <span className="metric-label">WEEK {p.week} ACTUAL</span>
          <strong>{fmt(report?.actual)}</strong>
          <small>Submitted lineup / official total</small>
        </div>
        <div>
          <span className="metric-label">HINDSIGHT CEILING¹</span>
          <strong>{fmt(report?.optimal.points)}</strong>
          <small>
            {report?.optimal.complete
              ? "Observed score coverage complete"
              : "Partial · missing coverage"}
          </small>
        </div>
      </div>
      <div className="two-column">
        <section className="panel">
          <Section
            eyebrow={`WEEK ${p.week} · VERIFIED SUBMITTED ORDER`}
            title="The starting lineup"
          />
          {m?.starters.map((id, i) => (
            <div className="player-row" key={i}>
              <span className="slot">{slots(p.season)[i]}</span>
              <span>
                <strong>
                  {p.snapshot.players[id]?.full_name || "Empty slot"}
                </strong>
                <small>
                  {p.snapshot.players[id]?.team || "—"} ·{" "}
                  {p.snapshot.players[id]?.position}
                </small>
              </span>
              <b>{fmt(playerScore(m, id))}</b>
            </div>
          ))}
          <details>
            <summary>Weekly bench / observed roster</summary>
            {m?.players
              .filter((id) => !m.starters.includes(id))
              .map((id) => (
                <div className="player-row" key={id}>
                  <span>{p.snapshot.players[id]?.full_name || id}</span>
                  <b>{fmt(playerScore(m, id))}</b>
                </div>
              ))}
          </details>
          {report && <Audit data={report} />}
        </section>
        <section className="panel">
          <Section
            eyebrow="SAME CONSTRAINTS. NO DUPLICATES."
            title="Lineup lab"
          />
          <Badge tone="purple">HINDSIGHT HYPOTHETICAL</Badge>
          {report?.optimal.lineup.map((id, i) => (
            <div className="player-row" key={i}>
              <span className="slot">{slots(p.season)[i]}</span>
              <span>
                {id ? p.snapshot.players[id]?.full_name || id : "Unfilled"}
              </span>
              <b>{fmt(id ? m?.players_points?.[id] : null)}</b>
            </div>
          ))}
          <Note>
            ¹ {report?.caveat} The player pool is the historical week, not
            today's roster. This is not start/sit advice or certified Max PF.
          </Note>
        </section>
      </div>
      <section className="panel">
        <Section
          eyebrow="CURRENT ROSTER · LAST KNOWN METADATA"
          title="Depth, status & watchlist"
        />
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>PLAYER</th>
                <th>POS</th>
                <th>NFL</th>
                <th>ROSTER</th>
                <th>STATUS*</th>
                <th>MARKET</th>
                <th>WATCH</th>
              </tr>
            </thead>
            <tbody>
              {r.players.map((id) => {
                const player = p.snapshot.players[id];
                return (
                  <tr key={id}>
                    <td>{player?.full_name || id}</td>
                    <td>{player?.position}</td>
                    <td>{player?.team || "—"}</td>
                    <td>
                      {r.reserve?.includes(id)
                        ? "Reserve"
                        : r.taxi?.includes(id)
                          ? "Taxi"
                          : r.starters.includes(id)
                            ? "Starter"
                            : "Bench"}
                    </td>
                    <td>
                      {player?.injury_status || player?.status || "Unknown"}
                    </td>
                    <td>{fmt(valueFor(p.snapshot, id)?.value, 0)}</td>
                    <td>
                      <button
                        className="text-btn"
                        aria-label={`Watch ${player?.full_name}`}
                        onClick={() =>
                          setWatch(
                            watch.includes(id)
                              ? watch.filter((x) => x !== id)
                              : [...watch, id],
                          )
                        }
                      >
                        {watch.includes(id) ? "Watching" : "Watch"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <SourceLink />
        <p className="fine">
          * Sleeper player-file status at ingestion, not verified kickoff
          eligibility. Byes and game locks unavailable. Market baseline:{" "}
          {p.snapshot.market.baseline}. Updated{" "}
          {p.snapshot.market.fetchedAt
            ? time(p.snapshot.market.fetchedAt)
            : "unavailable"}
          .
        </p>
        <button
          className="secondary"
          disabled={!["admin", "manager"].includes(p.user.role)}
          onClick={async () => {
            try {
              await api("/api/scenarios", {
                name: `Watchlist · ${teamName(p.season, p.team)}`,
                body: { type: "watchlist", playerIds: watch },
              });
              p.notify("Watchlist saved privately.");
            } catch (e) {
              p.notify(String(e));
            }
          }}
        >
          {p.user.role === "guest"
            ? "Sign in to save a watchlist"
            : "Save selected watchlist"}
        </button>
      </section>
      <section className="panel">
        <Section eyebrow="UP NEXT" title="Remaining regular season" />
        {future.map((f) => (
          <div className="player-row" key={f.week}>
            <span>Week {f.week}</span>
            <strong>
              {f.opponent
                ? teamName(p.season, f.opponent)
                : "Schedule unavailable"}
            </strong>
          </div>
        ))}
        <button
          className="text-btn"
          onClick={async () => {
            const x = await api("/api/prompt", {
              season: p.season.league.season,
              context: { rosterId: p.team },
            });
            await navigator.clipboard.writeText(x.prompt);
            p.notify("Team-specific impartial prompt copied.");
          }}
        >
          <Clipboard size={14} /> Copy team ChatGPT prompt
        </button>
      </section>
    </>
  );
}
function shareCard(s: Season, snapshot: Snapshot, week: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 900;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0b1015";
  c.fillRect(0, 0, 1200, 900);
  c.fillStyle = "#65e4bc";
  c.font = "bold 23px sans-serif";
  c.fillText("DYNASTY NEXUS / WEEK " + week, 55, 65);
  c.fillStyle = "#f2f7f5";
  c.font = "bold 44px sans-serif";
  c.fillText("The weekly scoreboard", 55, 135);
  pairs(s.weeks[week] || []).forEach((pair, i) => {
    const x = 55 + (i % 2) * 570,
      y = 190 + Math.floor(i / 2) * 195;
    c.fillStyle = "#141d24";
    c.fillRect(x, y, 540, 165);
    pair.forEach((m, j) => {
      c.fillStyle = "#e6eeeb";
      c.font = "20px sans-serif";
      const name = teamName(s, m.roster_id);
      c.fillText(
        name.length > 27 ? name.slice(0, 26) + "…" : name,
        x + 22,
        y + 50 + j * 65,
      );
      c.fillStyle = "#65e4bc";
      c.font = "bold 29px monospace";
      c.fillText(fmt(score(m)), x + 400, y + 50 + j * 65);
    });
  });
  c.fillStyle = "#93a4ae";
  c.font = "16px sans-serif";
  c.fillText(
    `Actual Sleeper scores · ${s.league.season} · Synced ${time(snapshot.updatedAt)}`,
    55,
    820,
  );
  c.fillText(
    week <= completedWeek(s)
      ? "Completed week · independent league analysis"
      : "Unfinalized snapshot · no licensed event-feed claims",
    55,
    853,
  );
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nexus-week-${week}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  });
}
