import {
  CUP_SEASONS,
  CupCompetition,
  CupSide,
  MANUAL_SINGLE_SEASON_RECORDS,
  MONTH_NAMES,
  SEASON_CONFIGS,
  SEASON_ORDER,
  SeasonConfig,
  SeasonId,
  normalizeName,
} from '../data/seasonsData';

export interface ManagerSeasonStats {
  colIndex: number;
  rawName: string;
  name: string;
  teamName: string | null; // Shown when team name differs from manager name (e.g. 26/27 & custom seasons)
  rank: number;
  prevRank: number | null;
  rankDelta: number | null; // positive = moved up, negative = dropped, 0 = same
  rankHistory: (number | null)[]; // index 0 = GW 1 ... up to playedGws
  totalPoints: number;
  avgGw: number | null;
  gwCount: number;
  gwHighs: number;
  gwLows: number;
  golds: number;
  silvers: number;
  bronzes: number;
  formTotal: number | null;
  formPct: number;
  formRank: number | null;
  formTier: 'elite' | 'good' | 'mid' | 'poor' | 'cold' | null;
  vsLastSeasonDiff: number | null; // 26/27 vs own 25/26 at same GW stage
  vsChampDiff: number | null; // 26/27 vs 25/26 champ (Ali) at same GW stage
  currentAboveAvgStreak: number; // +N consecutive GWs >= league avg, -N consecutive GWs < league avg
  bestAboveAvgStreak: number;
  aboveAvgCount: number;
  stdDev: number | null;
  consistencyLabel: 'Steady' | 'Balanced' | 'Boom-or-Bust' | null;
  bestGw: { gw: number; score: number } | null;
  worstGw: { gw: number; score: number } | null;
  projectedTotal: number | null;
  gwScores: (number | null)[]; // index 0 = GW 1 ... up to 38
  monthlyScores: {
    monthIdx: number;
    monthName: string;
    startGw: number | null;
    endGw: number | null;
    score: number | null;
    medal: 'gold' | 'silver' | 'bronze' | null;
    isSeasonHigh: boolean;
    isSeasonLow: boolean;
  }[];
}

export interface GameweekRowData {
  gw: number;
  monthIdx: number;
  monthName: string;
  played: boolean;
  scores: {
    colIndex: number;
    name: string;
    value: number | null;
    isGwHigh: boolean;
    isGwLow: boolean;
    isSeasonHigh: boolean;
    isSeasonLow: boolean;
  }[];
  maxScore: number | null;
  minScore: number | null;
  avgScore: number | null;
}

export interface MonthRowData {
  monthIdx: number;
  monthName: string;
  startGw: number | null;
  endGw: number | null;
  hasData: boolean;
  scores: {
    colIndex: number;
    name: string;
    value: number | null;
    medal: 'gold' | 'silver' | 'bronze' | null;
    isSeasonHigh: boolean;
    isSeasonLow: boolean;
  }[];
}

export interface ComputedSeason {
  id: SeasonId;
  config: SeasonConfig;
  playedGws: number;
  totalGws: number;
  managers: ManagerSeasonStats[];
  gameweeks: GameweekRowData[];
  months: MonthRowData[];
  seasonGwHigh: { score: number; gw: number; managers: string[] } | null;
  seasonGwLow: { score: number; gw: number; managers: string[] } | null;
  seasonMonthHigh: { score: number; monthName: string; managers: string[] } | null;
  seasonMonthLow: { score: number; monthName: string; managers: string[] } | null;
  last4Gws: number[];
  champSum2526AtStage: number | null;
}

export interface AllTimeManagerRecord {
  name: string;
  avgFinish: number;
  bestFinish: number;
  worstFinish: number;
  seasonsPlayed: number;
  totalPoints: number;
  gwHighs: number;
  gwLows: number;
  golds: number;
  silvers: number;
  bronzes: number;
  avgGwScore: number | null;
  gwCount: number;
}

export interface SingleSeasonRecordRow {
  record: string;
  holder: string;
  score: string;
  season: string;
  category: 'gameweek' | 'monthly' | 'season' | 'special';
}

export interface TrophyEntry {
  competition: 'League Title' | 'League Cup' | 'FA Cup' | 'Champions League' | 'Europa League';
  seasonLabel: string;
}

export interface TrophyCabinetRow {
  name: string;
  leagueTitles: number;
  leagueCups: number;
  faCups: number;
  championsLeagues: number;
  europaLeagues: number;
  totalTrophies: number;
  motmGolds: number;
  entries: TrophyEntry[];
}

export interface HeadToHeadSeasonRow {
  seasonId: SeasonId;
  shortLabel: string;
  title: string;
  rankA: number;
  rankB: number;
  ptsA: number;
  ptsB: number;
  gwWinsA: number;
  gwWinsB: number;
  gwDraws: number;
  hasGwData: boolean;
}

export interface HeadToHeadSideSummary {
  name: string;
  totalPoints: number;
  avgGw: number | null;
  bestGw: { score: number; gw: number; season: string } | null;
  worstGw: { score: number; gw: number; season: string } | null;
  gwHighs: number;
  gwLows: number;
  golds: number;
  totalMedals: number;
  trophies: number;
}

