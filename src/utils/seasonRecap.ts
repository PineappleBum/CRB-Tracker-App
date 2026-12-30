import { CupCompetition, CupSide } from '../data/seasonsData';
import { SyncedFplDraftData } from '../types/draftAnalytics';
import {
  CRB_TRACKER_APP_URL,
  ComputedSeason,
  ManagerSeasonStats,
} from './calculations';

export interface SeasonRecapCupWinner {
  competition: string;
  winner: string;
  decided: boolean;
}

export interface SeasonRecapMotmRow {
  name: string;
  golds: number;
  silvers: number;
  bronzes: number;
  monthsWon: string[];
}

export interface SeasonRecapManagerCount {
  managers: string[];
  count: number;
}

export interface SeasonRecapTopPlayer {
  playerName: string;
  club: string;
  position: string;
  points: number;
  starts: number;
  managerName: string;
  totalFplPts: number;
}

export interface SeasonRecapSingleGwPlayer {
  playerName: string;
  managerName: string;
  points: number;
  gw: number;
}

export interface SeasonRecapData {
  seasonId: string;
  seasonTitle: string;
  shortLabel: string;
  playedGws: number;
  totalGws: number;
  isFullSeason: boolean;
  isComplete: boolean;
  managersCount: number;
  leagueAvgGw: number | null;

  champion: {
    managers: string[];
    totalPoints: number;
    avgGw: number | null;
    marginOverSecond: number | null;
  } | null;
  runnerUp: { managers: string[]; totalPoints: number } | null;
  thirdPlace: { managers: string[]; totalPoints: number } | null;
  woodenSpoon: { managers: string[]; totalPoints: number; avgGw: number | null } | null;
  standings: {
    rank: number;
    name: string;
    totalPoints: number;
    avgGw: number | null;
    gwHighs: number;
    gwLows: number;
    golds: number;
  }[];

  cupWinners: SeasonRecapCupWinner[];

  motmRows: SeasonRecapMotmRow[];
  mostMotm: SeasonRecapManagerCount | null;
  completedMonthsCount: number;

  highestGw: { score: number; gw: number; managers: string[] } | null;
  lowestGw: { score: number; gw: number; managers: string[] } | null;
  mostGwHighs: SeasonRecapManagerCount | null;
  leastGwHighs: SeasonRecapManagerCount | null;
  mostGwLows: SeasonRecapManagerCount | null;
  leastGwLows: SeasonRecapManagerCount | null;

  highestMonth: { score: number; monthName: string; managers: string[] } | null;
  lowestMonth: { score: number; monthName: string; managers: string[] } | null;
  closestMonth: {
    monthName: string;
    winners: string[];
    runnersUp: string[];
    margin: number;
    topScore: number;
  } | null;
  biggestMonthBlowout: {
    monthName: string;
    winners: string[];
    margin: number;
    topScore: number;
  } | null;

  mostTransactions: SeasonRecapManagerCount | null;
  leastTransactions: SeasonRecapManagerCount | null;
  bestTransferNet: { managers: string[]; netDiff: number; ptsIn: number; ptsOut: number } | null;
  mostOriginalPicks: SeasonRecapManagerCount | null;

  seasonTopPlayers: SeasonRecapTopPlayer[];
  overallFplTopPlayer: {
    playerName: string;
    club: string;
    position: string;
    totalFplPts: number;
    ownerName: string | null;
  } | null;
  bestSingleGwPlayers: SeasonRecapSingleGwPlayer[];

  // Extra end-of-season superlatives
  mostWeeksAtTop: { managers: string[]; weeks: number } | null;
  mostConsistent: { manager: string; stdDev: number } | null;
  mostVolatile: { manager: string; stdDev: number } | null;
  bestAboveAvgStreak: { managers: string[]; streak: number } | null;
  mostBenchPointsSeason: { managers: string[]; totalBenchPts: number } | null;
  worstBenchGw: { managers: string[]; points: number; gw: number } | null;
  luckiestManager: { manager: string; totalLuckPts: number } | null;
  unluckiestManager: { manager: string; totalLuckPts: number } | null;
  mostGoalsSquad: { managers: string[]; goals: number } | null;
  mostCleanSheetsSquad: { managers: string[]; cleanSheets: number } | null;
  dirtiestSquad: { managers: string[]; yellows: number; reds: number; cardPts: number } | null;
}

const FULL_MONTH_NAMES: Record<string, string> = {
  Aug: 'August',
  Sept: 'September',
  Oct: 'October',
  Nov: 'November',
  Dec: 'December',
  Jan: 'January',
  Feb: 'February',
  Mar: 'March',
  Apr: 'April',
  May: 'May',
};

function expandMonthName(name: string): string {
  return FULL_MONTH_NAMES[name] || name;
}

function getSideAggregate(side: CupSide): number | null {
  if (!side.legs || side.legs.length === 0 || side.legs.includes(null)) return null;
  return side.legs.reduce<number>((sum, leg) => sum + (leg ?? 0), 0);
}

