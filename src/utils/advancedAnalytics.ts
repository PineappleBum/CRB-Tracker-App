import {
  DraftBoardPick,
  DraftPlayerInfo,
  ManagerExpectedStats,
  PlayerPosition,
  SyncedFplDraftData,
} from '../types/draftAnalytics';
import { ComputedSeason, ManagerSeasonStats } from './calculations';

// ============================================================================
// 1. REAL VS. OPTIMAL LINEUP ("WHAT-IF" TABLE & MANAGER EFFICIENCY)
// ============================================================================

export interface OptimalSwap {
  inId: number;
  inPts: number;
  outId: number;
  outPts: number;
  gain: number;
}

export interface ManagerGwOptimalResult {
  gw: number;
  actualPts: number;
  optimalPts: number;
  missedPts: number;
  formation: string;
  swaps: OptimalSwap[];
}

export interface ManagerOptimalSummary {
  mgr: ManagerSeasonStats;
  actualTotal: number;
  optimalTotal: number;
  totalMissed: number;
  efficiencyPct: number;
  actualRank: number;
  optimalRank: number;
  rankSwing: number; // positive = climbs in optimal table
  perfectGws: number;
  gwsTracked: number;
  worstGw: ManagerGwOptimalResult | null;
  gwDetails: ManagerGwOptimalResult[];
}

interface SquadCandidate {
  id: number;
  pts: number;
  pos: PlayerPosition;
  wasStarter: boolean;
}

export function solveOptimalLegalXi(
  xi: [number, number][],
  bench: [number, number][],
  playersMap: Record<string, DraftPlayerInfo>
): {
  actualPts: number;
  optimalPts: number;
  missedPts: number;
  formation: string;
  swaps: OptimalSwap[];
} {
  const actualPts = xi.reduce((s, [, pts]) => s + pts, 0);
  const all: SquadCandidate[] = [
    ...xi.map(([id, pts]) => ({
      id,
      pts,
      pos: playersMap[String(id)]?.p ?? 'MID',
      wasStarter: true,
    })),
    ...bench.map(([id, pts]) => ({
      id,
      pts,
      pos: playersMap[String(id)]?.p ?? 'MID',
      wasStarter: false,
    })),
  ];

  // Sort each position bucket: highest points first, tie-break preferring actual starter
  const sortBucket = (list: SquadCandidate[]) =>
    [...list].sort((a, b) => b.pts - a.pts || Number(b.wasStarter) - Number(a.wasStarter));

  const gkps = sortBucket(all.filter((p) => p.pos === 'GKP'));
  const defs = sortBucket(all.filter((p) => p.pos === 'DEF'));
  const mids = sortBucket(all.filter((p) => p.pos === 'MID'));
  const fwds = sortBucket(all.filter((p) => p.pos === 'FWD'));

  if (gkps.length < 1 || defs.length < 3 || mids.length < 2 || fwds.length < 1) {
    return {
      actualPts,
      optimalPts: actualPts,
      missedPts: 0,
      formation: '—',
      swaps: [],
    };
  }

  const bestGk = gkps[0];
  let bestScore = -Infinity;
  let bestOverlap = -1;
  let bestChosen: SquadCandidate[] = [];
  let bestFormation = '4-4-2';

  const maxD = Math.min(5, defs.length);
  const maxM = Math.min(5, mids.length);
  const maxF = Math.min(3, fwds.length);

  for (let d = 3; d <= maxD; d++) {
    for (let m = 2; m <= maxM; m++) {
      const f = 10 - d - m;
      if (f < 1 || f > maxF) continue;
      const chosen = [
        bestGk,
        ...defs.slice(0, d),
        ...mids.slice(0, m),
        ...fwds.slice(0, f),
      ];
      const score = chosen.reduce((s, p) => s + p.pts, 0);
      const overlap = chosen.reduce((s, p) => s + (p.wasStarter ? 1 : 0), 0);
      if (score > bestScore || (score === bestScore && overlap > bestOverlap)) {
        bestScore = score;
        bestOverlap = overlap;
        bestChosen = chosen;
        bestFormation = `${d}-${m}-${f}`;
      }
    }
  }

  if (bestScore <= actualPts) {
    return {
      actualPts,
      optimalPts: actualPts,
      missedPts: 0,
      formation: bestFormation,
      swaps: [],
    };
  }

  const chosenIds = new Set(bestChosen.map((p) => p.id));
  const actualIds = new Set(xi.map(([id]) => id));

  const broughtIn = bestChosen
    .filter((p) => !actualIds.has(p.id))
    .sort((a, b) => b.pts - a.pts);
  const droppedOut = all
    .filter((p) => p.wasStarter && !chosenIds.has(p.id))
    .sort((a, b) => a.pts - b.pts);

  // Pair GKP swaps first if GK changed, then pair remaining outfielders
  const swaps: OptimalSwap[] = [];
  const usedOut = new Set<number>();

  const gkIn = broughtIn.find((p) => p.pos === 'GKP');
  const gkOut = droppedOut.find((p) => p.pos === 'GKP');
  if (gkIn && gkOut) {
    swaps.push({
      inId: gkIn.id,
      inPts: gkIn.pts,
      outId: gkOut.id,
      outPts: gkOut.pts,
      gain: gkIn.pts - gkOut.pts,
    });
    usedOut.add(gkOut.id);
  }

  const remIn = broughtIn.filter((p) => p.pos !== 'GKP');
  const remOut = droppedOut.filter((p) => !usedOut.has(p.id));
  const count = Math.min(remIn.length, remOut.length);
  for (let i = 0; i < count; i++) {
    swaps.push({
      inId: remIn[i].id,
      inPts: remIn[i].pts,
      outId: remOut[i].id,
      outPts: remOut[i].pts,
      gain: remIn[i].pts - remOut[i].pts,
    });
  }

  return {
    actualPts,
    optimalPts: bestScore,
    missedPts: bestScore - actualPts,
    formation: bestFormation,
    swaps,
  };
}