export interface HeadToHeadComparison {
  managerA: HeadToHeadSideSummary;
  managerB: HeadToHeadSideSummary;
  gwWinsA: number;
  gwWinsB: number;
  gwDraws: number;
  totalGwsCompared: number;
  seasonsAboveA: number;
  seasonsAboveB: number;
  sharedSeasons: HeadToHeadSeasonRow[];
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const MAP_2627_TO_2526: Record<string, number | null> = {
  CRB: 3,
  Max: 7,
  Sant: 2,
  Hoops: 1,
  Nick: 5,
  Noggo: 6,
  Mitch: 4,
  Ed: null,
};

function computeRanksForTotals(totals: number[]): number[] {
  const valid = totals.filter((s) => s > 0);
  if (valid.length === 0) return totals.map(() => 1);
  const sortedUnique = [...new Set(valid)].sort((a, b) => b - a);
  return totals.map((s) => (s > 0 ? sortedUnique.indexOf(s) + 1 : totals.length));
}

export function computeFullSeason(config: SeasonConfig): ComputedSeason {
  const managersCount = config.managers.length;
  const boundaries = config.boundaries ?? [3, 6, 9, 13, 18, 23, 27, 30, 34, 38];
  const prefill = config.prefill ?? [];
  const isLiveLike = config.id === '2627' || Boolean(config.isCustom);

  const gwSums = Array<number>(managersCount).fill(0);
  const gwCounts = Array<number>(managersCount).fill(0);
  const gwHighs = Array<number>(managersCount).fill(0);
  const gwLows = Array<number>(managersCount).fill(0);
  const golds = Array<number>(managersCount).fill(0);
  const silvers = Array<number>(managersCount).fill(0);
  const bronzes = Array<number>(managersCount).fill(0);

  const normalizedNames = config.managers.map((rawName, col) =>
    config.roster?.[col]?.manager
      ? normalizeName(config.roster[col].manager)
      : normalizeName(rawName)
  );

  // Build month index lookup for each GW 1..38
  const gwToMonth: { monthIdx: number; monthName: string }[] = [];
  const monthRanges: { monthIdx: number; monthName: string; startGw: number; endGw: number }[] = [];
  let cursor = 1;
  boundaries.forEach((endGw, idx) => {
    const mName = config.id === '2021' ? MONTH_NAMES[idx + 1] : MONTH_NAMES[idx];
    monthRanges.push({ monthIdx: idx, monthName: mName || 'Month', startGw: cursor, endGw });
    for (let g = cursor; g <= endGw; g++) {
      gwToMonth[g] = { monthIdx: idx, monthName: mName || 'Month' };
    }
    cursor = endGw + 1;
  });

  // Pass 1: per-GW raw values and absolute season GW high/low
  const rawGws: (number | null)[][] = [];
  const allValidGwScores: { gw: number; col: number; v: number }[] = [];

  for (let gw = 1; gw <= 38; gw++) {
    const rowData = prefill[gw - 1];
    const vals: (number | null)[] = Array.from({ length: managersCount }, (_, col) => {
      const v = rowData?.[col];
      return v !== null && v !== undefined && !Number.isNaN(v) ? v : null;
    });
    rawGws.push(vals);

    const validVals = vals.filter((v): v is number => v !== null);
    const played = validVals.some((v) => v !== 0);
    if (played) {
      vals.forEach((v, col) => {
        if (v !== null && v !== 0) {
          allValidGwScores.push({ gw, col, v });
        }
      });
    }
  }

  const absGwMax = allValidGwScores.length > 1 ? Math.max(...allValidGwScores.map((x) => x.v)) : null;
  const absGwMin = allValidGwScores.length > 1 ? Math.min(...allValidGwScores.map((x) => x.v)) : null;

  let seasonGwHigh: ComputedSeason['seasonGwHigh'] = null;
  let seasonGwLow: ComputedSeason['seasonGwLow'] = null;

  const gameweeks: GameweekRowData[] = [];
  let playedGws = 0;

  // Track cumulative rank history after each played GW
  const rankHistoryByCol: (number | null)[][] = Array.from({ length: managersCount }, () => []);
  let prevPlayedRanks: number[] | null = null;
  let latestPlayedRanks: number[] | null = null;

  for (let gw = 1; gw <= 38; gw++) {
    const vals = rawGws[gw - 1];
    const validVals = vals.filter((v): v is number => v !== null);
    const played = validVals.some((v) => v !== 0);
    const max = validVals.length ? Math.max(...validVals) : null;
    const min = validVals.length > 1 ? Math.min(...validVals) : null;

    if (played) {
      playedGws = gw;
    }

    const scores = vals.map((val, col) => {
      let isGwHigh = false;
      let isGwLow = false;
      if (val !== null && played) {
        gwSums[col] += val;
        gwCounts[col]++;
        if (val === max) {
          isGwHigh = true;
          gwHighs[col]++;
        } else if (val === min) {
          isGwLow = true;
          gwLows[col]++;
        }
      }
      const isSeasonHigh = played && val !== null && val !== 0 && absGwMax !== null && val === absGwMax;
      const isSeasonLow = played && val !== null && val !== 0 && absGwMin !== null && val === absGwMin;

      if (isSeasonHigh) {
        if (!seasonGwHigh) {
          seasonGwHigh = { score: val, gw, managers: [normalizedNames[col]] };
        } else if (!seasonGwHigh.managers.includes(normalizedNames[col])) {
          seasonGwHigh.managers.push(normalizedNames[col]);
        }
      }
      if (isSeasonLow) {
        if (!seasonGwLow) {
          seasonGwLow = { score: val, gw, managers: [normalizedNames[col]] };
        } else if (!seasonGwLow.managers.includes(normalizedNames[col])) {
          seasonGwLow.managers.push(normalizedNames[col]);
        }
      }

      return {
        colIndex: col,
        name: normalizedNames[col],
        value: played ? val : null,
        isGwHigh,
        isGwLow,
        isSeasonHigh,
        isSeasonLow,
      };
    });

    if (played) {
      const ranksNow = computeRanksForTotals(gwSums);
      prevPlayedRanks = latestPlayedRanks;
      latestPlayedRanks = ranksNow;
      ranksNow.forEach((r, col) => {
        rankHistoryByCol[col].push(r);
      });
    } else {
      rankHistoryByCol.forEach((arr) => arr.push(null));
    }

    const avgScore =
      played && validVals.length > 0
        ? validVals.reduce((a, b) => a + b, 0) / validVals.length
        : null;

    const mInfo = gwToMonth[gw] ?? { monthIdx: 0, monthName: 'Month' };
    gameweeks.push({
      gw,
      monthIdx: mInfo.monthIdx,
      monthName: mInfo.monthName,
      played,
      scores,
      maxScore: played ? max : null,
      minScore: played ? min : null,
      avgScore,
    });
  }

  // Monthly totals & medals
  const monthSumsMatrix: number[][] = [];
  const allMonthScores: { monthIdx: number; col: number; v: number }[] = [];

  monthRanges.forEach(({ monthIdx, startGw, endGw }) => {
    const mSums = Array<number>(managersCount).fill(0);
    for (let g = startGw; g <= endGw; g++) {
      const gwRow = rawGws[g - 1];
      if (!gwRow) continue;
      const played = gwRow.some((v) => v !== null && v !== 0);
      if (!played) continue;
      gwRow.forEach((v, c) => {
        if (v !== null) mSums[c] += v;
      });
    }
    monthSumsMatrix[monthIdx] = mSums;
    mSums.forEach((v, col) => {
      if (v > 0) allMonthScores.push({ monthIdx, col, v });
    });
  });

  const absMonthMax = allMonthScores.length > 1 ? Math.max(...allMonthScores.map((x) => x.v)) : null;
  const absMonthMin = allMonthScores.length > 1 ? Math.min(...allMonthScores.map((x) => x.v)) : null;

  let seasonMonthHigh: ComputedSeason['seasonMonthHigh'] = null;
  let seasonMonthLow: ComputedSeason['seasonMonthLow'] = null;

  const months: MonthRowData[] = monthRanges.map(({ monthIdx, monthName, startGw, endGw }) => {
    const mSums = monthSumsMatrix[monthIdx] ?? Array<number>(managersCount).fill(0);
    const validMSums = mSums.filter((v) => v > 0);
    const sortedM = [...new Set(validMSums)].sort((a, b) => b - a);

    const scores = mSums.map((sum, col) => {
      let medal: 'gold' | 'silver' | 'bronze' | null = null;
      if (sum > 0) {
        if (sum === sortedM[0]) {
          medal = 'gold';
          golds[col]++;
        } else if (sum === sortedM[1]) {
          medal = 'silver';
          silvers[col]++;
        } else if (sum === sortedM[2]) {
          medal = 'bronze';
          bronzes[col]++;
        }
      }
      const isSeasonHigh = sum > 0 && absMonthMax !== null && sum === absMonthMax;
      const isSeasonLow = sum > 0 && absMonthMin !== null && sum === absMonthMin;

      if (isSeasonHigh) {
        if (!seasonMonthHigh) {
          seasonMonthHigh = { score: sum, monthName, managers: [normalizedNames[col]] };
        } else if (!seasonMonthHigh.managers.includes(normalizedNames[col])) {
          seasonMonthHigh.managers.push(normalizedNames[col]);
        }
      }
      if (isSeasonLow) {
        if (!seasonMonthLow) {
          seasonMonthLow = { score: sum, monthName, managers: [normalizedNames[col]] };
        } else if (!seasonMonthLow.managers.includes(normalizedNames[col])) {
          seasonMonthLow.managers.push(normalizedNames[col]);
        }
      }

      return {
        colIndex: col,
        name: normalizedNames[col],
        value: sum > 0 ? sum : null,
        medal,
        isSeasonHigh,
        isSeasonLow,
      };
    });

    return {
      monthIdx,
      monthName,
      startGw,
      endGw,
      hasData: validMSums.length > 0,
      scores,
    };
  });

  // Ranks
  const finalRanks = computeRanksForTotals(gwSums);

  // Form (last 4 played GWs — live 26/27 and custom cloud seasons)
  const playedGwList = gameweeks.filter((g) => g.played).map((g) => g.gw);
  const last4Gws = isLiveLike ? playedGwList.slice(-4) : [];
  const formTotals = Array<number>(managersCount).fill(0);
  if (last4Gws.length > 0) {
    last4Gws.forEach((g) => {
      const row = rawGws[g - 1];
      if (!row) return;
      row.forEach((v, c) => {
        if (v !== null) formTotals[c] += v;
      });
    });
  }
  const validForm = formTotals.filter((t) => t > 0);
  const maxForm = validForm.length ? Math.max(...validForm) : 1;
  const sortedForm = [...new Set(validForm)].sort((a, b) => b - a);

  // 26/27 vs 25/26 pace comparison
  const data2526 = SEASON_CONFIGS['2526'].prefill ?? [];
  let champSum2526AtStage: number | null = null;
  if (config.id === '2627' && playedGws > 0) {
    let cs = 0;
    for (let g = 0; g < playedGws && g < data2526.length; g++) {
      const v = data2526[g][0]; // Ali is col 0 in 25/26
      if (!Number.isNaN(v)) cs += v;
    }
    champSum2526AtStage = cs;
  }

  const playedGwRows = gameweeks.filter((g) => g.played);

  const managers: ManagerSeasonStats[] = config.managers.map((rawName, col) => {
    const name = normalizedNames[col];
    const explicitTeam = config.roster?.[col]?.team?.trim();
    const resolvedTeam = explicitTeam || rawName;
    const teamName = resolvedTeam !== name ? resolvedTeam : null;
    const totalPoints = gwSums[col];
    const rank = finalRanks[col];
    const prevRank = prevPlayedRanks ? prevPlayedRanks[col] : null;
    const rankDelta = prevRank !== null ? prevRank - rank : null;
    const avgGw = gwCounts[col] > 0 ? totalPoints / gwCounts[col] : null;

    let formTotal: number | null = null;
    let formPct = 0;
    let formRank: number | null = null;
    let formTier: ManagerSeasonStats['formTier'] = null;

    if (isLiveLike && last4Gws.length > 0 && formTotals[col] > 0) {
      formTotal = formTotals[col];
      formPct = maxForm > 0 ? Math.round((formTotal / maxForm) * 100) : 0;
      formRank = sortedForm.indexOf(formTotal) + 1;
      const n = sortedForm.length;
      if (n <= 1 || formRank <= 2) formTier = 'elite';
      else if (formRank <= Math.ceil(n / 2)) formTier = 'good';
      else if (formRank === n) formTier = 'cold';
      else if (formRank === n - 1) formTier = 'poor';
      else formTier = 'mid';
    }

    let vsLastSeasonDiff: number | null = null;
    let vsChampDiff: number | null = null;
    if (config.id === '2627' && playedGws > 0) {
      const srcCol = MAP_2627_TO_2526[name];
      if (srcCol !== null && srcCol !== undefined) {
        let lastSum = 0;
        for (let g = 0; g < playedGws && g < data2526.length; g++) {
          const v = data2526[g][srcCol];
          if (!Number.isNaN(v)) lastSum += v;
        }
        vsLastSeasonDiff = totalPoints - lastSum;
      }
      if (champSum2526AtStage !== null) {
        vsChampDiff = totalPoints - champSum2526AtStage;
      }
    }

    // Consistency, streaks & best/worst GW
    let currentAboveAvgStreak = 0;
    let bestAboveAvgStreak = 0;
    let runningAbove = 0;
    let aboveAvgCount = 0;
    let bestGw: { gw: number; score: number } | null = null;
    let worstGw: { gw: number; score: number } | null = null;
    const playedValsForMgr: number[] = [];

    for (const gRow of playedGwRows) {
      const val = gRow.scores[col]?.value;
      const avg = gRow.avgScore;
      if (val === null || val === undefined) continue;
      playedValsForMgr.push(val);
      if (!bestGw || val > bestGw.score) bestGw = { gw: gRow.gw, score: val };
      if (!worstGw || val < worstGw.score) worstGw = { gw: gRow.gw, score: val };
      if (avg !== null) {
        if (val >= avg) {
          aboveAvgCount += 1;
          runningAbove += 1;
          if (runningAbove > bestAboveAvgStreak) bestAboveAvgStreak = runningAbove;
          currentAboveAvgStreak = currentAboveAvgStreak >= 0 ? currentAboveAvgStreak + 1 : 1;
        } else {
          runningAbove = 0;
          currentAboveAvgStreak = currentAboveAvgStreak <= 0 ? currentAboveAvgStreak - 1 : -1;
        }
      }
    }

    let stdDev: number | null = null;
    let consistencyLabel: ManagerSeasonStats['consistencyLabel'] = null;
    if (playedValsForMgr.length >= 2 && avgGw !== null) {
      const variance =
        playedValsForMgr.reduce((sum, v) => sum + Math.pow(v - avgGw, 2), 0) /
        playedValsForMgr.length;
      stdDev = Math.sqrt(variance);
      if (stdDev < 10) consistencyLabel = 'Steady';
      else if (stdDev < 14) consistencyLabel = 'Balanced';
      else consistencyLabel = 'Boom-or-Bust';
    }

    const projectedTotal =
      avgGw !== null && playedGws > 0 && playedGws < 38 ? Math.round(avgGw * 38) : null;

    const monthlyScores = months.map((m) => {
      const sc = m.scores[col];
      return {
        monthIdx: m.monthIdx,
        monthName: m.monthName,
        startGw: m.startGw,
        endGw: m.endGw,
        score: sc.value,
        medal: sc.medal,
        isSeasonHigh: sc.isSeasonHigh,
        isSeasonLow: sc.isSeasonLow,
      };
    });

    return {
      colIndex: col,
      rawName,
      name,
      teamName,
      rank,
      prevRank,
      rankDelta,
      rankHistory: rankHistoryByCol[col],
      totalPoints,
      avgGw,
      gwCount: gwCounts[col],
      gwHighs: gwHighs[col],
      gwLows: gwLows[col],
      golds: golds[col],
      silvers: silvers[col],
      bronzes: bronzes[col],
      formTotal,
      formPct,
      formRank,
      formTier,
      vsLastSeasonDiff,
      vsChampDiff,
      currentAboveAvgStreak,
      bestAboveAvgStreak,
      aboveAvgCount,
      stdDev,
      consistencyLabel,
      bestGw,
      worstGw,
      projectedTotal,
      gwScores: gameweeks.map((g) => g.scores[col].value),
      monthlyScores,
    };
  });

  return {
    id: config.id,
    config,
    playedGws,
    totalGws: 38,
    managers,
    gameweeks,
    months,
    seasonGwHigh,
    seasonGwLow,
    seasonMonthHigh,
    seasonMonthLow,
    last4Gws,
    champSum2526AtStage,
  };
}

function computeMonthlySeason(config: SeasonConfig): ComputedSeason {
  const managersCount = config.managers.length;
  const normalizedNames = config.managers.map(normalizeName);
  const monthlyData = config.monthlyData ?? [];

  const golds = Array<number>(managersCount).fill(0);
  const silvers = Array<number>(managersCount).fill(0);
  const bronzes = Array<number>(managersCount).fill(0);
  const sums = Array<number>(managersCount).fill(0);

  const allScores: { monthIdx: number; col: number; v: number }[] = [];
  monthlyData.forEach((row, monthIdx) => {
    row.forEach((val, col) => {
      if (val > 0) {
        sums[col] += val;
        allScores.push({ monthIdx, col, v: val });
      }
    });
  });

  const absMax = allScores.length > 1 ? Math.max(...allScores.map((x) => x.v)) : null;
  const absMin = allScores.length > 1 ? Math.min(...allScores.map((x) => x.v)) : null;

  let seasonMonthHigh: ComputedSeason['seasonMonthHigh'] = null;
  let seasonMonthLow: ComputedSeason['seasonMonthLow'] = null;

  const months: MonthRowData[] = Array.from({ length: 10 }, (_, idx) => {
    const row = monthlyData[idx];
    const monthName = MONTH_NAMES[idx] || `Month ${idx + 1}`;
    if (!row) {
      return {
        monthIdx: idx,
        monthName,
        startGw: null,
        endGw: null,
        hasData: false,
        scores: normalizedNames.map((name, colIndex) => ({
          colIndex,
          name,
          value: null,
          medal: null,
          isSeasonHigh: false,
          isSeasonLow: false,
        })),
      };
    }

    const valid = row.filter((v) => !Number.isNaN(v) && v > 0);
    const sortedM = [...new Set(valid)].sort((a, b) => b - a);

    const scores = row.map((val, col) => {
      let medal: 'gold' | 'silver' | 'bronze' | null = null;
      if (val > 0) {
        if (val === sortedM[0]) {
          medal = 'gold';
          golds[col]++;
        } else if (val === sortedM[1]) {
          medal = 'silver';
          silvers[col]++;
        } else if (val === sortedM[2]) {
          medal = 'bronze';
          bronzes[col]++;
        }
      }
      const isSeasonHigh = val > 0 && absMax !== null && val === absMax;
      const isSeasonLow = val > 0 && absMin !== null && val === absMin;

      if (isSeasonHigh) {
        if (!seasonMonthHigh) {
          seasonMonthHigh = { score: val, monthName, managers: [normalizedNames[col]] };
        } else if (!seasonMonthHigh.managers.includes(normalizedNames[col])) {
          seasonMonthHigh.managers.push(normalizedNames[col]);
        }
      }
      if (isSeasonLow) {
        if (!seasonMonthLow) {
          seasonMonthLow = { score: val, monthName, managers: [normalizedNames[col]] };
        } else if (!seasonMonthLow.managers.includes(normalizedNames[col])) {
          seasonMonthLow.managers.push(normalizedNames[col]);
        }
      }

      return {
        colIndex: col,
        name: normalizedNames[col],
        value: val > 0 ? val : null,
        medal,
        isSeasonHigh,
        isSeasonLow,
      };
    });

    return {
      monthIdx: idx,
      monthName,
      startGw: null,
      endGw: null,
      hasData: valid.length > 0,
      scores,
    };
  });

  const ptsSource = config.finalTotals || sums;
  const validSums = ptsSource.filter((s) => s > 0);
  const sorted = [...new Set(validSums)].sort((a, b) => b - a);
  const gwsCovered = config.gwsCovered ?? 38;

  const managers: ManagerSeasonStats[] = config.managers.map((rawName, col) => {
    const name = normalizedNames[col];
    const teamName = rawName !== name ? rawName : null;
    const totalPoints = ptsSource[col] || 0;
    let rank = sorted.indexOf(totalPoints) + 1;
    if (config.isCovid && config.forcedRanks) {
      rank = config.forcedRanks[col];
    }

    const monthlyScores = months.map((m) => {
      const sc = m.scores[col];
      return {
        monthIdx: m.monthIdx,
        monthName: m.monthName,
        startGw: null,
        endGw: null,
        score: sc.value,
        medal: sc.medal,
        isSeasonHigh: sc.isSeasonHigh,
        isSeasonLow: sc.isSeasonLow,
      };
    });

    return {
      colIndex: col,
      rawName,
      name,
      teamName,
      rank,
      prevRank: null,
      rankDelta: null,
      rankHistory: [],
      totalPoints,
      avgGw: gwsCovered > 0 && totalPoints > 0 ? totalPoints / gwsCovered : null,
      gwCount: gwsCovered,
      gwHighs: 0,
      gwLows: 0,
      golds: golds[col],
      silvers: silvers[col],
      bronzes: bronzes[col],
      formTotal: null,
      formPct: 0,
      formRank: null,
      formTier: null,
      vsLastSeasonDiff: null,
      vsChampDiff: null,
      currentAboveAvgStreak: 0,
      bestAboveAvgStreak: 0,
      aboveAvgCount: 0,
      stdDev: null,
      consistencyLabel: null,
      bestGw: null,
      worstGw: null,
      projectedTotal: null,
      gwScores: [],
      monthlyScores,
    };
  });

  return {
    id: config.id,
    config,
    playedGws: gwsCovered,
    totalGws: 38,
    managers,
    gameweeks: [],
    months,
    seasonGwHigh: null,
    seasonGwLow: null,
    seasonMonthHigh,
    seasonMonthLow,
    last4Gws: [],
    champSum2526AtStage: null,
  };
}

// Compute and memoize all built-in seasons once at module load
export const COMPUTED_SEASONS: Record<string, ComputedSeason> = SEASON_ORDER.reduce(
  (acc, id) => {
    const cfg = SEASON_CONFIGS[id];
    acc[id] = cfg.type === 'full' ? computeFullSeason(cfg) : computeMonthlySeason(cfg);
    return acc;
  },
  {} as Record<string, ComputedSeason>
);

export function computeSeasonFromConfig(
  baseCfg: SeasonConfig,
  gwOverrides: Record<number, number[]> = {}
): ComputedSeason {
  if (baseCfg.type !== 'full') {
    return computeMonthlySeason(baseCfg);
  }

  const overrideGws = Object.keys(gwOverrides)
    .map(Number)
    .filter((gw) => Number.isInteger(gw) && gw >= 1 && gw <= 38);

  const basePrefill = baseCfg.prefill ?? [];
  if (overrideGws.length === 0 && COMPUTED_SEASONS[baseCfg.id] && !baseCfg.isCustom) {
    return COMPUTED_SEASONS[baseCfg.id];
  }

  const maxGw = Math.max(basePrefill.length, ...(overrideGws.length ? overrideGws : [0]));
  const mergedPrefill: number[][] = Array.from({ length: maxGw }, (_, idx) => {
    const gw = idx + 1;
    const overrideRow = gwOverrides[gw];
    if (overrideRow && overrideRow.length === baseCfg.managers.length) {
      return overrideRow;
    }
    return basePrefill[idx] ?? Array<number>(baseCfg.managers.length).fill(0);
  });

  return computeFullSeason({
    ...baseCfg,
    prefill: mergedPrefill,
  });
}

export function computeSeasonWithOverrides(
  seasonId: SeasonId,
  gwOverrides: Record<number, number[]>
): ComputedSeason {
  const baseCfg = SEASON_CONFIGS[seasonId];
  return computeSeasonFromConfig(baseCfg, gwOverrides);
}

export function computeAllTimeRecords(): {
  avgFinishList: AllTimeManagerRecord[];
  aggregateList: AllTimeManagerRecord[];
  singleSeasonRecords: SingleSeasonRecordRow[];
  globalAvgField: number;
} {
  const globalStats: Record<
    string,
    {
      ranks: number[];
      fieldSizes: number[];
      best: number;
      worst: number;
      pts: number;
      gwPts: number;
      gwHighs: number;
      gwLows: number;
      golds: number;
      silvers: number;
      bronzes: number;
      gwCount: number;
      count: number;
    }
  > = {};

  const allFieldSizes: number[] = [];

  SEASON_ORDER.forEach((id) => {
    const season = COMPUTED_SEASONS[id];
    if (!season.config.includeInRecords) return;

    const fieldSize = season.config.managers.length;
    allFieldSizes.push(fieldSize);

    season.managers.forEach((mgr) => {
      if (!globalStats[mgr.name]) {
        globalStats[mgr.name] = {
          ranks: [],
          fieldSizes: [],
          best: mgr.rank,
          worst: mgr.rank,
          pts: 0,
          gwPts: 0,
          gwHighs: 0,
          gwLows: 0,
          golds: 0,
          silvers: 0,
          bronzes: 0,
          gwCount: 0,
          count: 0,
        };
      }
      const g = globalStats[mgr.name];
      g.ranks.push(mgr.rank);
      g.fieldSizes.push(fieldSize);
      g.count += 1;
      if (mgr.rank < g.best) g.best = mgr.rank;
      if (mgr.rank > g.worst) g.worst = mgr.rank;

      g.pts += mgr.totalPoints;
      g.gwHighs += mgr.gwHighs;
      g.gwLows += mgr.gwLows;
      g.gwPts += mgr.gwCount > 0 ? mgr.totalPoints : 0;
      g.golds += mgr.golds;
      g.silvers += mgr.silvers;
      g.bronzes += mgr.bronzes;
      g.gwCount += mgr.gwCount;
    });
  });

  const globalAvgField =
    allFieldSizes.reduce((a, b) => a + b, 0) / Math.max(1, allFieldSizes.length);

  const avgFinishList: AllTimeManagerRecord[] = Object.entries(globalStats)
    .map(([name, data]) => {
      const percentiles = data.ranks.map((r, i) => (r - 1) / (data.fieldSizes[i] - 1));
      const avgPercentile = percentiles.reduce((a, b) => a + b, 0) / percentiles.length;
      const avgFinish = avgPercentile * (globalAvgField - 1) + 1;
      return {
        name,
        avgFinish,
        bestFinish: data.best,
        worstFinish: data.worst,
        seasonsPlayed: data.count,
        totalPoints: data.pts,
        gwHighs: data.gwHighs,
        gwLows: data.gwLows,
        golds: data.golds,
        silvers: data.silvers,
        bronzes: data.bronzes,
        avgGwScore: data.gwCount > 0 ? data.gwPts / data.gwCount : null,
        gwCount: data.gwCount,
      };
    })
    .sort((a, b) => a.avgFinish - b.avgFinish);

  const aggregateList = [...avgFinishList].sort((a, b) => b.totalPoints - a.totalPoints);

  // Single season records
  type RecAcc = { score: number; holders: string[]; seasons: string[] };
  let highestGW: RecAcc = { score: -Infinity, holders: [], seasons: [] };
  let lowestGW: RecAcc = { score: Infinity, holders: [], seasons: [] };
  let mostWins: RecAcc = { score: -1, holders: [], seasons: [] };
  let mostLosses: RecAcc = { score: -1, holders: [], seasons: [] };
  let leastWins: RecAcc = { score: Infinity, holders: [], seasons: [] };
  let highestTotal: RecAcc = { score: -Infinity, holders: [], seasons: [] };
  let lowestTotal: RecAcc = { score: Infinity, holders: [], seasons: [] };
  let highestMoTM: RecAcc = { score: -Infinity, holders: [], seasons: [] };
  let lowestMoTM: RecAcc = { score: Infinity, holders: [], seasons: [] };
  let mostMoTM: RecAcc = { score: -1, holders: [], seasons: [] };

  const updateMax = (acc: RecAcc, val: number, holder: string, season: string): RecAcc => {
    if (val > acc.score) return { score: val, holders: [holder], seasons: [season] };
    if (val === acc.score) {
      if (!acc.holders.includes(holder)) acc.holders.push(holder);
      if (!acc.seasons.includes(season)) acc.seasons.push(season);
    }
    return acc;
  };

  const updateMin = (acc: RecAcc, val: number, holder: string, season: string): RecAcc => {
    if (val < acc.score) return { score: val, holders: [holder], seasons: [season] };
    if (val === acc.score) {
      if (!acc.holders.includes(holder)) acc.holders.push(holder);
      if (!acc.seasons.includes(season)) acc.seasons.push(season);
    }
    return acc;
  };

  SEASON_ORDER.forEach((id) => {
    const cfg = SEASON_CONFIGS[id];
    if (cfg.type !== 'full' || !cfg.prefill || !cfg.includeInRecords) return;

    const data = cfg.prefill;
    const mgrs = cfg.managers.map(normalizeName);
    const n = mgrs.length;
    const label = cfg.shortLabel;

    const totals = Array<number>(n).fill(0);
    const wins = Array<number>(n).fill(0);
    const losses = Array<number>(n).fill(0);

    data.forEach((row) => {
      const valid = row.filter((v) => !Number.isNaN(v) && v !== 0);
      if (valid.length < 2) return;
      const mx = Math.max(...valid);
      const mn = Math.min(...valid);
      row.forEach((v, c) => {
        if (Number.isNaN(v) || v === 0) return;
        totals[c] += v;
        if (v === mx) wins[c]++;
        if (v === mn) losses[c]++;
        highestGW = updateMax(highestGW, v, mgrs[c], label);
        lowestGW = updateMin(lowestGW, v, mgrs[c], label);
      });
    });

    totals.forEach((t, c) => {
      highestTotal = updateMax(highestTotal, t, mgrs[c], label);
      if (t > 0) lowestTotal = updateMin(lowestTotal, t, mgrs[c], label);
    });
    wins.forEach((w, c) => {
      mostWins = updateMax(mostWins, w, mgrs[c], label);
      leastWins = updateMin(leastWins, w, mgrs[c], label);
    });
    losses.forEach((l, c) => {
      mostLosses = updateMax(mostLosses, l, mgrs[c], label);
    });

    let curGw = 1;
    const golds = Array<number>(n).fill(0);
    (cfg.boundaries ?? []).forEach((endGw) => {
      const mSums = Array<number>(n).fill(0);
      for (let g = curGw; g <= endGw; g++) {
        if (data[g - 1]) {
          data[g - 1].forEach((v, c) => {
            if (!Number.isNaN(v)) mSums[c] += v;
          });
        }
      }
      curGw = endGw + 1;
      const valid = mSums.filter((v) => v > 0);
      if (!valid.length) return;
      const sorted = [...new Set(valid)].sort((a, b) => b - a);
      mSums.forEach((sum, c) => {
        if (sum <= 0) return;
        highestMoTM = updateMax(highestMoTM, sum, mgrs[c], label);
        lowestMoTM = updateMin(lowestMoTM, sum, mgrs[c], label);
        if (sum === sorted[0]) golds[c]++;
      });
    });

    golds.forEach((g, c) => {
      mostMoTM = updateMax(mostMoTM, g, mgrs[c], label);
    });
  });

  // Also include 19/20 official final totals for Highest/Lowest Total
  const cfg1920 = SEASON_CONFIGS['1920'];
  if (cfg1920.finalTotals) {
    const mgrs = cfg1920.managers.map(normalizeName);
    cfg1920.finalTotals.forEach((t, c) => {
      highestTotal = updateMax(highestTotal, t, mgrs[c], '19/20');
      if (t > 0) lowestTotal = updateMin(lowestTotal, t, mgrs[c], '19/20');
    });
  }

  const fmt = (o: RecAcc) => ({
    holder: [...new Set(o.holders)].join(', '),
    score: String(o.score),
    season: [...new Set(o.seasons)].join(', '),
  });

  const singleSeasonRecords: SingleSeasonRecordRow[] = [
    { record: 'Highest GW', ...fmt(highestGW), category: 'gameweek' },
    { record: 'Lowest GW', ...fmt(lowestGW), category: 'gameweek' },
    { record: 'Most GW Wins', ...fmt(mostWins), category: 'gameweek' },
    { record: 'Most GW Losses', ...fmt(mostLosses), category: 'gameweek' },
    { record: 'Least GW Wins', ...fmt(leastWins), category: 'gameweek' },
    { record: 'Highest MoTM', ...fmt(highestMoTM), category: 'monthly' },
    { record: 'Lowest MoTM', ...fmt(lowestMoTM), category: 'monthly' },
    { record: 'Most MoTM', ...fmt(mostMoTM), category: 'monthly' },
    { record: 'Highest Total', ...fmt(highestTotal), category: 'season' },
    { record: 'Lowest Total', ...fmt(lowestTotal), category: 'season' },
    ...MANUAL_SINGLE_SEASON_RECORDS.map((r) => ({ ...r, category: 'special' as const })),
  ];

  return {
    avgFinishList,
    aggregateList,
    singleSeasonRecords,
    globalAvgField,
  };
}

function getCupSideTotal(side: CupSide): number | null {
  if (!side.legs || side.legs.length === 0 || side.legs.includes(null)) return null;
  return side.legs.reduce<number>((sum, leg) => sum + (leg ?? 0), 0);
}

export function resolveCupChampionName(
  comp: CupCompetition,
  season?: ComputedSeason
): string | null {
  const rounds = comp.rounds ?? [];
  if (rounds.length === 0) return null;
  const finalRound = rounds[rounds.length - 1];
  const finalTie = finalRound.ties[0];
  if (!finalTie) return null;

  let winningSide: CupSide | null = null;
  if (finalTie.winnerSide === 'a') winningSide = finalTie.a;
  else if (finalTie.winnerSide === 'b') winningSide = finalTie.b;
  else {
    const totalA = getCupSideTotal(finalTie.a);
    const totalB = getCupSideTotal(finalTie.b);
    if (totalA !== null && totalB !== null && totalA !== totalB) {
      winningSide = totalA > totalB ? finalTie.a : finalTie.b;
    }
  }

  if (!winningSide || winningSide.placeholder) return null;

  if (winningSide.team && season) {
    const cleanTeam = winningSide.team.replace(/[\u2018\u2019]/g, "'").toLowerCase();
    const matched = season.managers.find(
      (m) =>
        (m.teamName && m.teamName.replace(/[\u2018\u2019]/g, "'").toLowerCase() === cleanTeam) ||
        m.name.toLowerCase() === cleanTeam
    );
    if (matched) return matched.name;
  }

  if (winningSide.team) return normalizeName(winningSide.team);
  if (winningSide.mgr) return normalizeName(winningSide.mgr);
  return null;
}

export function computeTrophyCabinet(
  allSeasons: ComputedSeason[],
  resolvedCupsBySeason: Record<string, Record<string, CupCompetition>>
): TrophyCabinetRow[] {
  const map = new Map<string, TrophyCabinetRow>();

  const ensure = (name: string): TrophyCabinetRow => {
    let row = map.get(name);
    if (!row) {
      row = {
        name,
        leagueTitles: 0,
        leagueCups: 0,
        faCups: 0,
        championsLeagues: 0,
        europaLeagues: 0,
        totalTrophies: 0,
        motmGolds: 0,
        entries: [],
      };
      map.set(name, row);
    }
    return row;
  };

  allSeasons.forEach((season) => {
    // Include everyone in the league so all managers are represented
    season.managers.forEach((mgr) => {
      const row = ensure(mgr.name);
      if (season.config.includeInRecords) {
        row.motmGolds += mgr.golds;
        if (mgr.rank === 1) {
          row.leagueTitles += 1;
          row.totalTrophies += 1;
          row.entries.push({
            competition: 'League Title',
            seasonLabel: season.config.shortLabel,
          });
        }
      }
    });

    // Include decided cup winners (live 26/27 & any future seasons too)
    const cups = resolvedCupsBySeason[season.id] ?? CUP_SEASONS[season.id];
    if (cups) {
      Object.entries(cups).forEach(([cupName, comp]) => {
        const champ = resolveCupChampionName(comp, season);
        if (!champ) return;
        const row = ensure(champ);
        if (cupName === 'League Cup') {
          row.leagueCups += 1;
          row.totalTrophies += 1;
          row.entries.push({ competition: 'League Cup', seasonLabel: season.config.shortLabel });
        } else if (cupName === 'FA Cup') {
          row.faCups += 1;
          row.totalTrophies += 1;
          row.entries.push({ competition: 'FA Cup', seasonLabel: season.config.shortLabel });
        } else if (cupName === 'Champions League') {
          row.championsLeagues += 1;
          row.totalTrophies += 1;
          row.entries.push({
            competition: 'Champions League',
            seasonLabel: season.config.shortLabel,
          });
        } else if (cupName === 'Europa League') {
          row.europaLeagues += 1;
          row.totalTrophies += 1;
          row.entries.push({
            competition: 'Europa League',
            seasonLabel: season.config.shortLabel,
          });
        }
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.totalTrophies !== a.totalTrophies) return b.totalTrophies - a.totalTrophies;
    if (b.leagueTitles !== a.leagueTitles) return b.leagueTitles - a.leagueTitles;
    if (b.motmGolds !== a.motmGolds) return b.motmGolds - a.motmGolds;
    return a.name.localeCompare(b.name);
  });
}

export function computeHeadToHead(
  nameA: string,
  nameB: string,
  allSeasons: ComputedSeason[],
  trophyCabinet: TrophyCabinetRow[],
  seasonFilter: SeasonId | 'all' = 'all'
): HeadToHeadComparison {
  const trophiesByName = new Map(trophyCabinet.map((r) => [r.name, r.totalTrophies]));

  const initSide = (name: string): HeadToHeadSideSummary => ({
    name,
    totalPoints: 0,
    avgGw: null,
    bestGw: null,
    worstGw: null,
    gwHighs: 0,
    gwLows: 0,
    golds: 0,
    totalMedals: 0,
    trophies: trophiesByName.get(name) ?? 0,
  });

  const sideA = initSide(nameA);
  const sideB = initSide(nameB);

  let gwPtsA = 0;
  let gwCountA = 0;
  let gwPtsB = 0;
  let gwCountB = 0;

  let gwWinsA = 0;
  let gwWinsB = 0;
  let gwDraws = 0;
  let seasonsAboveA = 0;
  let seasonsAboveB = 0;
  const sharedSeasons: HeadToHeadSeasonRow[] = [];

  const targetSeasons =
    seasonFilter === 'all'
      ? allSeasons
      : allSeasons.filter((s) => s.id === seasonFilter);

  for (const season of targetSeasons) {
    const mgrA = season.managers.find((m) => m.name === nameA);
    const mgrB = season.managers.find((m) => m.name === nameB);

    const accumulateMgr = (mgr: ManagerSeasonStats, side: HeadToHeadSideSummary, isA: boolean) => {
      side.totalPoints += mgr.totalPoints;
      side.gwHighs += mgr.gwHighs;
      side.gwLows += mgr.gwLows;
      side.golds += mgr.golds;
      side.totalMedals += mgr.golds + mgr.silvers + mgr.bronzes;

      if (mgr.gwCount > 0) {
        if (isA) {
          gwPtsA += mgr.totalPoints;
          gwCountA += mgr.gwCount;
        } else {
          gwPtsB += mgr.totalPoints;
          gwCountB += mgr.gwCount;
        }
      }

      if (mgr.bestGw && (!side.bestGw || mgr.bestGw.score > side.bestGw.score)) {
        side.bestGw = {
          score: mgr.bestGw.score,
          gw: mgr.bestGw.gw,
          season: season.config.shortLabel,
        };
      }
      if (mgr.worstGw && (!side.worstGw || mgr.worstGw.score < side.worstGw.score)) {
        side.worstGw = {
          score: mgr.worstGw.score,
          gw: mgr.worstGw.gw,
          season: season.config.shortLabel,
        };
      }
    };

    if (mgrA) accumulateMgr(mgrA, sideA, true);
    if (mgrB) accumulateMgr(mgrB, sideB, false);

    if (mgrA && mgrB) {
      if (mgrA.rank < mgrB.rank) seasonsAboveA += 1;
      else if (mgrB.rank < mgrA.rank) seasonsAboveB += 1;

      let sWinsA = 0;
      let sWinsB = 0;
      let sDraws = 0;

      if (season.config.type === 'full') {
        for (const gwRow of season.gameweeks) {
          if (!gwRow.played) continue;
          const va = gwRow.scores[mgrA.colIndex]?.value;
          const vb = gwRow.scores[mgrB.colIndex]?.value;
          if (va === null || va === undefined || vb === null || vb === undefined) continue;
          if (va > vb) sWinsA += 1;
          else if (vb > va) sWinsB += 1;
          else sDraws += 1;
        }
      }

      gwWinsA += sWinsA;
      gwWinsB += sWinsB;
      gwDraws += sDraws;

      sharedSeasons.push({
        seasonId: season.id,
        shortLabel: season.config.shortLabel,
        title: season.config.title,
        rankA: mgrA.rank,
        rankB: mgrB.rank,
        ptsA: mgrA.totalPoints,
        ptsB: mgrB.totalPoints,
        gwWinsA: sWinsA,
        gwWinsB: sWinsB,
        gwDraws: sDraws,
        hasGwData: season.config.type === 'full' && sWinsA + sWinsB + sDraws > 0,
      });
    }
  }

  sideA.avgGw = gwCountA > 0 ? gwPtsA / gwCountA : null;
  sideB.avgGw = gwCountB > 0 ? gwPtsB / gwCountB : null;

  return {
    managerA: sideA,
    managerB: sideB,
    gwWinsA,
    gwWinsB,
    gwDraws,
    totalGwsCompared: gwWinsA + gwWinsB + gwDraws,
    seasonsAboveA,
    seasonsAboveB,
    sharedSeasons,
  };
}

export const CRB_TRACKER_APP_URL = 'https://pineapplebum.github.io/CRB-Tracker-App/';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface GwTopPlayerEntry {
  managerName: string;
  playerName: string;
  points: number;
}

export function buildGwRecapText(
  season: ComputedSeason,
  gw: number,
  appUrl: string = CRB_TRACKER_APP_URL,
  gwBenchPoints?: (number | null)[] | null,
  cupLines?: string[] | null,
  gwTopPlayers?: GwTopPlayerEntry[] | null
): string {
  const gwRow = season.gameweeks.find((g) => g.gw === gw && g.played);
  if (!gwRow) {
    return appUrl
      ? `${season.config.title} — GW ${gw} Recap\n\n🔗 View latest data: ${appUrl}`
      : `${season.config.title} — GW ${gw} Recap`;
  }

  const rankedGw = [...gwRow.scores]
    .filter((s) => s.value !== null)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  const winners = rankedGw.filter((s) => s.value === gwRow.maxScore);
  const losers = rankedGw.filter((s) => s.value === gwRow.minScore);

  // Highest scoring individual player across all Starting XIs for this GW
  let topPlayerLine = '';
  if (Array.isArray(gwTopPlayers) && gwTopPlayers.length > 0) {
    const byManager = new Map<string, { players: string[]; points: number }>();
    for (const entry of gwTopPlayers) {
      const existing = byManager.get(entry.managerName);
      if (existing) {
        if (!existing.players.includes(entry.playerName)) {
          existing.players.push(entry.playerName);
        }
      } else {
        byManager.set(entry.managerName, {
          players: [entry.playerName],
          points: entry.points,
        });
      }
    }
    const parts = Array.from(byManager.entries()).map(
      ([mgrName, { players, points }]) => `${mgrName} (${players.join(' & ')} ${points}pts)`
    );
    if (parts.length > 0) {
      topPlayerLine = `⭐ Top Player: ${parts.join(' & ')}`;
    }
  }

  // Worst bench blunder for this GW (when live lineup data is available)
  let benchBlunderLine = '';
  if (Array.isArray(gwBenchPoints) && gwBenchPoints.length === season.managers.length) {
    let maxBench = 0;
    for (const val of gwBenchPoints) {
      if (typeof val === 'number' && val > maxBench) maxBench = val;
    }
    if (maxBench > 0) {
      const benchVictims = season.managers
        .filter((m) => gwBenchPoints[m.colIndex] === maxBench)
        .map((m) => m.name);
      if (benchVictims.length > 0) {
        benchBlunderLine = `🪑 Bench Blunder: ${benchVictims.join(' & ')} (${maxBench} pts on bench)`;
      }
    }
  }

  // Standings up to this specific GW
  const cumulative = season.managers.map((m) => {
    let pts = 0;
    for (let g = 1; g <= gw; g++) {
      const v = m.gwScores[g - 1];
      if (v !== null && v !== undefined) pts += v;
    }
    const rankNow = m.rankHistory[gw - 1] ?? m.rank;
    const rankPrev = gw > 1 ? m.rankHistory[gw - 2] ?? null : null;
    const delta = rankPrev !== null ? rankPrev - rankNow : 0;
    return { name: m.name, pts, rankNow, delta };
  });

  const sortedStandings = [...cumulative].sort((a, b) => a.rankNow - b.rankNow || b.pts - a.pts);
  const leaderPts = sortedStandings[0]?.pts ?? 0;

  const climbers = cumulative.filter((c) => c.delta > 0).sort((a, b) => b.delta - a.delta);
  const topClimber = climbers[0];

  // MoTM leader for the month containing this GW
  const month = season.months.find((m) => m.monthIdx === gwRow.monthIdx);
  let motmLine = '';
  if (month && month.hasData) {
    const mRanked = [...month.scores]
      .filter((s) => s.value !== null)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    if (mRanked.length > 0 && mRanked[0].value !== null) {
      const topScore = mRanked[0].value;
      const leaders = mRanked.filter((s) => s.value === topScore).map((s) => s.name);
      const isComplete = month.endGw !== null && season.playedGws >= month.endGw;
      motmLine = `📅 ${month.monthName} MoTM${isComplete ? ' Winner' : ' Leader'}: ${leaders.join(
        ' & '
      )} (${topScore} pts)`;
    }
  }

  const lines: string[] = [
    `⚽ ${season.config.title} — GW ${gw} Recap`,
    `🏆 GW Winner: ${winners.map((w) => w.name).join(' & ')} (${gwRow.maxScore} pts)`,
    `🥄 Wooden Spoon: ${losers.map((l) => l.name).join(' & ')} (${gwRow.minScore} pts)`,
    `📊 League Avg: ${gwRow.avgScore !== null ? gwRow.avgScore.toFixed(1) : '—'} pts`,
  ];

  if (topPlayerLine) {
    lines.push(topPlayerLine);
  }

  if (benchBlunderLine) {
    lines.push(benchBlunderLine);
  }

  if (topClimber) {
    lines.push(
      `📈 Biggest Mover: ${topClimber.name} (+${topClimber.delta} to ${ordinal(topClimber.rankNow)})`
    );
  }

  if (motmLine) {
    lines.push(motmLine);
  }

  lines.push('');
  lines.push(`🏅 Top 3 after GW ${gw}:`);
  sortedStandings.slice(0, 3).forEach((s, i) => {
    const gap = i === 0 ? '' : ` (-${leaderPts - s.pts})`;
    lines.push(`${i + 1}. ${s.name} — ${s.pts} pts${gap}`);
  });

  if (Array.isArray(cupLines) && cupLines.length > 0) {
    lines.push('');
    lines.push(...cupLines);
  }

  if (appUrl) {
    lines.push('');
    lines.push(`🔗 View latest data: ${appUrl}`);
  }

  return lines.join('\n');
}

export function buildGwRecapHtml(
  season: ComputedSeason,
  gw: number,
  appUrl: string = CRB_TRACKER_APP_URL,
  gwBenchPoints?: (number | null)[] | null,
  cupLines?: string[] | null,
  gwTopPlayers?: GwTopPlayerEntry[] | null
): string {
  const plain = buildGwRecapText(season, gw, '', gwBenchPoints, cupLines, gwTopPlayers);
  const htmlBody = plain
    .split('\n')
    .map((line) => (line ? escapeHtml(line) : ''))
    .join('<br />');
  const safeHref = escapeHtml(appUrl);
  return `<div>${htmlBody}<br /><br />🔗 <a href="${safeHref}">View latest data</a></div>`;
}

export function formatScoreUpdateTime(
  timestampMs: number | null | undefined
): { short: string; full: string } | null {
  if (!timestampMs || !Number.isFinite(timestampMs)) return null;
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return null;

  const timePart = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfDate) / 86_400_000);

  let datePart: string;
  if (dayDiff === 0) {
    datePart = 'Today';
  } else if (dayDiff === 1) {
    datePart = 'Yesterday';
  } else {
    datePart = new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
    }).format(date);
  }

  const full = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  return {
    short: `${datePart}, ${timePart}`,
    full,
  };
}