function resolveCupSideManager(side: CupSide, managers: ManagerSeasonStats[]): string {
  if (side.team) {
    const cleanTeam = side.team.replace(/[\u2018\u2019]/g, "'").toLowerCase();
    const matched = managers.find(
      (m) => m.teamName && m.teamName.replace(/[\u2018\u2019]/g, "'").toLowerCase() === cleanTeam
    );
    if (matched) return matched.name;
  }
  return side.mgr ?? side.team ?? 'TBD';
}

function findMinMaxManagers(
  items: { name: string; value: number }[]
): { max: SeasonRecapManagerCount | null; min: SeasonRecapManagerCount | null } {
  if (items.length === 0) return { max: null, min: null };
  const maxVal = Math.max(...items.map((i) => i.value));
  const minVal = Math.min(...items.map((i) => i.value));
  return {
    max: {
      managers: items.filter((i) => i.value === maxVal).map((i) => i.name),
      count: maxVal,
    },
    min: {
      managers: items.filter((i) => i.value === minVal).map((i) => i.name),
      count: minVal,
    },
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function computeSeasonRecap(
  season: ComputedSeason,
  seasonCups?: Record<string, CupCompetition>,
  draftData?: SyncedFplDraftData | null
): SeasonRecapData {
  const isFullSeason = season.config.type === 'full';
  const isComplete = !isFullSeason || season.playedGws >= season.totalGws;

  const sortedManagers = [...season.managers].sort(
    (a, b) => a.rank - b.rank || b.totalPoints - a.totalPoints
  );

  // Standings podium & wooden spoon
  const champion =
    sortedManagers.length > 0
      ? (() => {
          const topRank = sortedManagers[0].rank;
          const champs = sortedManagers.filter((m) => m.rank === topRank);
          const nextMgr = sortedManagers.find((m) => m.rank > topRank) ?? null;
          return {
            managers: champs.map((m) => m.name),
            totalPoints: champs[0].totalPoints,
            avgGw: champs[0].avgGw,
            marginOverSecond: nextMgr ? champs[0].totalPoints - nextMgr.totalPoints : null,
          };
        })()
      : null;

  const runnerUp = (() => {
    const second = sortedManagers.find((m) => m.rank === 2);
    if (!second) return null;
    const tied = sortedManagers.filter((m) => m.rank === 2);
    return { managers: tied.map((m) => m.name), totalPoints: second.totalPoints };
  })();

  const thirdPlace = (() => {
    const third = sortedManagers.find((m) => m.rank === 3);
    if (!third) return null;
    const tied = sortedManagers.filter((m) => m.rank === 3);
    return { managers: tied.map((m) => m.name), totalPoints: third.totalPoints };
  })();

  const woodenSpoon =
    sortedManagers.length > 1
      ? (() => {
          const lastPts = sortedManagers[sortedManagers.length - 1].totalPoints;
          const lastMgrs = sortedManagers.filter((m) => m.totalPoints === lastPts);
          return {
            managers: lastMgrs.map((m) => m.name),
            totalPoints: lastPts,
            avgGw: lastMgrs[0].avgGw,
          };
        })()
      : null;

  // Overall league GW average
  const playedGwsList = season.gameweeks.filter((g) => g.played && g.avgScore !== null);
  const leagueAvgGw =
    playedGwsList.length > 0
      ? playedGwsList.reduce((sum, g) => sum + (g.avgScore ?? 0), 0) / playedGwsList.length
      : null;

  // Cup Winners
  const cupWinners: SeasonRecapCupWinner[] = seasonCups
    ? Object.entries(seasonCups).map(([cupName, comp]) => {
        const rounds = comp.rounds ?? [];
        if (rounds.length === 0) {
          return { competition: cupName, winner: 'TBD', decided: false };
        }
        const finalRound = rounds[rounds.length - 1];
        const finalTie = finalRound.ties[0];
        if (!finalTie) {
          return { competition: cupName, winner: 'TBD', decided: false };
        }
        let winningSide: CupSide | null = null;
        if (finalTie.winnerSide === 'a') {
          winningSide = finalTie.a;
        } else if (finalTie.winnerSide === 'b') {
          winningSide = finalTie.b;
        } else {
          const totalA = getSideAggregate(finalTie.a);
          const totalB = getSideAggregate(finalTie.b);
          if (totalA !== null && totalB !== null && totalA !== totalB) {
            winningSide = totalA > totalB ? finalTie.a : finalTie.b;
          }
        }
        if (!winningSide || winningSide.placeholder) {
          return { competition: cupName, winner: 'TBD', decided: false };
        }
        return {
          competition: cupName,
          winner: resolveCupSideManager(winningSide, season.managers),
          decided: true,
        };
      })
    : [];

  // Completed months (for full seasons in progress, exclude partial months so MoTM & lowest month are fair)
  const completedMonths = season.months.filter((m) => {
    if (!m.hasData) return false;
    if (!isFullSeason) return true;
    return m.endGw === null || m.endGw <= season.playedGws;
  });
  const monthsForStats = completedMonths.length > 0 ? completedMonths : season.months.filter((m) => m.hasData);

  // MoTM Tally per manager
  const motmByCol = season.managers.map((m) => ({
    name: m.name,
    golds: 0,
    silvers: 0,
    bronzes: 0,
    monthsWon: [] as string[],
    totalPoints: m.totalPoints,
  }));

  for (const month of monthsForStats) {
    for (const sc of month.scores) {
      const target = motmByCol[sc.colIndex];
      if (!target) continue;
      if (sc.medal === 'gold') {
        target.golds += 1;
        target.monthsWon.push(month.monthName);
      } else if (sc.medal === 'silver') {
        target.silvers += 1;
      } else if (sc.medal === 'bronze') {
        target.bronzes += 1;
      }
    }
  }

  const motmRows: SeasonRecapMotmRow[] = [...motmByCol]
    .sort(
      (a, b) =>
        b.golds - a.golds ||
        b.silvers - a.silvers ||
        b.bronzes - a.bronzes ||
        b.totalPoints - a.totalPoints
    )
    .map(({ totalPoints: _tp, ...rest }) => rest);

  const maxMotmGolds = motmRows.length > 0 ? Math.max(...motmRows.map((r) => r.golds)) : 0;
  const mostMotm: SeasonRecapManagerCount | null =
    maxMotmGolds > 0
      ? {
          managers: motmRows.filter((r) => r.golds === maxMotmGolds).map((r) => r.name),
          count: maxMotmGolds,
        }
      : null;

  // Gameweek highs/lows leaders & least
  let mostGwHighs: SeasonRecapManagerCount | null = null;
  let leastGwHighs: SeasonRecapManagerCount | null = null;
  let mostGwLows: SeasonRecapManagerCount | null = null;
  let leastGwLows: SeasonRecapManagerCount | null = null;

  if (isFullSeason && season.playedGws > 0) {
    const highExtremes = findMinMaxManagers(
      season.managers.map((m) => ({ name: m.name, value: m.gwHighs }))
    );
    mostGwHighs = highExtremes.max;
    leastGwHighs = highExtremes.min;

    const lowExtremes = findMinMaxManagers(
      season.managers.map((m) => ({ name: m.name, value: m.gwLows }))
    );
    mostGwLows = lowExtremes.max;
    leastGwLows = lowExtremes.min;
  }

  // Monthly high/low + closest race + biggest blowout over completed months
  let highestMonth: SeasonRecapData['highestMonth'] = null;
  let lowestMonth: SeasonRecapData['lowestMonth'] = null;
  let closestMonth: SeasonRecapData['closestMonth'] = null;
  let biggestMonthBlowout: SeasonRecapData['biggestMonthBlowout'] = null;

  if (monthsForStats.length > 0) {
    let bestMonthVal = -Infinity;
    let worstMonthVal = Infinity;
    for (const month of monthsForStats) {
      const valid = month.scores.filter((s) => s.value !== null && s.value > 0);
      if (valid.length === 0) continue;

      const sortedM = [...valid].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
      const topScore = sortedM[0].value!;
      const lowScore = sortedM[sortedM.length - 1].value!;

      if (topScore > bestMonthVal) {
        bestMonthVal = topScore;
        highestMonth = {
          score: topScore,
          monthName: expandMonthName(month.monthName),
          managers: sortedM.filter((s) => s.value === topScore).map((s) => s.name),
        };
      }
      if (lowScore < worstMonthVal) {
        worstMonthVal = lowScore;
        lowestMonth = {
          score: lowScore,
          monthName: expandMonthName(month.monthName),
          managers: sortedM.filter((s) => s.value === lowScore).map((s) => s.name),
        };
      }

      // MoTM margin
      const winners = sortedM.filter((s) => s.value === topScore).map((s) => s.name);
      const nextScoreRow = sortedM.find((s) => (s.value ?? 0) < topScore);
      if (winners.length > 1) {
        // Tied month = margin 0
        if (!closestMonth || 0 < closestMonth.margin) {
          closestMonth = {
            monthName: expandMonthName(month.monthName),
            winners,
            runnersUp: [],
            margin: 0,
            topScore,
          };
        }
      } else if (nextScoreRow && nextScoreRow.value !== null) {
        const margin = topScore - nextScoreRow.value;
        const runnersUp = sortedM
          .filter((s) => s.value === nextScoreRow.value)
          .map((s) => s.name);
        if (!closestMonth || margin < closestMonth.margin) {
          closestMonth = {
            monthName: expandMonthName(month.monthName),
            winners,
            runnersUp,
            margin,
            topScore,
          };
        }
        if (!biggestMonthBlowout || margin > biggestMonthBlowout.margin) {
          biggestMonthBlowout = {
            monthName: expandMonthName(month.monthName),
            winners,
            margin,
            topScore,
          };
        }
      }
    }
  }

  // Extra season-long league superlatives (work on ALL full seasons, even historical!)
  let mostWeeksAtTop: SeasonRecapData['mostWeeksAtTop'] = null;
  let mostConsistent: SeasonRecapData['mostConsistent'] = null;
  let mostVolatile: SeasonRecapData['mostVolatile'] = null;
  let bestAboveAvgStreak: SeasonRecapData['bestAboveAvgStreak'] = null;

  if (isFullSeason && season.playedGws > 0) {
    const weeksTopByMgr = season.managers.map((m) => ({
      name: m.name,
      weeks: m.rankHistory.filter((r) => r === 1).length,
    }));
    const maxWeeksTop = Math.max(...weeksTopByMgr.map((x) => x.weeks));
    if (maxWeeksTop > 0) {
      mostWeeksAtTop = {
        managers: weeksTopByMgr.filter((x) => x.weeks === maxWeeksTop).map((x) => x.name),
        weeks: maxWeeksTop,
      };
    }

    const withStdDev = season.managers.filter((m) => m.stdDev !== null);
    if (withStdDev.length > 1) {
      const sortedStd = [...withStdDev].sort((a, b) => (a.stdDev ?? 0) - (b.stdDev ?? 0));
      mostConsistent = {
        manager: sortedStd[0].name,
        stdDev: sortedStd[0].stdDev!,
      };
      mostVolatile = {
        manager: sortedStd[sortedStd.length - 1].name,
        stdDev: sortedStd[sortedStd.length - 1].stdDev!,
      };
    }

    const maxStreak = Math.max(...season.managers.map((m) => m.bestAboveAvgStreak));
    if (maxStreak >= 2) {
      bestAboveAvgStreak = {
        managers: season.managers
          .filter((m) => m.bestAboveAvgStreak === maxStreak)
          .map((m) => m.name),
        streak: maxStreak,
      };
    }
  }

  // FPL Draft synced stats (transactions, top players, bench, luck, goals, clean sheets, cards)
  let mostTransactions: SeasonRecapManagerCount | null = null;
  let leastTransactions: SeasonRecapManagerCount | null = null;
  let bestTransferNet: SeasonRecapData['bestTransferNet'] = null;
  let mostOriginalPicks: SeasonRecapManagerCount | null = null;
  let seasonTopPlayers: SeasonRecapTopPlayer[] = [];
  let overallFplTopPlayer: SeasonRecapData['overallFplTopPlayer'] = null;
  let bestSingleGwPlayers: SeasonRecapSingleGwPlayer[] = [];
  let mostBenchPointsSeason: SeasonRecapData['mostBenchPointsSeason'] = null;
  let worstBenchGw: SeasonRecapData['worstBenchGw'] = null;
  let luckiestManager: SeasonRecapData['luckiestManager'] = null;
  let unluckiestManager: SeasonRecapData['unluckiestManager'] = null;
  let mostGoalsSquad: SeasonRecapData['mostGoalsSquad'] = null;
  let mostCleanSheetsSquad: SeasonRecapData['mostCleanSheetsSquad'] = null;
  let dirtiestSquad: SeasonRecapData['dirtiestSquad'] = null;

  if (draftData) {
    const playersMap = draftData.players ?? {};
    const insights = draftData.managerInsights ?? [];

    // Transactions: prefer managerInsights.transactionsTotal, fall back to draftData.transactions array
    const txItems: { name: string; value: number }[] = [];
    if (insights.length === season.managers.length) {
      insights.forEach((ins) => {
        const mgr = season.managers[ins.colIndex];
        if (mgr && typeof ins.transactionsTotal === 'number') {
          txItems.push({ name: mgr.name, value: ins.transactionsTotal });
        }
      });
    } else if (Array.isArray(draftData.transactions) && draftData.transactions.length === season.managers.length) {
      draftData.transactions.forEach((count, colIndex) => {
        const mgr = season.managers[colIndex];
        if (mgr && typeof count === 'number') {
          txItems.push({ name: mgr.name, value: count });
        }
      });
    }
    if (txItems.length > 0) {
      const txExtremes = findMinMaxManagers(txItems);
      mostTransactions = txExtremes.max;
      leastTransactions = txExtremes.min;
    }

    // Best Transfer Net Diff & Original Picks Retained
    if (insights.length > 0) {
      const bestNetVal = Math.max(...insights.map((i) => i.txNetDiff));
      const bestNetRows = insights.filter((i) => i.txNetDiff === bestNetVal);
      if (bestNetRows.length > 0 && bestNetVal !== 0) {
        bestTransferNet = {
          managers: bestNetRows
            .map((i) => season.managers[i.colIndex]?.name)
            .filter((n): n is string => Boolean(n)),
          netDiff: bestNetVal,
          ptsIn: bestNetRows[0].txPointsIn,
          ptsOut: bestNetRows[0].txPointsOut,
        };
      }

      const loyaltyExtremes = findMinMaxManagers(
        insights
          .map((i) => ({
            name: season.managers[i.colIndex]?.name ?? '',
            value: i.originalPicksRetained,
          }))
          .filter((x) => Boolean(x.name))
      );
      if (loyaltyExtremes.max && loyaltyExtremes.max.count > 0) {
        mostOriginalPicks = loyaltyExtremes.max;
      }

      // Season MVP / Top Scoring Player started for a manager
      let maxMvpPts = 0;
      const topCandidates: SeasonRecapTopPlayer[] = [];
      for (const ins of insights) {
        const mgr = season.managers[ins.colIndex];
        if (!mgr || !ins.mvp) continue;
        const pInfo = playersMap[String(ins.mvp.elementId)];
        if (!pInfo) continue;
        const pts = ins.mvp.pointsForManager;
        if (pts <= 0 || pts < maxMvpPts) continue;
        if (pts > maxMvpPts) {
          maxMvpPts = pts;
          topCandidates.length = 0;
        }
        topCandidates.push({
          playerName: pInfo.fn || pInfo.n,
          club: pInfo.t,
          position: pInfo.p,
          points: pts,
          starts: ins.mvp.starts,
          managerName: mgr.name,
          totalFplPts: pInfo.pts,
        });
      }
      seasonTopPlayers = topCandidates;

      // Also check overall highest FPL season points in draftData.players in case someone scored more overall
      let bestFplId: string | null = null;
      let bestFplPts = 0;
      for (const [id, pInfo] of Object.entries(playersMap)) {
        if (pInfo.pts > bestFplPts) {
          bestFplPts = pInfo.pts;
          bestFplId = id;
        }
      }
      if (bestFplId && bestFplPts > maxMvpPts) {
        const pInfo = playersMap[bestFplId];
        const ownerInsight = insights.find((ins) =>
          ins.squad.some((sp) => String(sp.elementId) === bestFplId)
        );
        overallFplTopPlayer = {
          playerName: pInfo.fn || pInfo.n,
          club: pInfo.t,
          position: pInfo.p,
          totalFplPts: bestFplPts,
          ownerName: ownerInsight ? season.managers[ownerInsight.colIndex]?.name ?? null : null,
        };
      }

      // Bench blunders (season total & worst single GW)
      const benchItems = insights
        .map((i) => ({
          name: season.managers[i.colIndex]?.name ?? '',
          value: i.totalBenchPoints,
        }))
        .filter((x) => Boolean(x.name));
      const benchExtremes = findMinMaxManagers(benchItems);
      if (benchExtremes.max && benchExtremes.max.count > 0) {
        mostBenchPointsSeason = {
          managers: benchExtremes.max.managers,
          totalBenchPts: benchExtremes.max.count,
        };
      }

      let maxWorstBench = 0;
      let worstBenchRows: { name: string; gw: number; points: number }[] = [];
      for (const ins of insights) {
        const mgr = season.managers[ins.colIndex];
        if (!mgr || !ins.worstBenchGw) continue;
        if (ins.worstBenchGw.points > maxWorstBench) {
          maxWorstBench = ins.worstBenchGw.points;
          worstBenchRows = [{ name: mgr.name, gw: ins.worstBenchGw.gw, points: ins.worstBenchGw.points }];
        } else if (ins.worstBenchGw.points === maxWorstBench && maxWorstBench > 0) {
          worstBenchRows.push({ name: mgr.name, gw: ins.worstBenchGw.gw, points: ins.worstBenchGw.points });
        }
      }
      if (worstBenchRows.length > 0 && maxWorstBench > 0) {
        worstBenchGw = {
          managers: worstBenchRows.map((r) => r.name),
          points: maxWorstBench,
          gw: worstBenchRows[0].gw,
        };
      }

      // xG/xA/xCS Luckiest & Unluckiest
      const withLuck = insights
        .filter((i) => i.expectedStats && typeof i.expectedStats.totalLuckPts === 'number')
        .map((i) => ({
          name: season.managers[i.colIndex]?.name ?? '',
          luck: i.expectedStats!.totalLuckPts,
        }))
        .filter((x) => Boolean(x.name));
      if (withLuck.length > 1) {
        const sortedLuck = [...withLuck].sort((a, b) => b.luck - a.luck);
        luckiestManager = { manager: sortedLuck[0].name, totalLuckPts: sortedLuck[0].luck };
        unluckiestManager = {
          manager: sortedLuck[sortedLuck.length - 1].name,
          totalLuckPts: sortedLuck[sortedLuck.length - 1].luck,
        };
      }

      // Scoring breakdown superlatives: Goals, Clean Sheets, Cards
      const withScoring = insights.filter((i) => i.scoringBreakdown);
      if (withScoring.length > 0) {
        const goalExt = findMinMaxManagers(
          withScoring
            .map((i) => ({
              name: season.managers[i.colIndex]?.name ?? '',
              value: i.scoringBreakdown!.values.goals_scored ?? 0,
            }))
            .filter((x) => Boolean(x.name))
        );
        if (goalExt.max && goalExt.max.count > 0) {
          mostGoalsSquad = { managers: goalExt.max.managers, goals: goalExt.max.count };
        }

        const csExt = findMinMaxManagers(
          withScoring
            .map((i) => ({
              name: season.managers[i.colIndex]?.name ?? '',
              value: i.scoringBreakdown!.values.clean_sheets ?? 0,
            }))
            .filter((x) => Boolean(x.name))
        );
        if (csExt.max && csExt.max.count > 0) {
          mostCleanSheetsSquad = { managers: csExt.max.managers, cleanSheets: csExt.max.count };
        }

        let worstCardPts = 0;
        let cardLeaders: { name: string; yellows: number; reds: number; cardPts: number }[] = [];
        for (const ins of withScoring) {
          const mgr = season.managers[ins.colIndex];
          if (!mgr) continue;
          const yellows = ins.scoringBreakdown!.values.yellow_cards ?? 0;
          const reds = ins.scoringBreakdown!.values.red_cards ?? 0;
          const cardPts =
            (ins.scoringBreakdown!.points.yellow_cards ?? 0) +
            (ins.scoringBreakdown!.points.red_cards ?? 0);
          if (cardPts < worstCardPts) {
            worstCardPts = cardPts;
            cardLeaders = [{ name: mgr.name, yellows, reds, cardPts }];
          } else if (cardPts === worstCardPts && worstCardPts < 0) {
            cardLeaders.push({ name: mgr.name, yellows, reds, cardPts });
          }
        }
        if (cardLeaders.length > 0 && worstCardPts < 0) {
          dirtiestSquad = {
            managers: cardLeaders.map((c) => c.name),
            yellows: cardLeaders[0].yellows,
            reds: cardLeaders[0].reds,
            cardPts: worstCardPts,
          };
        }
      }
    }

    // Best single-GW player haul across the entire season (Starting XI)
    let maxSingleGwPts = 0;
    const singleGwWinners: SeasonRecapSingleGwPlayer[] = [];
    for (const [gwStr, lineups] of Object.entries(draftData.gwBreakdowns ?? {})) {
      const gw = Number(gwStr);
      if (!Number.isInteger(gw) || !Array.isArray(lineups)) continue;
      lineups.forEach((lineup, colIndex) => {
        if (!lineup || !Array.isArray(lineup.xi)) return;
        const mgrName = season.managers[colIndex]?.name;
        if (!mgrName) return;
        for (const [elId, pts] of lineup.xi) {
          if (typeof pts !== 'number' || pts <= 0 || pts < maxSingleGwPts) continue;
          const pInfo = playersMap[String(elId)];
          if (!pInfo) continue;
          if (pts > maxSingleGwPts) {
            maxSingleGwPts = pts;
            singleGwWinners.length = 0;
          }
          singleGwWinners.push({
            playerName: pInfo.fn || pInfo.n,
            managerName: mgrName,
            points: pts,
            gw,
          });
        }
      });
    }
    bestSingleGwPlayers = singleGwWinners;
  }

  return {
    seasonId: season.id,
    seasonTitle: season.config.title,
    shortLabel: season.config.shortLabel,
    playedGws: season.playedGws,
    totalGws: season.totalGws,
    isFullSeason,
    isComplete,
    managersCount: season.managers.length,
    leagueAvgGw,
    champion,
    runnerUp,
    thirdPlace,
    woodenSpoon,
    standings: sortedManagers.map((m) => ({
      rank: m.rank,
      name: m.name,
      totalPoints: m.totalPoints,
      avgGw: m.avgGw,
      gwHighs: m.gwHighs,
      gwLows: m.gwLows,
      golds: motmByCol[m.colIndex]?.golds ?? m.golds,
    })),
    cupWinners,
    motmRows,
    mostMotm,
    completedMonthsCount: monthsForStats.length,
    highestGw: season.seasonGwHigh,
    lowestGw: season.seasonGwLow,
    mostGwHighs,
    leastGwHighs,
    mostGwLows,
    leastGwLows,
    highestMonth,
    lowestMonth,
    closestMonth,
    biggestMonthBlowout,
    mostTransactions,
    leastTransactions,
    bestTransferNet,
    mostOriginalPicks,
    seasonTopPlayers,
    overallFplTopPlayer,
    bestSingleGwPlayers,
    mostWeeksAtTop,
    mostConsistent,
    mostVolatile,
    bestAboveAvgStreak,
    mostBenchPointsSeason,
    worstBenchGw,
    luckiestManager,
    unluckiestManager,
    mostGoalsSquad,
    mostCleanSheetsSquad,
    dirtiestSquad,
  };
}

export function buildSeasonRecapText(
  recap: SeasonRecapData,
  appUrl: string = CRB_TRACKER_APP_URL
): string {
  const headerTag = recap.isComplete
    ? 'End of Season Recap'
    : `Season Recap (After GW ${recap.playedGws})`;

  const lines: string[] = [`🏆 ${recap.seasonTitle} — ${headerTag}`];

  // Overall Winner / Current Leader & Wooden Spoon / Currently Bottom
  if (recap.champion) {
    const label = recap.isComplete ? 'Winner' : 'Current Leader';
    const margin = recap.champion.marginOverSecond;
    const marginText =
      margin !== null && margin > 0
        ? ` (${recap.isComplete ? 'won by' : 'leads by'} +${margin} ${margin === 1 ? 'pt' : 'pts'})`
        : '';
    lines.push(
      `👑 ${label}: ${recap.champion.managers.join(' & ')} — ${recap.champion.totalPoints} pts${marginText}`
    );
  }
  if (recap.woodenSpoon) {
    const bottomLabel = recap.isComplete ? 'Season Wooden Spoon' : 'Currently Bottom';
    lines.push(
      `🥄 ${bottomLabel}: ${recap.woodenSpoon.managers.join(' & ')} (${recap.woodenSpoon.totalPoints} pts)`
    );
  }
  if (recap.leagueAvgGw !== null) {
    lines.push(`📊 League Avg: ${recap.leagueAvgGw.toFixed(1)} pts / GW`);
  }

  // Standings Table
  if (recap.standings.length > 0) {
    lines.push('');
    lines.push(`📋 ${recap.isComplete ? 'Final Standings' : 'Current Standings'}:`);
    const leaderPts = recap.standings[0]?.totalPoints ?? 0;
    recap.standings.forEach((row) => {
      const gap = row.rank === 1 ? '' : ` (-${leaderPts - row.totalPoints})`;
      lines.push(`${row.rank}. ${row.name} — ${row.totalPoints} pts${gap}`);
    });
  }

  // Cup Winners
  if (recap.cupWinners.length > 0) {
    const allCupsDecided = recap.cupWinners.every((c) => c.decided);
    lines.push('');
    lines.push(recap.isComplete || allCupsDecided ? '🏅 Cup Winners:' : '🏅 Cup Winners (So Far):');
    recap.cupWinners.forEach((c) => {
      const icon =
        c.competition === 'Champions League'
          ? '⭐'
          : c.competition === 'Europa League'
          ? '🟠'
          : '🏆';
      lines.push(`${icon} ${c.competition}: ${c.winner}`);
    });
  }

  // Manager of the Month Tally
  if (recap.motmRows.length > 0) {
    lines.push('');
    lines.push(
      recap.isComplete
        ? '🥇 Manager of the Month Wins:'
        : '🥇 Manager of the Month Wins (So Far):'
    );
    recap.motmRows.forEach((row) => {
      const monthsPart = row.monthsWon.length > 0 ? ` (${row.monthsWon.join(', ')})` : '';
      lines.push(`• ${row.name}: ${row.golds}${monthsPart}`);
    });
  }

  // Gameweek & Monthly Records
  const recordLines: string[] = [];
  if (recap.highestGw) {
    recordLines.push(
      `🔥 Highest GW: ${recap.highestGw.managers.join(' & ')} (${recap.highestGw.score} pts, GW ${recap.highestGw.gw})`
    );
  }
  if (recap.lowestGw) {
    recordLines.push(
      `🥶 Lowest GW: ${recap.lowestGw.managers.join(' & ')} (${recap.lowestGw.score} pts, GW ${recap.lowestGw.gw})`
    );
  }
  if (recap.mostGwHighs) {
    recordLines.push(
      `▲ Most GW Highs: ${recap.mostGwHighs.managers.join(' & ')} (${recap.mostGwHighs.count})`
    );
  }
  if (recap.leastGwHighs) {
    recordLines.push(
      `▲ Least GW Highs: ${recap.leastGwHighs.managers.join(' & ')} (${recap.leastGwHighs.count})`
    );
  }
  if (recap.mostGwLows) {
    recordLines.push(
      `▼ Most GW Lows: ${recap.mostGwLows.managers.join(' & ')} (${recap.mostGwLows.count})`
    );
  }
  if (recap.leastGwLows) {
    recordLines.push(
      `▼ Least GW Lows: ${recap.leastGwLows.managers.join(' & ')} (${recap.leastGwLows.count})`
    );
  }
  if (recap.highestMonth) {
    recordLines.push(
      `📅 Highest Month: ${recap.highestMonth.managers.join(' & ')} (${recap.highestMonth.score} pts, ${recap.highestMonth.monthName})`
    );
  }
  if (recap.lowestMonth) {
    recordLines.push(
      `📉 Lowest Month: ${recap.lowestMonth.managers.join(' & ')} (${recap.lowestMonth.score} pts, ${recap.lowestMonth.monthName})`
    );
  }
  if (recordLines.length > 0) {
    lines.push('');
    lines.push(recap.isComplete ? '📈 Season Highs & Lows:' : '📈 Season Highs & Lows (So Far):');
    lines.push(...recordLines);
  }

  // Players & Transactions
  const draftLines: string[] = [];
  if (recap.seasonTopPlayers.length > 0) {
    const parts = recap.seasonTopPlayers.map(
      (p) =>
        `${p.managerName} (${p.playerName} ${p.points}pts in ${p.starts} ${
          p.starts === 1 ? 'start' : 'starts'
        })`
    );
    const playerLabel = recap.isComplete ? 'Player of the Season' : 'Top Player So Far';
    draftLines.push(`⭐ ${playerLabel}: ${parts.join(' & ')}`);
  }
  if (recap.overallFplTopPlayer) {
    const ownerSuffix = recap.overallFplTopPlayer.ownerName
      ? `, owned by ${recap.overallFplTopPlayer.ownerName}`
      : '';
    const fplTopLabel = recap.isComplete ? 'Overall FPL Top Scorer' : 'Current FPL Top Scorer';
    draftLines.push(
      `🌟 ${fplTopLabel}: ${recap.overallFplTopPlayer.playerName} (${recap.overallFplTopPlayer.totalFplPts}pts${ownerSuffix})`
    );
  }
  if (recap.bestSingleGwPlayers.length > 0) {
    const parts = recap.bestSingleGwPlayers.map(
      (p) => `${p.managerName} (${p.playerName} ${p.points}pts, GW ${p.gw})`
    );
    draftLines.push(`💥 Best Single-GW Player: ${parts.join(' & ')}`);
  }
  if (recap.mostTransactions) {
    draftLines.push(
      `🔄 Most Transactions: ${recap.mostTransactions.managers.join(' & ')} (${recap.mostTransactions.count})`
    );
  }
  if (recap.leastTransactions) {
    draftLines.push(
      `🧘 Least Transactions: ${recap.leastTransactions.managers.join(' & ')} (${recap.leastTransactions.count})`
    );
  }
  if (recap.bestTransferNet) {
    const sign = recap.bestTransferNet.netDiff > 0 ? '+' : '';
    draftLines.push(
      `🧠 Best Transfer Master: ${recap.bestTransferNet.managers.join(' & ')} (${sign}${recap.bestTransferNet.netDiff} net pts)`
    );
  }
  if (draftLines.length > 0) {
    lines.push('');
    lines.push('⚽ Players & Transfers:');
    lines.push(...draftLines);
  }

  // Fun Season Superlatives
  const extraLines: string[] = [];
  if (recap.mostWeeksAtTop) {
    extraLines.push(
      `👑 Most Weeks at #1: ${recap.mostWeeksAtTop.managers.join(' & ')} (${recap.mostWeeksAtTop.weeks} ${
        recap.mostWeeksAtTop.weeks === 1 ? 'GW' : 'GWs'
      })`
    );
  }
  if (recap.mostConsistent) {
    extraLines.push(
      `🎯 Mr. Consistent: ${recap.mostConsistent.manager} (±${recap.mostConsistent.stdDev.toFixed(1)} pts/GW)`
    );
  }
  if (recap.mostVolatile) {
    extraLines.push(
      `🎢 Biggest Rollercoaster: ${recap.mostVolatile.manager} (±${recap.mostVolatile.stdDev.toFixed(1)} pts/GW)`
    );
  }
  if (recap.bestAboveAvgStreak) {
    extraLines.push(
      `🔥 Longest Above-Avg Streak: ${recap.bestAboveAvgStreak.managers.join(' & ')} (${recap.bestAboveAvgStreak.streak} ${
        recap.bestAboveAvgStreak.streak === 1 ? 'GW' : 'GWs'
      })`
    );
  }
  if (recap.mostBenchPointsSeason) {
    extraLines.push(
      `🪑 Bench Blunder King: ${recap.mostBenchPointsSeason.managers.join(' & ')} (${recap.mostBenchPointsSeason.totalBenchPts} pts left on bench)`
    );
  }
  if (recap.luckiestManager && recap.unluckiestManager) {
    const lSign = recap.luckiestManager.totalLuckPts > 0 ? '+' : '';
    const uSign = recap.unluckiestManager.totalLuckPts > 0 ? '+' : '';
    extraLines.push(
      `🍀 Luckiest (xG): ${recap.luckiestManager.manager} (${lSign}${recap.luckiestManager.totalLuckPts.toFixed(1)} pts)`
    );
    extraLines.push(
      `💀 Unluckiest (xG): ${recap.unluckiestManager.manager} (${uSign}${recap.unluckiestManager.totalLuckPts.toFixed(1)} pts)`
    );
  }
  if (recap.mostGoalsSquad) {
    extraLines.push(
      `⚽ Golden Boot Squad: ${recap.mostGoalsSquad.managers.join(' & ')} (${recap.mostGoalsSquad.goals} ${
        recap.mostGoalsSquad.goals === 1 ? 'goal' : 'goals'
      })`
    );
  }
  if (recap.mostCleanSheetsSquad) {
    extraLines.push(
      `🧤 Golden Glove Squad: ${recap.mostCleanSheetsSquad.managers.join(' & ')} (${recap.mostCleanSheetsSquad.cleanSheets} ${
        recap.mostCleanSheetsSquad.cleanSheets === 1 ? 'clean sheet' : 'clean sheets'
      })`
    );
  }
  if (recap.dirtiestSquad) {
    extraLines.push(
      `🟨 Dirtiest Squad: ${recap.dirtiestSquad.managers.join(' & ')} (${recap.dirtiestSquad.yellows}Y / ${recap.dirtiestSquad.reds}R, ${recap.dirtiestSquad.cardPts} pts)`
    );
  }

  if (extraLines.length > 0) {
    lines.push('');
    lines.push(recap.isComplete ? '🏅 Season Awards:' : '🏅 Season Leaders (So Far):');
    lines.push(...extraLines);
  }

  if (appUrl) {
    const linkLabel = recap.isComplete ? 'View full season' : 'View latest standings';
    lines.push('');
    lines.push(`🔗 ${linkLabel}: ${appUrl}`);
  }

  return lines.join('\n');
}

export function buildSeasonRecapHtml(
  recap: SeasonRecapData,
  appUrl: string = CRB_TRACKER_APP_URL
): string {
  const plain = buildSeasonRecapText(recap, '');
  const htmlBody = plain
    .split('\n')
    .map((line) => (line ? escapeHtml(line) : ''))
    .join('<br />');
  const safeHref = escapeHtml(appUrl);
  const linkLabel = recap.isComplete ? 'View full season' : 'View latest standings';
  return `<div>${htmlBody}<br /><br />🔗 <a href="${safeHref}">${linkLabel}</a></div>`;
}
