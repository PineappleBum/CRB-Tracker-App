export type PlayerPosition = 'GKP' | 'DEF' | 'MID' | 'FWD';

export interface DraftPlayerInfo {
  /** Short web_name, e.g. "Haaland" */
  n: string;
  /** Full name, e.g. "Erling Haaland" */
  fn?: string;
  /** 3-letter PL club code, e.g. "MCI" */
  t: string;
  /** Position */
  p: PlayerPosition;
  /** Total FPL season points */
  pts: number;
  /** Season goals scored */
  g?: number;
  /** Season assists */
  a?: number;
  /** Season clean sheets */
  cs?: number;
  /** Season expected goals */
  xg?: number;
  /** Season expected assists */
  xa?: number;
  /** Season expected goal involvements */
  xgi?: number;
  /** Season goals conceded */
  gc?: number;
  /** Season expected goals conceded */
  xgc?: number;
  /** Season minutes played */
  min?: number;
}

export interface ManagerExpectedStats {
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  xgi: number;
  defCs: number;
  defXcs: number;
  defGc: number;
  defXgc: number;
  attLuckPts: number;
  defLuckPts: number;
  totalLuckPts: number;
}

export interface ManagerSquadPlayer {
  elementId: number;
  pointsForManager: number;
  starts: number;
  draftedRound: number | null;
  origin: 'draft' | 'waiver';
}

export type ScoringStatKey =
  | 'assists'
  | 'bonus'
  | 'clean_sheets'
  | 'defensive_contribution'
  | 'goals_conceded'
  | 'goals_scored'
  | 'minutes'
  | 'own_goals'
  | 'penalties_missed'
  | 'penalties_saved'
  | 'red_cards'
  | 'saves'
  | 'yellow_cards';

export interface ScoringBreakdown {
  points: Partial<Record<ScoringStatKey, number>>;
  values: Partial<Record<ScoringStatKey, number>>;
}

export interface ManagerDraftInsight {
  colIndex: number;
  transactionsTotal: number;
  waiversApproved: number;
  freeAgentsApproved: number;
  waiversSniped: number;
  totalBenchPoints: number;
  worstBenchGw: { gw: number; points: number } | null;
  draftPointsEarned: number;
  waiverPointsEarned: number;
  originalPicksRetained: number;
  txPointsIn: number;
  txPointsOut: number;
  txNetDiff: number;
  scoringBreakdown?: ScoringBreakdown;
  expectedStats?: ManagerExpectedStats;
  mvp: { elementId: number; pointsForManager: number; starts: number } | null;
  squad: ManagerSquadPlayer[];
}

export interface ManagerGwLineup {
  benchPoints: number;
  /** Starting XI tuples: [elementId, gwPoints] */
  xi: [number, number][];
  /** Unused bench tuples: [elementId, gwPoints] */
  bench: [number, number][];
}

export interface DraftBoardPick {
  overall: number;
  round: number;
  pickInRound: number;
  colIndex: number;
  elementId: number;
  currentOwnerCol: number | null;
  pointsForDrafter: number;
}

export interface DraftTransactionItem {
  id: number;
  gw: number;
  colIndex: number;
  elementIn: number;
  elementOut: number;
  kind: 'w' | 'f';
  result: 'a' | 'di' | 'do';
  added: string;
  ptsIn?: number;
  ptsOut?: number;
}

export interface SyncedFplDraftData {
  seasonId: string;
  leagueId: number;
  leagueName: string;
  teamId: number;
  updatedAt: string;
  updatedAtMs: number;
  currentEvent: number;
  currentEventFinished: boolean;
  latestSyncedGw: number;
  managers: string[];
  transactions: number[] | null;
  gameweeks: Record<number, number[]>;
  players: Record<string, DraftPlayerInfo>;
  managerInsights: ManagerDraftInsight[];
  gwBreakdowns: Record<number, ManagerGwLineup[]>;
  draftPicks: DraftBoardPick[];
  transactionLog: DraftTransactionItem[];
}