export function computeSeasonOptimalLineups(
  season: ComputedSeason,
  draftData: SyncedFplDraftData
): ManagerOptimalSummary[] {
  const gws = Object.keys(draftData.gwBreakdowns)
    .map(Number)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);

  const rawList = season.managers.map((mgr) => {
    let actualTotal = 0;
    let optimalTotal = 0;
    let totalMissed = 0;
    let perfectGws = 0;
    const gwDetails: ManagerGwOptimalResult[] = [];

    for (const gw of gws) {
      const lineup = draftData.gwBreakdowns[gw]?.[mgr.colIndex];
      if (!lineup) continue;
      const res = solveOptimalLegalXi(lineup.xi, lineup.bench, draftData.players);
      actualTotal += res.actualPts;
      optimalTotal += res.optimalPts;
      totalMissed += res.missedPts;
      if (res.missedPts === 0) perfectGws += 1;
      gwDetails.push({ gw, ...res });
    }

    const sortedByMissed = [...gwDetails].sort(
      (a, b) => b.missedPts - a.missedPts || b.gw - a.gw
    );
    const worstGw =
      sortedByMissed.length > 0 && sortedByMissed[0].missedPts > 0 ? sortedByMissed[0] : null;
    const efficiencyPct = optimalTotal > 0 ? (actualTotal / optimalTotal) * 100 : 100;

    return {
      mgr,
      actualTotal,
      optimalTotal,
      totalMissed,
      efficiencyPct,
      actualRank: mgr.rank,
      optimalRank: 1,
      rankSwing: 0,
      perfectGws,
      gwsTracked: gwDetails.length,
      worstGw,
      gwDetails: sortedByMissed,
    };
  });

  // Assign optimal ranks (tie-aware)
  const byOptimal = [...rawList].sort(
    (a, b) => b.optimalTotal - a.optimalTotal || b.actualTotal - a.actualTotal
  );
  byOptimal.forEach((item, idx) => {
    if (idx > 0 && item.optimalTotal === byOptimal[idx - 1].optimalTotal) {
      item.optimalRank = byOptimal[idx - 1].optimalRank;
    } else {
      item.optimalRank = idx + 1;
    }
    item.rankSwing = item.actualRank - item.optimalRank;
  });

  return rawList.sort((a, b) => a.actualRank - b.actualRank);
}

// ============================================================================
// 2. AUGUST DRAFT REPORT CARD (GRADES, STEALS, BUSTS & "ONE THAT GOT AWAY")
// ============================================================================

