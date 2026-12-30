import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Flame,
  Gauge,
  Pin,
  Scale,
  Snowflake,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { SyncedFplDraftData } from '../types/draftAnalytics';
import {
  computeLuckIndex,
  computeSeasonOptimalLineups,
  ManagerLuckRow,
} from '../utils/advancedAnalytics';
import { ComputedSeason, ManagerSeasonStats, ordinal } from '../utils/calculations';

interface OptimalAndLuckViewProps {
  season: ComputedSeason;
  draftData: SyncedFplDraftData;
  pinnedManager: string | null;
  onSelectManager: (manager: ManagerSeasonStats) => void;
}

type OptimalTableSort = 'optimal' | 'actual' | 'efficiency' | 'missed';
type LuckTableSort = 'luck' | 'expected' | 'att' | 'def';

function formatSigned(val: number, decimals = 1): string {
  const fixed = decimals === 0 ? String(Math.round(val)) : val.toFixed(decimals);
  if (val > 0) return `+${fixed}`;
  return fixed;
}

function verdictTextClass(verdict: ManagerLuckRow['verdict']): string {
  switch (verdict) {
    case 'Running Hot':
      return 'text-amber-600 dark:text-amber-400 font-semibold';
    case 'Slightly Lucky':
      return 'text-emerald-700 dark:text-emerald-400 font-medium';
    case 'Unlucky':
      return 'text-sky-700 dark:text-sky-400 font-medium';
    case 'Brutally Unlucky':
      return 'text-rose-600 dark:text-rose-400 font-semibold';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
}

export function OptimalAndLuckView({
  season,
  draftData,
  pinnedManager,
  onSelectManager,
}: OptimalAndLuckViewProps) {
  const [optimalSort, setOptimalSort] = useState<OptimalTableSort>('optimal');
  const [expandedCol, setExpandedCol] = useState<number | null>(null);
  const [luckSort, setLuckSort] = useState<LuckTableSort>('luck');

  const optimalList = useMemo(
    () => computeSeasonOptimalLineups(season, draftData),
    [season, draftData]
  );

  const luckData = useMemo(
    () => computeLuckIndex(season, draftData),
    [season, draftData]
  );

  const sortedOptimal = useMemo(() => {
    const list = [...optimalList];
    list.sort((a, b) => {
      if (optimalSort === 'actual') return a.actualRank - b.actualRank;
      if (optimalSort === 'efficiency') return b.efficiencyPct - a.efficiencyPct;
      if (optimalSort === 'missed') return b.totalMissed - a.totalMissed;
      return a.optimalRank - b.optimalRank || b.optimalTotal - a.optimalTotal;
    });
    return list;
  }, [optimalList, optimalSort]);

  const mostEfficient = useMemo(
    () => [...optimalList].sort((a, b) => b.efficiencyPct - a.efficiencyPct)[0] ?? null,
    [optimalList]
  );
  const mostMissed = useMemo(
    () => [...optimalList].sort((a, b) => b.totalMissed - a.totalMissed)[0] ?? null,
    [optimalList]
  );
  const biggestClimber = useMemo(
    () => [...optimalList].sort((a, b) => b.rankSwing - a.rankSwing || b.totalMissed - a.totalMissed)[0] ?? null,
    [optimalList]
  );

  const sortedLuckManagers = useMemo(() => {
    const list = [...luckData.managers];
    list.sort((a, b) => {
      if (luckSort === 'expected') return a.expectedRank - b.expectedRank;
      if (luckSort === 'att') return b.stats.attLuckPts - a.stats.attLuckPts;
      if (luckSort === 'def') return b.stats.defLuckPts - a.stats.defLuckPts;
      return b.stats.totalLuckPts - a.stats.totalLuckPts;
    });
    return list;
  }, [luckData.managers, luckSort]);

  const playersMap = draftData.players;

  return (
    <div className="space-y-6">
      {/* ================================================================= */}
      {/* SECTION 1: REAL VS. OPTIMAL LINEUP ("WHAT-IF" TABLE & EFFICIENCY) */}
      {/* ================================================================= */}
      <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Real vs. Optimal Lineup
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Best legal Starting XI (1 GK · 3+ DEF · 2+ MID · 1+ FWD) across GW 1–
                {draftData.latestSyncedGw}. Click a manager row to inspect missed picks.
              </p>
            </div>
          </div>

          <div
            className="inline-flex p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131C2E] border border-slate-300/70 dark:border-slate-700"
            role="tablist"
            aria-label="Sort optimal lineup table"
          >
            {(
              [
                { id: 'optimal', label: 'What-If Table' },
                { id: 'efficiency', label: 'Efficiency %' },
                { id: 'missed', label: 'Most Missed' },
                { id: 'actual', label: 'Actual Rank' },
              ] as { id: OptimalTableSort; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={optimalSort === opt.id}
                onClick={() => setOptimalSort(opt.id)}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  optimalSort === opt.id
                    ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary Strip (clean unboxed hairline columns) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800/80 border-b border-slate-200 dark:border-slate-800/80">
          {mostEfficient && (
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Sharpest Lineup Picker
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectManager(mostEfficient.mgr)}
                  className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                >
                  {mostEfficient.mgr.name}
                </button>
                <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                  {mostEfficient.efficiencyPct.toFixed(1)}%
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Only {mostEfficient.totalMissed} pts left behind · {mostEfficient.perfectGws} perfect GWs
              </div>
            </div>
          )}

          {mostMissed && (
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Most Points Left on Bench
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectManager(mostMissed.mgr)}
                  className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                >
                  {mostMissed.mgr.name}
                </button>
                <span className="font-mono-num text-sm font-bold text-rose-600 dark:text-rose-400 shrink-0">
                  −{mostMissed.totalMissed} pts
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {mostMissed.efficiencyPct.toFixed(1)}% efficiency
                {mostMissed.worstGw ? ` · Worst: GW${mostMissed.worstGw.gw} (−${mostMissed.worstGw.missedPts})` : ''}
              </div>
            </div>
          )}

          {biggestClimber && (
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Biggest What-If Climber
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectManager(biggestClimber.mgr)}
                  className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                >
                  {biggestClimber.mgr.name}
                </button>
                <span className="font-mono-num text-sm font-bold text-sky-700 dark:text-sky-400 shrink-0">
                  {biggestClimber.rankSwing > 0
                    ? `▲${biggestClimber.rankSwing} (${ordinal(biggestClimber.optimalRank)})`
                    : ordinal(biggestClimber.optimalRank)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Actual {ordinal(biggestClimber.actualRank)} → Optimal {ordinal(biggestClimber.optimalRank)} (
                {biggestClimber.optimalTotal} pts)
              </div>
            </div>
          )}
        </div>

        {/* Optimal Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1627]/60">
                <th className="py-2.5 pl-4 pr-2 w-10">Opt</th>
                <th className="py-2.5 px-2">Manager</th>
                <th className="py-2.5 px-2 text-right">Real</th>
                <th className="py-2.5 px-2 text-right">Optimal</th>
                <th className="py-2.5 px-2 text-right">Missed</th>
                <th className="py-2.5 px-2 text-right">Efficiency</th>
                <th className="py-2.5 pl-2 pr-4 text-right hidden sm:table-cell">vs Actual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {sortedOptimal.map((row) => {
                const isPinned = pinnedManager === row.mgr.name;
                const isExpanded = expandedCol === row.mgr.colIndex;
                const topMissedGws = row.gwDetails.filter((g) => g.missedPts > 0).slice(0, 5);
                return (
                  <tr key={row.mgr.colIndex} className="group">
                    <td colSpan={7} className="p-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCol(isExpanded ? null : row.mgr.colIndex)
                        }
                        aria-expanded={isExpanded}
                        className={`w-full text-left transition-colors ${
                          isPinned
                            ? 'bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_3.5rem_4rem_3.75rem_4.5rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_4rem_4.5rem_4.25rem_5.5rem_4.5rem] items-center py-2.5 pl-4 pr-4 gap-2">
                          <span className="font-mono-num text-xs font-bold text-slate-500 dark:text-slate-400">
                            {row.optimalRank}
                          </span>

                          <div className="min-w-0 flex items-center gap-1.5">
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {row.mgr.name}
                            </span>
                            {isPinned && (
                              <Pin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                          </div>

                          <span className="font-mono-num text-xs text-slate-600 dark:text-slate-300 text-right">
                            {row.actualTotal}
                          </span>

                          <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-white text-right">
                            {row.optimalTotal}
                          </span>

                          <span className="font-mono-num text-xs font-semibold text-rose-600 dark:text-rose-400 text-right">
                            −{row.totalMissed}
                          </span>

                          <div className="text-right">
                            <span className="font-mono-num text-xs font-bold text-emerald-700 dark:text-emerald-400">
                              {row.efficiencyPct.toFixed(1)}%
                            </span>
                          </div>

                          <span className="hidden sm:inline font-mono-num text-xs text-right">
                            {row.rankSwing > 0 ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                ▲{row.rankSwing}
                              </span>
                            ) : row.rankSwing < 0 ? (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                ▼{Math.abs(row.rankSwing)}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </span>
                        </div>
                      </button>

                      {/* Expanded Costliest Missed Lineup Calls */}
                      {isExpanded && (
                        <div className="px-4 pb-3.5 pt-1 bg-slate-50/80 dark:bg-[#0B111E]/60 border-t border-slate-100 dark:border-slate-800/70">
                          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              Costliest bench decisions for {row.mgr.name} · {row.perfectGws}/
                              {row.gwsTracked} perfect GWs
                            </span>
                            <button
                              type="button"
                              onClick={() => onSelectManager(row.mgr)}
                              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                            >
                              Open manager profile →
                            </button>
                          </div>

                          {topMissedGws.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Zero points left on the bench across all synced gameweeks.
                            </p>
                          ) : (
                            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                              {topMissedGws.map((g) => (
                                <div
                                  key={g.gw}
                                  className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                                >
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                                      GW{g.gw}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span className="font-mono-num text-rose-600 dark:text-rose-400 font-semibold">
                                      −{g.missedPts} pts
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {g.actualPts} → {g.optimalPts} ({g.formation})
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                                    {g.swaps.map((sw, idx) => {
                                      const pIn = playersMap[String(sw.inId)];
                                      const pOut = playersMap[String(sw.outId)];
                                      return (
                                        <span key={idx} className="inline-flex items-center gap-1">
                                          <strong className="text-emerald-700 dark:text-emerald-400">
                                            {pIn?.n ?? `#${sw.inId}`} ({sw.inPts})
                                          </strong>
                                          <ArrowRight className="w-3 h-3 text-slate-400" />
                                          <span className="text-slate-500 dark:text-slate-400">
                                            {pOut?.n ?? `#${sw.outId}`} ({sw.outPts})
                                          </span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SECTION 2: LUCK INDEX (ACTUAL VS. EXPECTED OPTA xG / xA / xGC)    */}
      {/* ================================================================= */}
      <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Luck Index — Actual vs. Expected (Opta)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Starting XI Goals & Assists vs xGI + GK/DEF Clean Sheets & Goals Conceded vs xCS/xGC
              </p>
            </div>
          </div>

          <div
            className="inline-flex p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131C2E] border border-slate-300/70 dark:border-slate-700"
            role="tablist"
            aria-label="Sort luck index table"
          >
            {(
              [
                { id: 'luck', label: 'Total Luck' },
                { id: 'expected', label: 'Fair xPts Table' },
                { id: 'att', label: 'Attack Luck' },
                { id: 'def', label: 'Defence Luck' },
              ] as { id: LuckTableSort; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={luckSort === opt.id}
                onClick={() => setLuckSort(opt.id)}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  luckSort === opt.id
                    ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {!luckData.hasExpectedData ? (
          <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Expected stats will populate automatically on the next FPL Draft sync.
          </div>
        ) : (
          <>
            {/* Top Luckiest / Unluckiest Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800/80 border-b border-slate-200 dark:border-slate-800/80">
              {luckData.luckiestMgr && (
                <div className="px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Running Hottest</span>
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectManager(luckData.luckiestMgr!.mgr)}
                      className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                    >
                      {luckData.luckiestMgr.mgr.name}
                    </button>
                    <span className="font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400 shrink-0">
                      {formatSigned(luckData.luckiestMgr.stats.totalLuckPts)} pts vs expected
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {luckData.luckiestMgr.gaTotal} G+A vs {luckData.luckiestMgr.stats.xgi.toFixed(1)} xGI ·{' '}
                    {luckData.luckiestMgr.stats.defCs} CS vs {luckData.luckiestMgr.stats.defXcs.toFixed(1)} xCS
                  </div>
                </div>
              )}

              {luckData.unluckiestMgr && (
                <div className="px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-sky-700 dark:text-sky-400">
                    <Snowflake className="w-3.5 h-3.5" />
                    <span>Most Unlucky · Due a Bounce-Back</span>
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectManager(luckData.unluckiestMgr!.mgr)}
                      className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                    >
                      {luckData.unluckiestMgr.mgr.name}
                    </button>
                    <span className="font-mono-num text-sm font-bold text-rose-600 dark:text-rose-400 shrink-0">
                      {formatSigned(luckData.unluckiestMgr.stats.totalLuckPts)} pts vs expected
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {luckData.unluckiestMgr.gaTotal} G+A vs {luckData.unluckiestMgr.stats.xgi.toFixed(1)} xGI ·{' '}
                    {luckData.unluckiestMgr.stats.defCs} CS vs {luckData.unluckiestMgr.stats.defXcs.toFixed(1)} xCS
                  </div>
                </div>
              )}
            </div>

            {/* Manager Luck Leaderboard */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1627]/60">
                    <th className="py-2.5 pl-4 pr-2">Manager</th>
                    <th className="py-2.5 px-2 text-right">G+A / xGI</th>
                    <th className="py-2.5 px-2 text-right hidden md:table-cell">CS / xCS</th>
                    <th className="py-2.5 px-2 text-right">Att Luck</th>
                    <th className="py-2.5 px-2 text-right">Def Luck</th>
                    <th className="py-2.5 px-2 text-right">Total Luck</th>
                    <th className="py-2.5 pl-2 pr-4 text-right hidden sm:table-cell">
                      Fair Rank
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {sortedLuckManagers.map((row) => {
                    const isPinned = pinnedManager === row.mgr.name;
                    const totalLuck = row.stats.totalLuckPts;
                    return (
                      <tr
                        key={row.mgr.colIndex}
                        onClick={() => onSelectManager(row.mgr)}
                        className={`cursor-pointer transition-colors ${
                          isPinned
                            ? 'bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[130px] sm:max-w-none">
                              {row.mgr.name}
                            </span>
                            {isPinned && (
                              <Pin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                          </div>
                          <div className={`text-[11px] ${verdictTextClass(row.verdict)}`}>
                            {row.verdict}
                          </div>
                        </td>

                        <td className="py-2.5 px-2 text-right font-mono-num text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {row.gaTotal}
                          </span>
                          <span className="text-slate-400"> / {row.stats.xgi.toFixed(1)}</span>
                        </td>

                        <td className="py-2.5 px-2 text-right font-mono-num text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap hidden md:table-cell">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {row.stats.defCs}
                          </span>
                          <span className="text-slate-400"> / {row.stats.defXcs.toFixed(1)}</span>
                        </td>

                        <td
                          className={`py-2.5 px-2 text-right font-mono-num text-xs font-semibold whitespace-nowrap ${
                            row.stats.attLuckPts >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatSigned(row.stats.attLuckPts)}
                        </td>

                        <td
                          className={`py-2.5 px-2 text-right font-mono-num text-xs font-semibold whitespace-nowrap ${
                            row.stats.defLuckPts >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatSigned(row.stats.defLuckPts)}
                        </td>

                        <td
                          className={`py-2.5 px-2 text-right font-mono-num text-xs font-bold whitespace-nowrap ${
                            totalLuck >= 8
                              ? 'text-amber-600 dark:text-amber-400'
                              : totalLuck <= -8
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {formatSigned(totalLuck)}
                        </td>

                        <td className="py-2.5 pl-2 pr-4 text-right font-mono-num text-xs whitespace-nowrap hidden sm:table-cell">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {ordinal(row.expectedRank)}
                          </span>
                          <span className="text-slate-400 ml-1">
                            ({Math.round(row.expectedPts)})
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Player Overperformers & Underperformers */}
            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800/80">
              {/* Overperformers */}
              <div className="p-4">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-amber-500" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Hottest Overperformers (Owned)
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    G+A vs xGI
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {luckData.hotPlayers.map((p) => (
                    <div
                      key={p.elementId}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {p.player.n}{' '}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {p.player.t} · {p.player.p}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectManager(p.ownerMgr)}
                          className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                        >
                          {p.ownerMgr.name} · {p.goals}G {p.assists}A ({p.xgi.toFixed(1)} xGI)
                        </button>
                      </div>
                      <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400 shrink-0">
                        {formatSigned(p.attLuckPts)} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Underperformers */}
              <div className="p-4">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <TrendingDown className="w-4 h-4 text-sky-500" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Unluckiest · Due Returns (Owned)
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    G+A vs xGI
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {luckData.coldPlayers.map((p) => (
                    <div
                      key={p.elementId}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {p.player.n}{' '}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {p.player.t} · {p.player.p}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectManager(p.ownerMgr)}
                          className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                        >
                          {p.ownerMgr.name} · {p.goals}G {p.assists}A ({p.xgi.toFixed(1)} xGI)
                        </button>
                      </div>
                      <span className="font-mono-num font-bold text-rose-600 dark:text-rose-400 shrink-0">
                        {formatSigned(p.attLuckPts)} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
