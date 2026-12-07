export type Player = {
  player_id: string;
  full_name: string;
  position: string;
  fantasy_positions: string[];
  team: string | null;
  status: string;
  injury_status: string | null;
  age: number | null;
  years_exp: number | null;
};
export type Matchup = {
  roster_id: number;
  matchup_id: number | null;
  points: number | null;
  custom_points: number | null;
  starters: string[];
  starters_points?: number[];
  players: string[];
  players_points?: Record<string, number | null>;
};
export type Roster = {
  roster_id: number;
  owner_id: string | null;
  co_owners?: string[] | null;
  players: string[];
  starters: string[];
  reserve: string[] | null;
  taxi: string[] | null;
  settings: Record<string, number>;
  metadata?: Record<string, string> | null;
};
export type League = {
  league_id: string;
  name: string;
  season: string;
  status: string;
  previous_league_id: string | null;
  roster_positions: string[];
  settings: Record<string, number>;
  scoring_settings: Record<string, number>;
  total_rosters: number;
  metadata?: Record<string, string>;
};
export type User = {
  user_id: string;
  display_name: string;
  avatar: string | null;
  metadata?: { team_name?: string };
};
export type Pick = {
  season: string;
  round: number;
  roster_id: number;
  previous_owner_id: number;
  owner_id: number;
};
export type Transaction = {
  transaction_id: string;
  type: string;
  status: string;
  created: number;
  status_updated: number;
  leg: number;
  roster_ids: number[];
  adds: Record<string, number> | null;
  drops: Record<string, number> | null;
  draft_picks: Pick[];
  waiver_budget: { sender: number; receiver: number; amount: number }[];
  settings?: Record<string, number> | null;
};
export type DraftPick = {
  pick_no: number;
  round: number;
  draft_slot: number;
  roster_id: number;
  player_id: string;
  picked_by: string;
  metadata?: Record<string, string>;
  draft_id: string;
};
export type Draft = {
  draft_id: string;
  season: string;
  status: string;
  type: string;
  settings: Record<string, number>;
  slot_to_roster_id: Record<string, number> | null;
  picks: DraftPick[];
  tradedPicks: Pick[];
};
export type Bracket = {
  r: number;
  m: number;
  t1?: number | null;
  t2?: number | null;
  w?: number | null;
  l?: number | null;
  p?: number;
  t1_from?: { w?: number; l?: number };
  t2_from?: { w?: number; l?: number };
};
export type Season = {
  league: League;
  rosters: Roster[];
  users: User[];
  weeks: Record<string, Matchup[]>;
  transactions: Transaction[];
  tradedPicks: Pick[];
  drafts: Draft[];
  winnersBracket: Bracket[];
  losersBracket: Bracket[];
};
export type Source = {
  url: string;
  sha256: string;
  fetchedAt: string;
  path: string;
  encoding?: "original-response-utf8";
};
export type MarketRow = {
  id: string;
  name: string;
  value: number;
  position?: string;
  rank?: number;
};
export type Snapshot = {
  schemaVersion: 1;
  updatedAt: string;
  contentHash: string;
  state: {
    week: number;
    season: string;
    season_type: string;
    display_week: number;
  };
  seasons: Season[];
  players: Record<string, Player>;
  sources: Source[];
  market: {
    status: string;
    fetchedAt: string | null;
    baseline: string;
    attribution: string;
    url: string;
    rows: MarketRow[];
    rawShape?: string;
    error?: string;
  };
  coverage: string[];
};
export type Rules = {
  validated: boolean;
  tiebreaker: "wins-pf";
  divisions: boolean;
  reseed: boolean;
  lotteryWeights?: Record<string, number>;
  note: string;
};
export type Standing = {
  id: number;
  name: string;
  wins: number;
  losses: number;
  ties: number;
  pf: number;
  pa: number;
  maxPf: number | null;
  allPlayWins: number;
  allPlayLosses: number;
  allPlayTies: number;
  games: number;
  recent: number[];
  luck: number;
};
export const MODEL_VERSION = "nexus-empirical-team-v1.0.0";
