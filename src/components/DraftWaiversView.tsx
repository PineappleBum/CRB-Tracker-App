import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Award,
  BarChart3,
  Flame,
  Pin,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { PlayerPosition, SyncedFplDraftData } from '../types/draftAnalytics';
import { ComputedSeason, ManagerSeasonStats, ordinal } from '../utils/calculations';
import { AllPlayH2HView } from './AllPlayH2HView';
import { DraftReportCard } from './DraftReportCard';
import { HowPointsScoredCard } from './HowPointsScoredCard';
import { OptimalAndLuckView } from './OptimalAndLuckView';

type DraftSubTab = 'overview' | 'optimal' | 'allplay' | 'waivers' | 'board';
type DraftBoardSubMode = 'report' | 'picks';
type PositionMode = 'total' | 'perPlayer';
type TxViewMode = 'summary' | 'full';
type TxSummarySort = 'net' | 'in' | 'out' | 'moves';
type WaiverFilter = 'approved' | 'sniped' | 'all';
type FullListSort = 'latest' | 'best' | 'worst';

interface DraftWaiversViewProps {
  season: ComputedSeason;
  draftData: SyncedFplDraftData;
  pinnedManager: string | null;
  onSelectManager: (manager: ManagerSeasonStats) => void;
}

const POS_BADGE: Record<PlayerPosition, string> = {
  GKP: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  DEF: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35',
  MID: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  FWD: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
};

const POSITIONS: PlayerPosition[] = ['GKP', 'DEF', 'MID', 'FWD'];

// Consistent distinct bar colors per manager column index (0..7)
const MANAGER_BAR_COLORS = [
  '#7C3AED', // 0: CRB (violet)
  '#E11D48', // 1: Max (crimson)
  '#0D9488', // 2: Sant (teal)
  '#F97316', // 3: Hoops (orange)
  '#84CC16', // 4: Nick (lime)
  '#9D174D', // 5: Noggo (berry)
  '#EAB308', // 6: Mitch (gold)
  '#EF4444', // 7: Ed (coral red)
];

function computeNiceMax(rawMax: number, isDecimal: boolean): { max: number; ticks: number[] } {
  if (rawMax <= 0) return { max: isDecimal ? 4 : 100, ticks: [0, 1, 2, 3, 4] };
  if (isDecimal) {
    const step = rawMax <= 4 ? 1 : rawMax <= 8 ? 2 : Math.ceil(rawMax / 4);
    const max = step * 4;
    return { max, ticks: [0, step, step * 2, step * 3, max] };
  }
  const rawStep = rawMax / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const niceSteps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 9, 10];
  let step = magnitude;
  for (const mult of niceSteps) {
    if (mult * magnitude >= rawStep) {
      step = Math.ceil(mult * magnitude);
      break;
    }
  }
  const max = step * 4;
  return { max, ticks: [0, step, step * 2, step * 3, max] };
}