export interface EvaluatedDraftPick {
  pick: DraftBoardPick;
  mgr: ManagerSeasonStats;
  player: DraftPlayerInfo;
  expectedPts: number;
  valueOverExpected: number;
}

export interface ManagerDraftGrade {
  mgr: ManagerSeasonStats;
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D';
  draftScore: number; // 0-100
  draftedSeasonPts: number;
  pointsEarnedForDrafter: number;
  totalVoe: number;
  retainedCount: number;
  stealsCount: number;
  bustsCount: number;
  bestPick: EvaluatedDraftPick | null;
  worstPick: EvaluatedDraftPick | null;
}

export interface PainfulDropItem {
  mgr: ManagerSeasonStats;
  gw: number;
  droppedPlayerId: number;
  droppedPlayer: DraftPlayerInfo;
  broughtInPlayerId: number;
  broughtInPlayer: DraftPlayerInfo | undefined;
  ptsAfterDrop: number;
  ptsFromReplacement: number;
  netSwing: number; // negative = painful
  wasOriginalDraftPick: boolean;
  draftRound: number | null;
  currentOwnerMgr: ManagerSeasonStats | null;
}

export interface DraftReportCardData {
  grades: ManagerDraftGrade[];
  topSteals: EvaluatedDraftPick[];
  topBusts: EvaluatedDraftPick[];
  painfulDrops: PainfulDropItem[];
}

function scoreToGrade(score: number): ManagerDraftGrade['grade'] {
  if (score >= 86) return 'A+';
  if (score >= 76) return 'A';
  if (score >= 66) return 'B+';
  if (score >= 55) return 'B';
  if (score >= 45) return 'C+';
  if (score >= 35) return 'C';
  return 'D';
}

