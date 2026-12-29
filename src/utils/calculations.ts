import {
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
  teamName: string | null; // Shown when rawName differs from normalized name (e.g. 26/27)
  rank: number;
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

function computeFullSeason(config: SeasonConfig): ComputedSeason {
  const managersCount = config.managers.length;
  const boundaries = config.boundaries ?? [];
  const prefill = config.prefill ?? [];

  const gwSums = Array<number>(managersCount).fill(0);
  const gwCounts = Array<number>(managersCount).fill(0);
  const gwHighs = Array<number>(managersCount).fill(0);
  const gwLows = Array<number>(managersCount).fill(0);
  const golds = Array<number>(managersCount).fill(0);
  const silvers = Array<number>(managersCount).fill(0);
  const bronzes = Array<number>(managersCount).fill(0);

  const normalizedNames = config.managers.map(normalizeName);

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

  // Pass 1: per-GW high/low and absolute season GW high/low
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
  const validSums = gwSums.filter((s) => s > 0);
  const sortedUniqueSums = [...new Set(validSums)].sort((a, b) => b - a);

  // Form (last 4 played GWs — live season 26/27)
  const playedGwList = gameweeks.filter((g) => g.played).map((g) => g.gw);
  const last4Gws = config.id === '2627' ? playedGwList.slice(-4) : [];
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

  const managers: ManagerSeasonStats[] = config.managers.map((rawName, col) => {
    const name = normalizedNames[col];
    const teamName = rawName !== name ? rawName : null;
    const totalPoints = gwSums[col];
    const rank = totalPoints > 0 ? sortedUniqueSums.indexOf(totalPoints) + 1 : managersCount;
    const avgGw = gwCounts[col] > 0 ? totalPoints / gwCounts[col] : null;

    let formTotal: number | null = null;
    let formPct = 0;
    let formRank: number | null = null;
    let formTier: ManagerSeasonStats['formTier'] = null;

    if (config.id === '2627' && last4Gws.length > 0 && formTotals[col] > 0) {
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

// Compute and memoize all seasons once at module load
export const COMPUTED_SEASONS: Record<SeasonId, ComputedSeason> = SEASON_ORDER.reduce(
  (acc, id) => {
    const cfg = SEASON_CONFIGS[id];
    acc[id] = cfg.type === 'full' ? computeFullSeason(cfg) : computeMonthlySeason(cfg);
    return acc;
  },
  {} as Record<SeasonId, ComputedSeason>
);

export function computeSeasonWithOverrides(
  seasonId: SeasonId,
  gwOverrides: Record<number, number[]>
): ComputedSeason {
  const baseCfg = SEASON_CONFIGS[seasonId];
  const overrideGws = Object.keys(gwOverrides)
    .map(Number)
    .filter((gw) => Number.isInteger(gw) && gw >= 1 && gw <= 38);

  if (baseCfg.type !== 'full' || overrideGws.length === 0) {
    return COMPUTED_SEASONS[seasonId];
  }

  const basePrefill = baseCfg.prefill ?? [];
  const maxGw = Math.max(basePrefill.length, ...overrideGws);
  const mergedPrefill: number[][] = Array.from({ length: maxGw }, (_, idx) => {
    const gw = idx + 1;
    if (gwOverrides[gw]) {
      return gwOverrides[gw];
    }
    return basePrefill[idx] ?? Array<number>(baseCfg.managers.length).fill(0);
  });

  return computeFullSeason({
    ...baseCfg,
    prefill: mergedPrefill,
  });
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
