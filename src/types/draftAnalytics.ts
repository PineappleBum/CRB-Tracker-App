export type PlayerPosition = 'GKP' | 'DEF' | 'MID' | 'FWD';

export interface DraftPlayerInfo {
  /** Short web_name, e.g. "Haaland" */
  n: string;
  /** 3-letter PL club code, e.g. "MCI" */
  t: string;
  /** Position */
  p: PlayerPosition;
  /** Total FPL season points */
  pts: number;
}

export interface ManagerSquadPlayer {
  elementId: number;
  pointsForManager: number;
  starts: number;
  draftedRound: number | null;
  origin: 'draft' | 'waiver';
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