export function computeDraftReportCard(
  season: ComputedSeason,
  draftData: SyncedFplDraftData
): DraftReportCardData {
  const mgrByCol = new Map<number, ManagerSeasonStats>();
  for (const m of season.managers) mgrByCol.set(m.colIndex, m);

  // Build smooth slot expectation curve: sort all 120 drafted players by actual season pts desc.
  // Pick #k overall is benchmarked against the k-th best player from the draft pool!
  const sortedDraftedPts = draftData.draftPicks
    .map((p) => draftData.players[String(p.elementId)]?.pts ?? 0)
    .sort((a, b) => b - a);

  const expectedAtSlot = (overall: number): number => {
    const idx = Math.max(0, Math.min(sortedDraftedPts.length - 1, overall - 1));
    // Light 3-slot smoothing window so adjacent picks in the same round have smooth expectations
    let sum = 0;
    let cnt = 0;
    for (let j = Math.max(0, idx - 2); j <= Math.min(sortedDraftedPts.length - 1, idx + 2); j++) {
      sum += sortedDraftedPts[j];
      cnt += 1;
    }
    return cnt > 0 ? Math.round((sum / cnt) * 10) / 10 : 0;
  };

  const evaluated: EvaluatedDraftPick[] = [];
  const draftedRoundByMgrAndEl = new Map<string, number>();

  for (const pick of draftData.draftPicks) {
    const mgr = mgrByCol.get(pick.colIndex);
    const player = draftData.players[String(pick.elementId)];
    if (!mgr || !player) continue;
    const expectedPts = expectedAtSlot(pick.overall);
    const valueOverExpected = Math.round((player.pts - expectedPts) * 10) / 10;
    evaluated.push({ pick, mgr, player, expectedPts, valueOverExpected });
    draftedRoundByMgrAndEl.set(`${pick.colIndex}:${pick.elementId}`, pick.round);
  }

  // Top Steals (Round 4+ or any strong positive VOE) & Top Busts (Rounds 1-8 with steep negative VOE)
  const topSteals = [...evaluated]
    .filter((e) => e.pick.round >= 4 && e.valueOverExpected > 0)
    .sort((a, b) => b.valueOverExpected - a.valueOverExpected || b.player.pts - a.player.pts)
    .slice(0, 6);

  const topBusts = [...evaluated]
    .filter((e) => e.pick.round <= 8 && e.valueOverExpected < 0)
    .sort((a, b) => a.valueOverExpected - b.valueOverExpected || a.pick.overall - b.pick.overall)
    .slice(0, 6);

  // Per-manager raw metrics
  const rawByMgr = season.managers.map((mgr) => {
    const picks = evaluated.filter((e) => e.pick.colIndex === mgr.colIndex);
    const draftedSeasonPts = picks.reduce((s, e) => s + e.player.pts, 0);
    const pointsEarnedForDrafter = picks.reduce((s, e) => s + e.pick.pointsForDrafter, 0);
    const totalVoe = Math.round(picks.reduce((s, e) => s + e.valueOverExpected, 0) * 10) / 10;
    const insight = draftData.managerInsights.find((ins) => ins.colIndex === mgr.colIndex);
    const retainedCount = insight?.originalPicksRetained ?? 0;
    const stealsCount = picks.filter((e) => e.valueOverExpected >= 18).length;
    const bustsCount = picks.filter((e) => e.valueOverExpected <= -20).length;
    const bestPick =
      [...picks].sort((a, b) => b.valueOverExpected - a.valueOverExpected)[0] ?? null;
    const worstPick =
      [...picks].sort((a, b) => a.valueOverExpected - b.valueOverExpected)[0] ?? null;

    // Composite raw metric: 55% quality of 15 drafted players + 45% points actually kept/started
    const compositeRaw = draftedSeasonPts * 0.55 + pointsEarnedForDrafter * 0.45;
    return {
      mgr,
      draftedSeasonPts,
      pointsEarnedForDrafter,
      totalVoe,
      retainedCount,
      stealsCount,
      bustsCount,
      bestPick,
      worstPick,
      compositeRaw,
    };
  });

  const minRaw = Math.min(...rawByMgr.map((r) => r.compositeRaw));
  const maxRaw = Math.max(...rawByMgr.map((r) => r.compositeRaw));
  const span = Math.max(1, maxRaw - minRaw);

  const grades: ManagerDraftGrade[] = rawByMgr
    .map((r) => {
      // Scale across 32..94 so best draft gets A+/A and weakest gets C/D honestly
      const draftScore = Math.round(32 + ((r.compositeRaw - minRaw) / span) * 62);
      return {
        mgr: r.mgr,
        grade: scoreToGrade(draftScore),
        draftScore,
        draftedSeasonPts: r.draftedSeasonPts,
        pointsEarnedForDrafter: r.pointsEarnedForDrafter,
        totalVoe: r.totalVoe,
        retainedCount: r.retainedCount,
        stealsCount: r.stealsCount,
        bustsCount: r.bustsCount,
        bestPick: r.bestPick,
        worstPick: r.worstPick,
      };
    })
    .sort((a, b) => b.draftScore - a.draftScore || b.draftedSeasonPts - a.draftedSeasonPts);

  // Current owner lookup from managerInsights squads
  const currentOwnerByEl = new Map<number, ManagerSeasonStats>();
  for (const ins of draftData.managerInsights) {
    const ownerMgr = mgrByCol.get(ins.colIndex);
    if (!ownerMgr) continue;
    for (const sp of ins.squad) {
      currentOwnerByEl.set(sp.elementId, ownerMgr);
    }
  }

  // "The One That Got Away" — most painful approved drops
  const worstDropByKey = new Map<string, PainfulDropItem>();
  for (const tx of draftData.transactionLog) {
    if (tx.result !== 'a') continue;
    const ptsOut = tx.ptsOut ?? 0;
    const ptsIn = tx.ptsIn ?? 0;
    const netSwing = ptsIn - ptsOut;
    if (ptsOut < 15 || netSwing >= 0) continue;

    const mgr = mgrByCol.get(tx.colIndex);
    const droppedPlayer = draftData.players[String(tx.elementOut)];
    if (!mgr || !droppedPlayer) continue;

    const draftRound = draftedRoundByMgrAndEl.get(`${tx.colIndex}:${tx.elementOut}`) ?? null;
    const currentOwner = currentOwnerByEl.get(tx.elementOut) ?? null;

    const item: PainfulDropItem = {
      mgr,
      gw: tx.gw,
      droppedPlayerId: tx.elementOut,
      droppedPlayer,
      broughtInPlayerId: tx.elementIn,
      broughtInPlayer: draftData.players[String(tx.elementIn)],
      ptsAfterDrop: ptsOut,
      ptsFromReplacement: ptsIn,
      netSwing,
      wasOriginalDraftPick: draftRound !== null,
      draftRound,
      currentOwnerMgr: currentOwner && currentOwner.colIndex !== mgr.colIndex ? currentOwner : null,
    };

    const key = `${tx.colIndex}:${tx.elementOut}`;
    const prev = worstDropByKey.get(key);
    if (!prev || item.netSwing < prev.netSwing) {
      worstDropByKey.set(key, item);
    }
  }

  const painfulDrops = Array.from(worstDropByKey.values())
    .sort((a, b) => a.netSwing - b.netSwing || b.ptsAfterDrop - a.ptsAfterDrop)
    .slice(0, 8);

  return {
    grades,
    topSteals,
    topBusts,
    painfulDrops,
  };
}