export function DraftWaiversView({
  season,
  draftData,
  pinnedManager,
  onSelectManager,
}: DraftWaiversViewProps) {
  const [subTab, setSubTab] = useState<DraftSubTab>('overview');
  const [boardSubMode, setBoardSubMode] = useState<DraftBoardSubMode>('report');
  const [positionMode, setPositionMode] = useState<PositionMode>('total');

  // Draft Board filters
  const [boardManagerCol, setBoardManagerCol] = useState<number | 'all'>('all');
  const [boardRound, setBoardRound] = useState<number | 'all'>('all');
  const [boardSearch, setBoardSearch] = useState('');

  // Transactions Tracker state
  const [txViewMode, setTxViewMode] = useState<TxViewMode>('summary');
  const [txSummarySort, setTxSummarySort] = useState<TxSummarySort>('net');
  const [txSummaryDir, setTxSummaryDir] = useState<'desc' | 'asc'>('desc');
  const [waiverManagerCol, setWaiverManagerCol] = useState<number | 'all'>('all');
  const [waiverFilter, setWaiverFilter] = useState<WaiverFilter>('approved');
  const [fullListSort, setFullListSort] = useState<FullListSort>('latest');
  const [waiverSearch, setWaiverSearch] = useState('');
  const [waiverLimit, setWaiverLimit] = useState(40);

  const playersMap = draftData.players;
  const managerByCol = useMemo(() => {
    const map = new Map<number, ManagerSeasonStats>();
    for (const m of season.managers) map.set(m.colIndex, m);
    return map;
  }, [season.managers]);

  // 0. Points by Position (GKP, DEF, MID, FWD) from every synced GW's Starting XI
  const positionCharts = useMemo(() => {
    const totals: Record<PlayerPosition, { pts: number; starts: number }[]> = {
      GKP: season.managers.map(() => ({ pts: 0, starts: 0 })),
      DEF: season.managers.map(() => ({ pts: 0, starts: 0 })),
      MID: season.managers.map(() => ({ pts: 0, starts: 0 })),
      FWD: season.managers.map(() => ({ pts: 0, starts: 0 })),
    };

    for (const list of Object.values(draftData.gwBreakdowns)) {
      list.forEach((lineup, colIndex) => {
        if (!lineup) return;
        for (const [elId, pts] of lineup.xi) {
          const pos = playersMap[String(elId)]?.p;
          if (pos && totals[pos][colIndex]) {
            totals[pos][colIndex].pts += pts;
            totals[pos][colIndex].starts += 1;
          }
        }
      });
    }

    return POSITIONS.map((pos) => {
      const rows = season.managers
        .map((mgr) => {
          const rec = totals[pos][mgr.colIndex] ?? { pts: 0, starts: 0 };
          const perPlayer = rec.starts > 0 ? rec.pts / rec.starts : 0;
          const value = positionMode === 'total' ? rec.pts : perPlayer;
          return {
            mgr,
            pts: rec.pts,
            starts: rec.starts,
            perPlayer,
            value,
            color: MANAGER_BAR_COLORS[mgr.colIndex % MANAGER_BAR_COLORS.length],
          };
        })
        .sort((a, b) => b.value - a.value || b.pts - a.pts);

      const rawMax = Math.max(...rows.map((r) => r.value), 1);
      const { max, ticks } = computeNiceMax(rawMax, positionMode === 'perPlayer');
      return { pos, rows, max, ticks };
    });
  }, [draftData.gwBreakdowns, playersMap, season.managers, positionMode]);

  // 1. Bench Points Leaderboard (most left behind first!)
  const benchLeaderboard = useMemo(() => {
    return [...draftData.managerInsights]
      .map((ins) => ({
        insight: ins,
        mgr: managerByCol.get(ins.colIndex),
      }))
      .filter((x): x is { insight: typeof x.insight; mgr: ManagerSeasonStats } => Boolean(x.mgr))
      .sort((a, b) => b.insight.totalBenchPoints - a.insight.totalBenchPoints);
  }, [draftData.managerInsights, managerByCol]);

  // 2. Draft vs Waiver + Sniped Leaderboard (sorted by current league rank)
  const efficiencyRows = useMemo(() => {
    return [...draftData.managerInsights]
      .map((ins) => {
        const mgr = managerByCol.get(ins.colIndex);
        const total = ins.draftPointsEarned + ins.waiverPointsEarned;
        const draftPct = total > 0 ? Math.round((ins.draftPointsEarned / total) * 100) : 0;
        return { insight: ins, mgr, draftPct, waiverPct: total > 0 ? 100 - draftPct : 0 };
      })
      .filter((x): x is typeof x & { mgr: ManagerSeasonStats } => Boolean(x.mgr))
      .sort((a, b) => a.mgr.rank - b.mgr.rank);
  }, [draftData.managerInsights, managerByCol]);

  // 3. Best Value Picks (Round 6+ gems by season points) & Biggest Busts (Rounds 1–4 lowest points)
  const { bestValuePicks, biggestBusts } = useMemo(() => {
    const enriched = draftData.draftPicks
      .map((pick) => {
        const player = playersMap[String(pick.elementId)];
        const mgr = managerByCol.get(pick.colIndex);
        if (!player || !mgr) return null;
        return { pick, player, mgr };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const lateGems = enriched
      .filter((x) => x.pick.round >= 6)
      .sort((a, b) => {
        const scoreA = a.player.pts + a.pick.round * 2.5;
        const scoreB = b.player.pts + b.pick.round * 2.5;
        return scoreB - scoreA;
      })
      .slice(0, 5);

    const earlyBusts = enriched
      .filter((x) => x.pick.round <= 4)
      .sort((a, b) => a.player.pts - b.player.pts || a.pick.overall - b.pick.overall)
      .slice(0, 5);

    return { bestValuePicks: lateGems, biggestBusts: earlyBusts };
  }, [draftData.draftPicks, playersMap, managerByCol]);

  // 4. Transactions Tracker Summary rows
  const txSummaryRows = useMemo(() => {
    const rows = draftData.managerInsights
      .map((ins) => {
        const mgr = managerByCol.get(ins.colIndex);
        if (!mgr) return null;
        const ptsIn = typeof ins.txPointsIn === 'number' ? ins.txPointsIn : 0;
        const ptsOut = typeof ins.txPointsOut === 'number' ? ins.txPointsOut : 0;
        const net = typeof ins.txNetDiff === 'number' ? ins.txNetDiff : ptsIn - ptsOut;
        return {
          mgr,
          moves: ins.transactionsTotal,
          sniped: ins.waiversSniped,
          ptsIn,
          ptsOut,
          net,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    rows.sort((a, b) => {
      const valA =
        txSummarySort === 'net'
          ? a.net
          : txSummarySort === 'in'
          ? a.ptsIn
          : txSummarySort === 'out'
          ? a.ptsOut
          : a.moves;
      const valB =
        txSummarySort === 'net'
          ? b.net
          : txSummarySort === 'in'
          ? b.ptsIn
          : txSummarySort === 'out'
          ? b.ptsOut
          : b.moves;
      const diff = txSummaryDir === 'desc' ? valB - valA : valA - valB;
      return diff || b.net - a.net;
    });
    return rows;
  }, [draftData.managerInsights, managerByCol, txSummarySort, txSummaryDir]);

  const toggleSummarySort = (col: TxSummarySort) => {
    if (txSummarySort === col) {
      setTxSummaryDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setTxSummarySort(col);
      setTxSummaryDir('desc');
    }
  };

  // Filtered Draft Board
  const filteredDraftPicks = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    return draftData.draftPicks.filter((pick) => {
      if (boardManagerCol !== 'all' && pick.colIndex !== boardManagerCol) return false;
      if (boardRound !== 'all' && pick.round !== boardRound) return false;
      if (q) {
        const p = playersMap[String(pick.elementId)];
        const mgr = managerByCol.get(pick.colIndex);
        const hay = `${p?.n ?? ''} ${p?.t ?? ''} ${p?.p ?? ''} ${mgr?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [draftData.draftPicks, boardManagerCol, boardRound, boardSearch, playersMap, managerByCol]);

  // Waiver counts
  const approvedCount = useMemo(
    () => draftData.transactionLog.filter((t) => t.result === 'a').length,
    [draftData.transactionLog]
  );
  const snipedCount = useMemo(
    () => draftData.transactionLog.filter((t) => t.result === 'di').length,
    [draftData.transactionLog]
  );

  // Filtered & sorted Waivers Full List
  const filteredTransactions = useMemo(() => {
    const q = waiverSearch.trim().toLowerCase();
    const list = draftData.transactionLog.filter((tx) => {
      if (waiverManagerCol !== 'all' && tx.colIndex !== waiverManagerCol) return false;
      if (waiverFilter === 'approved' && tx.result !== 'a') return false;
      if (waiverFilter === 'sniped' && tx.result !== 'di') return false;
      if (q) {
        const pIn = playersMap[String(tx.elementIn)];
        const pOut = playersMap[String(tx.elementOut)];
        const mgr = managerByCol.get(tx.colIndex);
        const hay = `${pIn?.n ?? ''} ${pIn?.t ?? ''} ${pOut?.n ?? ''} ${pOut?.t ?? ''} ${
          mgr?.name ?? ''
        } gw${tx.gw}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (fullListSort === 'best') {
      return [...list].sort((a, b) => {
        const diffA = (a.ptsIn ?? -9999) - (a.ptsOut ?? 0);
        const diffB = (b.ptsIn ?? -9999) - (b.ptsOut ?? 0);
        return diffB - diffA;
      });
    }
    if (fullListSort === 'worst') {
      return [...list].sort((a, b) => {
        const diffA = a.result === 'a' ? (a.ptsIn ?? 0) - (a.ptsOut ?? 0) : 9999;
        const diffB = b.result === 'a' ? (b.ptsIn ?? 0) - (b.ptsOut ?? 0) : 9999;
        return diffA - diffB;
      });
    }
    return list;
  }, [
    draftData.transactionLog,
    waiverManagerCol,
    waiverFilter,
    fullListSort,
    waiverSearch,
    playersMap,
    managerByCol,
  ]);

  return (
    <div className="space-y-5">
      {/* Sub-tab Switcher */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar max-w-full"
          role="tablist"
          aria-label="Draft and analytics sections"
        >
          {(
            [
              { id: 'overview', label: 'Insights & Positions' },
              { id: 'optimal', label: 'Optimal & Luck' },
              { id: 'allplay', label: 'All-Play & H2H' },
              { id: 'waivers', label: `Transactions (${approvedCount})` },
              { id: 'board', label: 'Draft & Grades' },
            ] as { id: DraftSubTab; label: string }[]
          ).map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(t.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB: OPTIMAL LINEUPS & OPTA LUCK INDEX */}
      {subTab === 'optimal' && (
        <OptimalAndLuckView
          season={season}
          draftData={draftData}
          pinnedManager={pinnedManager}
          onSelectManager={onSelectManager}
        />
      )}

      {/* SUB-TAB: ALL-PLAY RECORD, CONSISTENCY & H2H MATRIX */}
      {subTab === 'allplay' && (
        <AllPlayH2HView
          season={season}
          pinnedManager={pinnedManager}
          onSelectManager={onSelectManager}
        />
      )}

      {/* SUB-TAB 1: POINTS BY POSITION, BENCH POINTS, DRAFT VS WAIVER & AWARDS */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {/* Points by Position 2x2 Ranked Bar Charts */}
          <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Points by Position
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {positionMode === 'total'
                      ? `Total starting XI points by position (GW 1–${draftData.latestSyncedGw})`
                      : 'Average points earned per player start in each position'}
                  </p>
                </div>
              </div>

              <div
                className="inline-flex p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131C2E] border border-slate-300/70 dark:border-slate-700"
                role="tablist"
                aria-label="Points by position mode"
              >
                {(
                  [
                    { id: 'total', label: 'Total' },
                    { id: 'perPlayer', label: 'Per player' },
                  ] as { id: PositionMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={positionMode === mode.id}
                    onClick={() => setPositionMode(mode.id)}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                      positionMode === mode.id
                        ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-6">
              {positionCharts.map(({ pos, rows, max, ticks }) => (
                <div key={pos} className="space-y-2.5">
                  <div className="flex items-center justify-center">
                    <span
                      className={`text-xs font-bold tracking-wider px-2.5 py-0.5 rounded-md border ${POS_BADGE[pos]}`}
                    >
                      {pos}
                    </span>
                  </div>

                  <div className="relative pl-14 pr-10">
                    {/* Dashed vertical grid lines */}
                    <div
                      className="pointer-events-none absolute inset-y-0 left-14 right-10 flex justify-between"
                      aria-hidden="true"
                    >
                      {ticks.map((tick, i) => (
                        <div
                          key={tick}
                          className={`h-full ${
                            i === 0
                              ? 'border-l border-slate-300 dark:border-slate-700'
                              : 'border-l border-dashed border-slate-200 dark:border-slate-800'
                          }`}
                        />
                      ))}
                    </div>

                    {/* Bars */}
                    <div className="relative space-y-1.5 py-0.5">
                      {rows.map((r) => {
                        const widthPct = max > 0 ? Math.max(2, (r.value / max) * 100) : 0;
                        const isPinned = pinnedManager === r.mgr.name;
                        const displayVal =
                          positionMode === 'total'
                            ? String(r.pts)
                            : r.perPlayer.toFixed(2);
                        return (
                          <button
                            key={r.mgr.colIndex}
                            type="button"
                            onClick={() => onSelectManager(r.mgr)}
                            title={`${r.mgr.name} (${pos}): ${r.pts} pts across ${r.starts} starts (${r.perPlayer.toFixed(
                              2
                            )} / start)`}
                            className="w-full flex items-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded"
                          >
                            <span
                              className={`-ml-14 w-13 pr-2 text-right text-[11px] truncate shrink-0 transition-colors ${
                                isPinned
                                  ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                  : 'font-medium text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'
                              }`}
                            >
                              {r.mgr.name}
                            </span>
                            <div className="flex-1 h-5 flex items-center relative">
                              <div
                                className="h-4 rounded-r-sm transition-all duration-300 group-hover:brightness-110"
                                style={{
                                  width: `${widthPct}%`,
                                  backgroundColor: r.color,
                                }}
                              />
                              <span className="ml-1.5 font-mono-num text-[11px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                                {displayVal}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* X-axis ticks */}
                    <div className="mt-1.5 pt-1 border-t border-slate-300 dark:border-slate-700 flex justify-between text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                      {ticks.map((tick) => (
                        <span key={tick}>{tick}</span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* How Points Scored (Radar & Bars head-to-head breakdown) */}
          <HowPointsScoredCard
            season={season}
            draftData={draftData}
            pinnedManager={pinnedManager}
            managerColors={MANAGER_BAR_COLORS}
            onSelectManager={onSelectManager}
          />

          {/* Row 2: Bench Points Left Behind + Draft vs Waiver Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Bench Points Leaderboard */}
            <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Points Left on the Bench
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Total unused bench points across GW 1–{draftData.latestSyncedGw}
                  </p>
                </div>
                <Flame className="w-4 h-4 text-amber-500 shrink-0" />
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {benchLeaderboard.map(({ insight, mgr }, idx) => {
                  const maxBench = benchLeaderboard[0]?.insight.totalBenchPoints || 1;
                  const pct = Math.max(8, Math.round((insight.totalBenchPoints / maxBench) * 100));
                  const avgPerGw =
                    season.playedGws > 0
                      ? (insight.totalBenchPoints / season.playedGws).toFixed(1)
                      : '0.0';
                  const isPinned = pinnedManager === mgr.name;
                  return (
                    <button
                      key={mgr.colIndex}
                      type="button"
                      onClick={() => onSelectManager(mgr)}
                      className={`w-full px-4 py-3 text-left flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors ${
                        isPinned ? 'bg-emerald-50/70 dark:bg-emerald-500/[0.06]' : ''
                      }`}
                    >
                      <span className="font-mono-num text-xs font-bold text-slate-400 dark:text-slate-500 w-5 shrink-0">
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {mgr.name}
                            </span>
                            {isPinned && (
                              <Pin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                          </div>
                          <span
                            className={`font-mono-num text-sm font-bold shrink-0 ${
                              idx === 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {insight.totalBenchPoints} pts
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mb-1">
                          <div
                            className={`h-full rounded-full ${
                              idx === 0
                                ? 'bg-amber-500 dark:bg-amber-400'
                                : 'bg-slate-400 dark:bg-slate-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 flex items-center justify-between">
                          <span>{avgPerGw} / GW</span>
                          {insight.worstBenchGw && (
                            <span>
                              Worst: {insight.worstBenchGw.points} pts (GW {insight.worstBenchGw.gw}
                              )
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Draft vs Waiver Points + Sniped Activity */}
            <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Draft vs. Waiver Points &amp; Activity
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Starting points from August draft picks vs. waiver signings
                  </p>
                </div>
                <ArrowLeftRight className="w-4 h-4 text-sky-500 shrink-0" />
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {efficiencyRows.map(({ insight, mgr, draftPct, waiverPct }) => {
                  const isPinned = pinnedManager === mgr.name;
                  return (
                    <button
                      key={mgr.colIndex}
                      type="button"
                      onClick={() => onSelectManager(mgr)}
                      className={`w-full px-4 py-3 text-left space-y-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors ${
                        isPinned ? 'bg-emerald-50/70 dark:bg-emerald-500/[0.06]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-num text-xs font-bold text-slate-400 dark:text-slate-500 w-5">
                            {ordinal(mgr.rank)}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {mgr.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-mono-num shrink-0">
                          <span className="text-slate-600 dark:text-slate-300 font-semibold">
                            {insight.originalPicksRetained}/15 kept
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {insight.transactionsTotal} moves
                          </span>
                          {insight.waiversSniped > 0 && (
                            <span
                              className="text-rose-600 dark:text-rose-400 font-semibold"
                              title="Failed waiver claims where another manager got the player first"
                            >
                              ({insight.waiversSniped} sniped)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                        <div
                          className="h-full bg-emerald-500 dark:bg-emerald-400"
                          style={{ width: `${draftPct}%` }}
                        />
                        <div
                          className="h-full bg-sky-500 dark:bg-sky-400"
                          style={{ width: `${waiverPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono-num">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Draft: {insight.draftPointsEarned} ({draftPct}%)
                        </span>
                        <span className="text-sky-700 dark:text-sky-400">
                          Waivers: {insight.waiverPointsEarned} ({waiverPct}%)
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Row 3: Best Value Draft Picks & Biggest Draft Busts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Best Value Late Picks */}
            <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Best Value Draft Picks
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Top-scoring gems drafted in Round 6 or later
                  </p>
                </div>
                <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {bestValuePicks.map(({ pick, player, mgr }) => {
                  const kept = pick.currentOwnerCol === pick.colIndex;
                  const currentOwner =
                    pick.currentOwnerCol !== null ? managerByCol.get(pick.currentOwnerCol) : null;
                  return (
                    <div
                      key={pick.overall}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-num text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            Rd {pick.round} (#{pick.overall})
                          </span>
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {player.n}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                              POS_BADGE[player.p]
                            }`}
                          >
                            {player.p}
                          </span>
                          <span className="text-[11px] font-mono-num text-slate-500">
                            {player.t}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Drafted by{' '}
                          <strong className="text-slate-700 dark:text-slate-200">{mgr.name}</strong>
                          {' · '}
                          {kept
                            ? `Still owned (${pick.pointsForDrafter} pts for ${mgr.name})`
                            : currentOwner
                            ? `Now at ${currentOwner.name}`
                            : 'Dropped'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 leading-none">
                          {player.pts}
                        </div>
                        <div className="text-[10px] text-slate-500 uppercase mt-0.5">FPL pts</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Biggest Early-Round Busts */}
            <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Biggest Early-Round Busts
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Lowest-scoring players taken in Rounds 1–4
                  </p>
                </div>
                <TrendingDown className="w-4 h-4 text-rose-500 shrink-0" />
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {biggestBusts.map(({ pick, player, mgr }) => {
                  const kept = pick.currentOwnerCol === pick.colIndex;
                  const currentOwner =
                    pick.currentOwnerCol !== null ? managerByCol.get(pick.currentOwnerCol) : null;
                  return (
                    <div
                      key={pick.overall}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-num text-[11px] font-bold text-rose-600 dark:text-rose-400">
                            Rd {pick.round} (#{pick.overall})
                          </span>
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {player.n}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                              POS_BADGE[player.p]
                            }`}
                          >
                            {player.p}
                          </span>
                          <span className="text-[11px] font-mono-num text-slate-500">
                            {player.t}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Drafted by{' '}
                          <strong className="text-slate-700 dark:text-slate-200">{mgr.name}</strong>
                          {' · '}
                          {kept
                            ? `Still owned (${pick.pointsForDrafter} pts)`
                            : currentOwner
                            ? `Now at ${currentOwner.name}`
                            : 'Dropped'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-base font-bold text-rose-600 dark:text-rose-400 leading-none">
                          {player.pts}
                        </div>
                        <div className="text-[10px] text-slate-500 uppercase mt-0.5">FPL pts</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: TRANSACTIONS TRACKER (SUMMARY + FULL LIST) */}
      {subTab === 'waivers' && (
        <section className="space-y-4">
          {/* Transactions Tracker Header Card */}
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Transactions Tracker
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {txViewMode === 'summary'
                    ? 'Net points gained from transfers (Pts In vs. Pts Out while owned)'
                    : 'Every waiver & free-agent move with net point impact'}
                </p>
              </div>

              <div
                className="inline-flex p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131C2E] border border-slate-300/70 dark:border-slate-700"
                role="tablist"
                aria-label="Transactions view mode"
              >
                {(
                  [
                    { id: 'summary', label: 'Summary' },
                    { id: 'full', label: 'Full List' },
                  ] as { id: TxViewMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={txViewMode === mode.id}
                    onClick={() => setTxViewMode(mode.id)}
                    className={`min-h-[32px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                      txViewMode === mode.id
                        ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {txViewMode === 'summary' ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-[#0F1728]/60">
                      <th className="px-4 py-3 text-left font-semibold">Manager</th>
                      {(
                        [
                          { id: 'moves', label: 'Moves' },
                          { id: 'in', label: 'Pts In' },
                          { id: 'out', label: 'Pts Out' },
                          { id: 'net', label: '+/-' },
                        ] as { id: TxSummarySort; label: string }[]
                      ).map((col) => {
                        const active = txSummarySort === col.id;
                        return (
                          <th key={col.id} className="px-3 py-3 text-right font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSummarySort(col.id)}
                              className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors ${
                                active ? 'text-slate-900 dark:text-white' : ''
                              }`}
                            >
                              <span>{col.label}</span>
                              {active &&
                                (txSummaryDir === 'desc' ? (
                                  <ArrowDown className="w-3 h-3" />
                                ) : (
                                  <ArrowUp className="w-3 h-3" />
                                ))}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                    {txSummaryRows.map((row) => {
                      const isPinned = pinnedManager === row.mgr.name;
                      return (
                        <tr
                          key={row.mgr.colIndex}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors ${
                            isPinned ? 'bg-emerald-50/80 dark:bg-emerald-500/[0.08]' : ''
                          }`}
                        >
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => onSelectManager(row.mgr)}
                              className="text-left group inline-flex items-center gap-2 min-w-0"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-white group-hover:underline truncate">
                                  {row.mgr.teamName || row.mgr.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {row.mgr.name}
                                  {row.sniped > 0 ? ` · ${row.sniped} sniped` : ''}
                                </div>
                              </div>
                              {isPinned && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 shrink-0">
                                  Pinned
                                </span>
                              )}
                            </button>
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono-num">
                            <button
                              type="button"
                              onClick={() => {
                                setWaiverManagerCol(row.mgr.colIndex);
                                setWaiverFilter('approved');
                                setTxViewMode('full');
                              }}
                              title={`View ${row.mgr.name}'s ${row.moves} moves`}
                              className="font-semibold text-slate-700 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 underline decoration-dotted underline-offset-2"
                            >
                              {row.moves}
                            </button>
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono-num text-slate-700 dark:text-slate-200">
                            {row.ptsIn}
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono-num text-slate-500 dark:text-slate-400">
                            {row.ptsOut}
                          </td>
                          <td
                            className={`px-4 py-3.5 text-right font-mono-num font-bold ${
                              row.net > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : row.net < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {row.net > 0 ? `+${row.net}` : row.net}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 space-y-3">
                {/* Full List Filters */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[170px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={waiverSearch}
                      onChange={(e) => {
                        setWaiverSearch(e.target.value);
                        setWaiverLimit(40);
                      }}
                      placeholder="Search player, manager or GW..."
                      className="w-full min-h-[38px] pl-8 pr-3 rounded-xl bg-slate-50 dark:bg-[#0F1728] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <select
                    value={waiverManagerCol}
                    onChange={(e) => {
                      setWaiverManagerCol(
                        e.target.value === 'all' ? 'all' : Number(e.target.value)
                      );
                      setWaiverLimit(40);
                    }}
                    aria-label="Filter waivers by manager"
                    className="min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0F1728] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="all">All Managers</option>
                    {season.managers.map((m) => (
                      <option key={m.colIndex} value={m.colIndex}>
                        {m.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={fullListSort}
                    onChange={(e) => setFullListSort(e.target.value as FullListSort)}
                    aria-label="Sort transactions"
                    className="min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0F1728] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="latest">Latest First</option>
                    <option value="best">Best Moves (+/-)</option>
                    <option value="worst">Worst Moves (+/-)</option>
                  </select>

                  <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-[#0F1728] border border-slate-200 dark:border-slate-800">
                    {(
                      [
                        { id: 'approved', label: `Approved (${approvedCount})` },
                        { id: 'sniped', label: `Sniped (${snipedCount})` },
                        { id: 'all', label: 'All' },
                      ] as { id: WaiverFilter; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setWaiverFilter(f.id);
                          setWaiverLimit(40);
                        }}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                          waiverFilter === f.id
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Transaction Rows */}
                <div className="border border-slate-200 dark:border-slate-800/80 rounded-xl overflow-hidden divide-y divide-slate-200/70 dark:divide-slate-800/60">
                  {filteredTransactions.slice(0, waiverLimit).map((tx) => {
                    const pIn = playersMap[String(tx.elementIn)];
                    const pOut = playersMap[String(tx.elementOut)];
                    const mgr = managerByCol.get(tx.colIndex);
                    const isSniped = tx.result === 'di';
                    const isApproved = tx.result === 'a';
                    const hasImpact =
                      isApproved &&
                      typeof tx.ptsIn === 'number' &&
                      typeof tx.ptsOut === 'number';
                    const netDiff = hasImpact ? (tx.ptsIn ?? 0) - (tx.ptsOut ?? 0) : 0;

                    return (
                      <div
                        key={tx.id}
                        className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                            GW {tx.gw}
                          </span>
                          {mgr && (
                            <button
                              type="button"
                              onClick={() => onSelectManager(mgr)}
                              className="font-bold text-slate-900 dark:text-white hover:underline shrink-0"
                            >
                              {mgr.name}
                            </button>
                          )}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                              <span>IN</span>
                              <span>{pIn?.n ?? `#${tx.elementIn}`}</span>
                              {pIn && (
                                <span className="text-[10px] font-mono-num opacity-75">
                                  ({pIn.t})
                                </span>
                              )}
                            </span>
                            <span className="text-slate-400">←</span>
                            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                              <span>OUT</span>
                              <span>{pOut?.n ?? `#${tx.elementOut}`}</span>
                              {pOut && (
                                <span className="text-[10px] font-mono-num opacity-75">
                                  ({pOut.t})
                                </span>
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {hasImpact && (
                            <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                              {tx.ptsIn} vs {tx.ptsOut}{' '}
                              <strong
                                className={
                                  netDiff > 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : netDiff < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-500'
                                }
                              >
                                ({netDiff > 0 ? `+${netDiff}` : netDiff})
                              </strong>
                            </span>
                          )}
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-slate-50 dark:bg-[#0F1728] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                            {tx.kind === 'w' ? 'Waiver' : 'FA'}
                          </span>
                          {isApproved ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                              Approved
                            </span>
                          ) : isSniped ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30">
                              Sniped
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700">
                              Skipped
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {filteredTransactions.length === 0 && (
                    <div className="px-4 py-8 text-center text-xs text-slate-500">
                      No waiver transactions match your filter.
                    </div>
                  )}
                </div>

                {filteredTransactions.length > waiverLimit && (
                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => setWaiverLimit((n) => n + 50)}
                      className="min-h-[38px] px-4 rounded-xl bg-slate-50 dark:bg-[#0F1728] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>
                        Show more ({filteredTransactions.length - waiverLimit} remaining)
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SUB-TAB: AUGUST DRAFT REPORT CARD & FULL 120-PICK DRAFT BOARD */}
      {subTab === 'board' && (
        <div className="space-y-4">
          <div
            className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800"
            role="tablist"
            aria-label="Draft board view mode"
          >
            {(
              [
                { id: 'report', label: 'Draft Report Card' },
                { id: 'picks', label: `Full Draft Board (${draftData.draftPicks.length})` },
              ] as { id: DraftBoardSubMode; label: string }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={boardSubMode === mode.id}
                onClick={() => setBoardSubMode(mode.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  boardSubMode === mode.id
                    ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {boardSubMode === 'report' ? (
            <DraftReportCard
              season={season}
              draftData={draftData}
              pinnedManager={pinnedManager}
              onSelectManager={onSelectManager}
            />
          ) : (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={boardSearch}
                onChange={(e) => setBoardSearch(e.target.value)}
                placeholder="Search player, club or manager..."
                className="w-full min-h-[38px] pl-8 pr-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <select
              value={boardManagerCol}
              onChange={(e) =>
                setBoardManagerCol(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label="Filter draft board by manager"
              className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">All Managers</option>
              {season.managers.map((m) => (
                <option key={m.colIndex} value={m.colIndex}>
                  {m.name}
                </option>
              ))}
            </select>

            <select
              value={boardRound}
              onChange={(e) =>
                setBoardRound(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label="Filter draft board by round"
              className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">All 15 Rounds</option>
              {Array.from({ length: 15 }, (_, i) => i + 1).map((r) => (
                <option key={r} value={r}>
                  Round {r}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-3 py-2.5 text-left font-mono-num">Pick</th>
                    <th className="px-3 py-2.5 text-left">Manager</th>
                    <th className="px-3 py-2.5 text-left">Player</th>
                    <th className="px-3 py-2.5 text-right font-mono-num">Season</th>
                    <th className="px-3 py-2.5 text-right font-mono-num">For Mgr</th>
                    <th className="px-3 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                  {filteredDraftPicks.map((pick) => {
                    const player = playersMap[String(pick.elementId)];
                    const mgr = managerByCol.get(pick.colIndex);
                    const currentOwner =
                      pick.currentOwnerCol !== null
                        ? managerByCol.get(pick.currentOwnerCol)
                        : null;
                    const kept = pick.currentOwnerCol === pick.colIndex;

                    return (
                      <tr
                        key={pick.overall}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="px-3 py-2.5 font-mono-num whitespace-nowrap">
                          <span className="font-bold text-slate-900 dark:text-white">
                            #{pick.overall}
                          </span>
                          <span className="text-slate-400 dark:text-slate-500 ml-1">
                            R{pick.round}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {mgr ? (
                            <button
                              type="button"
                              onClick={() => onSelectManager(mgr)}
                              className="hover:underline"
                            >
                              {mgr.name}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {player && (
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                  POS_BADGE[player.p]
                                }`}
                              >
                                {player.p}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {player.n}
                              </span>
                              <span className="font-mono-num text-[10px] text-slate-400">
                                {player.t}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                          {player?.pts ?? 0}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-600 dark:text-slate-300">
                          {pick.pointsForDrafter}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {kept ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                              Kept
                            </span>
                          ) : currentOwner ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30">
                              At {currentOwner.name}
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded border bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700">
                              Dropped
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredDraftPicks.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No draft picks match your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
          )}
        </div>
      )}
    </div>
  );
}