// ============================================================================
// 3. ALL-PLAY RECORD, CONSISTENCY & 8x8 HEAD-TO-HEAD MATRIX
// ============================================================================

export interface H2HCell {
  w: number;
  d: number;
  l: number;
  ptsDiff: number;
}

export interface ManagerAllPlayStats {
  mgr: ManagerSeasonStats;
  wins: number;
  draws: number;
  losses: number;
  winPct: number;
  allPlayRank: number;
  actualRank: number;
  rankDiff: number; // actualRank - allPlayRank (positive = all-play likes them more)
  avgScore: number;
  minScore: number;
  maxScore: number;
  stdDev: number;
  topHalfGws: number;
  fiftyPlusGws: number;
  styleLabel: 'Mr. Consistent' | 'Steady' | 'Streaky' | 'Boom or Bust';
}

export interface AllPlayAndH2HData {
  playedGws: number;
  managers: ManagerAllPlayStats[];
  /** Matrix indexed by [rowColIndex][colColIndex] */
  matrix: Record<number, Record<number, H2HCell>>;
  mostConsistent: ManagerAllPlayStats | null;
  mostVolatile: ManagerAllPlayStats | null;
  bestAllPlay: ManagerAllPlayStats | null;
}

export function computeAllPlayAndH2H(season: ComputedSeason): AllPlayAndH2HData {
  const n = season.managers.length;
  const wins = new Map<number, number>();
  const draws = new Map<number, number>();
  const losses = new Map<number, number>();
  const scoresByCol = new Map<number, number[]>();
  const topHalfByCol = new Map<number, number>();
  const matrix: Record<number, Record<number, H2HCell>> = {};

  for (const m of season.managers) {
    wins.set(m.colIndex, 0);
    draws.set(m.colIndex, 0);
    losses.set(m.colIndex, 0);
    scoresByCol.set(m.colIndex, []);
    topHalfByCol.set(m.colIndex, 0);
    matrix[m.colIndex] = {};
    for (const opp of season.managers) {
      matrix[m.colIndex][opp.colIndex] = { w: 0, d: 0, l: 0, ptsDiff: 0 };
    }
  }

  let playedGws = 0;

  for (const gw of season.gameweeks) {
    const valByCol = new Map<number, number>();
    for (const s of gw.scores) {
      if (s.value !== null && s.value !== undefined) {
        valByCol.set(s.colIndex, s.value);
      }
    }
    const validScores = Array.from(valByCol.values());
    if (validScores.length < 2) continue;
    playedGws += 1;

    const sortedVals = [...validScores].sort((a, b) => a - b);
    const median = sortedVals[Math.floor(sortedVals.length / 2)];

    for (let i = 0; i < n; i++) {
      const mA = season.managers[i];
      const sA = valByCol.get(mA.colIndex);
      if (sA === undefined) continue;
      scoresByCol.get(mA.colIndex)!.push(sA);
      if (sA >= median) {
        topHalfByCol.set(mA.colIndex, (topHalfByCol.get(mA.colIndex) ?? 0) + 1);
      }

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const mB = season.managers[j];
        const sB = valByCol.get(mB.colIndex);
        if (sB === undefined) continue;

        const cell = matrix[mA.colIndex][mB.colIndex];
        cell.ptsDiff += sA - sB;
        if (sA > sB) {
          wins.set(mA.colIndex, (wins.get(mA.colIndex) ?? 0) + 1);
          cell.w += 1;
        } else if (sA < sB) {
          losses.set(mA.colIndex, (losses.get(mA.colIndex) ?? 0) + 1);
          cell.l += 1;
        } else {
          draws.set(mA.colIndex, (draws.get(mA.colIndex) ?? 0) + 1);
          cell.d += 1;
        }
      }
    }
  }

  const raw: ManagerAllPlayStats[] = season.managers.map((mgr) => {
    const w = wins.get(mgr.colIndex) ?? 0;
    const d = draws.get(mgr.colIndex) ?? 0;
    const l = losses.get(mgr.colIndex) ?? 0;
    const total = w + d + l;
    const winPct = total > 0 ? ((w + d * 0.5) / total) * 100 : 0;

    const sc = scoresByCol.get(mgr.colIndex) ?? [];
    const avgScore = sc.length > 0 ? sc.reduce((a, b) => a + b, 0) / sc.length : 0;
    const minScore = sc.length > 0 ? Math.min(...sc) : 0;
    const maxScore = sc.length > 0 ? Math.max(...sc) : 0;
    const variance =
      sc.length > 0
        ? sc.reduce((acc, v) => acc + Math.pow(v - avgScore, 2), 0) / sc.length
        : 0;
    const stdDev = Math.sqrt(variance);
    const fiftyPlusGws = sc.filter((v) => v >= 50).length;

    return {
      mgr,
      wins: w,
      draws: d,
      losses: l,
      winPct,
      allPlayRank: 1,
      actualRank: mgr.rank,
      rankDiff: 0,
      avgScore,
      minScore,
      maxScore,
      stdDev,
      topHalfGws: topHalfByCol.get(mgr.colIndex) ?? 0,
      fiftyPlusGws,
      styleLabel: 'Steady',
    };
  });

  // Assign All-Play ranks
  const byAllPlay = [...raw].sort((a, b) => b.winPct - a.winPct || b.wins - a.wins);
  byAllPlay.forEach((item, idx) => {
    if (idx > 0 && Math.abs(item.winPct - byAllPlay[idx - 1].winPct) < 0.001) {
      item.allPlayRank = byAllPlay[idx - 1].allPlayRank;
    } else {
      item.allPlayRank = idx + 1;
    }
    item.rankDiff = item.actualRank - item.allPlayRank;
  });

  // Assign consistency labels relative to league spread
  const byStd = [...raw].sort((a, b) => a.stdDev - b.stdDev);
  byStd.forEach((item, idx) => {
    if (idx === 0) item.styleLabel = 'Mr. Consistent';
    else if (idx === byStd.length - 1) item.styleLabel = 'Boom or Bust';
    else if (idx < byStd.length / 2) item.styleLabel = 'Steady';
    else item.styleLabel = 'Streaky';
  });

  return {
    playedGws,
    managers: byAllPlay,
    matrix,
    mostConsistent: byStd[0] ?? null,
    mostVolatile: byStd[byStd.length - 1] ?? null,
    bestAllPlay: byAllPlay[0] ?? null,
  };
}

// ============================================================================
// 4. LUCK INDEX (ACTUAL VS. EXPECTED OPTA xG / xA / xGI / xCS / xGC)
// ============================================================================

export interface ManagerLuckRow {
  mgr: ManagerSeasonStats;
  stats: ManagerExpectedStats;
  actualRank: number;
  expectedPts: number;
  expectedRank: number;
  rankSwing: number; // actualRank - expectedRank
  gaTotal: number;
  gaDiff: number; // (goals + assists) - xgi
  csDiff: number; // defCs - defXcs
  gcDiff: number; // defXgc - defGc (positive = conceded fewer than expected)
  verdict: 'Running Hot' | 'Slightly Lucky' | 'Fair' | 'Unlucky' | 'Brutally Unlucky';
}

export interface PlayerLuckItem {
  elementId: number;
  player: DraftPlayerInfo;
  ownerMgr: ManagerSeasonStats;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  xgi: number;
  gaDiff: number;
  attLuckPts: number;
}

export interface LuckIndexData {
  hasExpectedData: boolean;
  managers: ManagerLuckRow[];
  hotPlayers: PlayerLuckItem[];
  coldPlayers: PlayerLuckItem[];
  luckiestMgr: ManagerLuckRow | null;
  unluckiestMgr: ManagerLuckRow | null;
}

const GOAL_PTS_MAP: Record<PlayerPosition, number> = {
  GKP: 6,
  DEF: 6,
  MID: 5,
  FWD: 4,
};

function luckVerdict(pts: number): ManagerLuckRow['verdict'] {
  if (pts >= 25) return 'Running Hot';
  if (pts >= 8) return 'Slightly Lucky';
  if (pts > -8) return 'Fair';
  if (pts > -20) return 'Unlucky';
  return 'Brutally Unlucky';
}

export function computeLuckIndex(
  season: ComputedSeason,
  draftData: SyncedFplDraftData
): LuckIndexData {
  const mgrByCol = new Map<number, ManagerSeasonStats>();
  for (const m of season.managers) mgrByCol.set(m.colIndex, m);

  const rows: ManagerLuckRow[] = [];
  for (const ins of draftData.managerInsights) {
    const mgr = mgrByCol.get(ins.colIndex);
    if (!mgr || !ins.expectedStats) continue;
    const st = ins.expectedStats;
    const gaTotal = st.goals + st.assists;
    const expectedPts = Math.round((mgr.totalPoints - st.totalLuckPts) * 10) / 10;
    rows.push({
      mgr,
      stats: st,
      actualRank: mgr.rank,
      expectedPts,
      expectedRank: 1,
      rankSwing: 0,
      gaTotal,
      gaDiff: Math.round((gaTotal - st.xgi) * 100) / 100,
      csDiff: Math.round((st.defCs - st.defXcs) * 100) / 100,
      gcDiff: Math.round((st.defXgc - st.defGc) * 100) / 100,
      verdict: luckVerdict(st.totalLuckPts),
    });
  }

  if (rows.length === 0) {
    return {
      hasExpectedData: false,
      managers: [],
      hotPlayers: [],
      coldPlayers: [],
      luckiestMgr: null,
      unluckiestMgr: null,
    };
  }

  // Assign Expected ("Fair") Rank
  const byExpected = [...rows].sort((a, b) => b.expectedPts - a.expectedPts);
  byExpected.forEach((r, idx) => {
    r.expectedRank = idx + 1;
    r.rankSwing = r.actualRank - r.expectedRank;
  });

  // Sort default leaderboard by totalLuckPts desc (hottest -> unluckiest)
  const byLuck = [...rows].sort((a, b) => b.stats.totalLuckPts - a.stats.totalLuckPts);

  // Owned league players over/underperforming xGI (min 270 mins played)
  const ownedPlayers: PlayerLuckItem[] = [];
  for (const ins of draftData.managerInsights) {
    const ownerMgr = mgrByCol.get(ins.colIndex);
    if (!ownerMgr) continue;
    for (const sp of ins.squad) {
      const p = draftData.players[String(sp.elementId)];
      if (!p || p.p === 'GKP') continue;
      if ((p.min ?? 0) < 270) continue;
      const g = p.g ?? 0;
      const a = p.a ?? 0;
      const xg = p.xg ?? 0;
      const xa = p.xa ?? 0;
      const xgi = p.xgi ?? xg + xa;
      const gaDiff = Math.round((g + a - xgi) * 100) / 100;
      const attLuckPts = Math.round(((g - xg) * GOAL_PTS_MAP[p.p] + (a - xa) * 3) * 10) / 10;
      ownedPlayers.push({
        elementId: sp.elementId,
        player: p,
        ownerMgr,
        goals: g,
        assists: a,
        xg,
        xa,
        xgi,
        gaDiff,
        attLuckPts,
      });
    }
  }

  const hotPlayers = [...ownedPlayers]
    .filter((p) => p.attLuckPts > 0)
    .sort((a, b) => b.attLuckPts - a.attLuckPts)
    .slice(0, 6);

  const coldPlayers = [...ownedPlayers]
    .filter((p) => p.attLuckPts < 0)
    .sort((a, b) => a.attLuckPts - b.attLuckPts)
    .slice(0, 6);

  return {
    hasExpectedData: true,
    managers: byLuck,
    hotPlayers,
    coldPlayers,
    luckiestMgr: byLuck[0] ?? null,
    unluckiestMgr: byLuck[byLuck.length - 1] ?? null,
  };
}
