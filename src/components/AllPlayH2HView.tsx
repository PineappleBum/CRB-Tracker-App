import { useMemo, useState } from 'react';
import { Activity, Grid3X3, Pin, Swords, Trophy } from 'lucide-react';
import { computeAllPlayAndH2H } from '../utils/advancedAnalytics';
import { ComputedSeason, ManagerSeasonStats, ordinal } from '../utils/calculations';

interface AllPlayH2HViewProps {
  season: ComputedSeason;
  pinnedManager: string | null;
  onSelectManager: (manager: ManagerSeasonStats) => void;
}

type AllPlaySort = 'allPlay' | 'consistency' | 'avg' | 'ceiling';

function shortManagerLabel(name: string): string {
  // Use crisp short name for compact 8x8 column headers
  const parts = name.trim().split(/\s+/);
  if (name.length <= 7) return name;
  return parts[0].slice(0, 6);
}

export function AllPlayH2HView({
  season,
  pinnedManager,
  onSelectManager,
}: AllPlayH2HViewProps) {
  const [sortBy, setSortBy] = useState<AllPlaySort>('allPlay');
  const [selectedPair, setSelectedPair] = useState<{ rowCol: number; colCol: number } | null>(null);

  const data = useMemo(() => computeAllPlayAndH2H(season), [season]);

  const sortedManagers = useMemo(() => {
    const list = [...data.managers];
    list.sort((a, b) => {
      if (sortBy === 'consistency') return a.stdDev - b.stdDev;
      if (sortBy === 'avg') return b.avgScore - a.avgScore;
      if (sortBy === 'ceiling') return b.maxScore - a.maxScore;
      return a.allPlayRank - b.allPlayRank || b.winPct - a.winPct;
    });
    return list;
  }, [data.managers, sortBy]);

  // Matrix order follows actual league rank so top teams sit at top-left
  const matrixManagers = useMemo(
    () => [...season.managers].sort((a, b) => a.rank - b.rank),
    [season.managers]
  );

  const selectedDetail = useMemo(() => {
    if (!selectedPair) return null;
    const rowMgr = season.managers.find((m) => m.colIndex === selectedPair.rowCol);
    const colMgr = season.managers.find((m) => m.colIndex === selectedPair.colCol);
    const cell = data.matrix[selectedPair.rowCol]?.[selectedPair.colCol];
    if (!rowMgr || !colMgr || !cell) return null;
    return { rowMgr, colMgr, cell };
  }, [selectedPair, season.managers, data.matrix]);

  return (
    <div className="space-y-6">
      {/* ================================================================= */}
      {/* SECTION 1: ALL-PLAY RECORD & CONSISTENCY TABLE                    */}
      {/* ================================================================= */}
      <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                All-Play Record & Consistency
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Every GW you face all 7 rivals ({data.playedGws} GWs · {data.playedGws * 7} virtual
                matchups each)
              </p>
            </div>
          </div>

          <div
            className="inline-flex p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131C2E] border border-slate-300/70 dark:border-slate-700"
            role="tablist"
            aria-label="Sort All-Play table"
          >
            {(
              [
                { id: 'allPlay', label: 'All-Play %' },
                { id: 'consistency', label: 'Consistency' },
                { id: 'avg', label: 'GW Avg' },
                { id: 'ceiling', label: 'Ceiling' },
              ] as { id: AllPlaySort; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={sortBy === opt.id}
                onClick={() => setSortBy(opt.id)}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  sortBy === opt.id
                    ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3-Column Highlights Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800/80 border-b border-slate-200 dark:border-slate-800/80">
          {data.bestAllPlay && (
            <div className="px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <Trophy className="w-3.5 h-3.5" />
                <span>All-Play Leader</span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectManager(data.bestAllPlay!.mgr)}
                  className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                >
                  {data.bestAllPlay.mgr.name}
                </button>
                <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                  {data.bestAllPlay.winPct.toFixed(1)}%
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {data.bestAllPlay.wins}W–{data.bestAllPlay.draws}D–{data.bestAllPlay.losses}L · Top
                half in {data.bestAllPlay.topHalfGws}/{data.playedGws} GWs
              </div>
            </div>
          )}

          {data.mostConsistent && (
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Mr. Consistent (Lowest Swing)
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectManager(data.mostConsistent!.mgr)}
                  className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                >
                  {data.mostConsistent.mgr.name}
                </button>
                <span className="font-mono-num text-sm font-bold text-sky-700 dark:text-sky-400 shrink-0">
                  ±{data.mostConsistent.stdDev.toFixed(1)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Floor {data.mostConsistent.minScore} · Avg {data.mostConsistent.avgScore.toFixed(1)}{' '}
                · High {data.mostConsistent.maxScore}
              </div>
            </div>
          )}

          {data.mostVolatile && (
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Boom or Bust (Wildest Swings)
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectManager(data.mostVolatile!.mgr)}
                  className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                >
                  {data.mostVolatile.mgr.name}
                </button>
                <span className="font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400 shrink-0">
                  ±{data.mostVolatile.stdDev.toFixed(1)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Floor {data.mostVolatile.minScore} · Avg {data.mostVolatile.avgScore.toFixed(1)} ·
                High {data.mostVolatile.maxScore}
              </div>
            </div>
          )}
        </div>

        {/* All-Play Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1627]/60">
                <th className="py-2.5 pl-4 pr-2 w-10">#</th>
                <th className="py-2.5 px-2">Manager</th>
                <th className="py-2.5 px-2 text-right">W–D–L</th>
                <th className="py-2.5 px-2 text-right">Win %</th>
                <th className="py-2.5 px-2 text-right hidden sm:table-cell">Avg</th>
                <th className="py-2.5 px-2 text-right hidden md:table-cell">Low / High</th>
                <th className="py-2.5 px-2 text-right">Swing (±)</th>
                <th className="py-2.5 pl-2 pr-4 text-right hidden sm:table-cell">50+ GWs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {sortedManagers.map((row) => {
                const isPinned = pinnedManager === row.mgr.name;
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
                    <td className="py-2.5 pl-4 pr-2 font-mono-num text-xs font-bold text-slate-500 dark:text-slate-400">
                      {row.allPlayRank}
                    </td>

                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[130px] sm:max-w-none">
                          {row.mgr.name}
                        </span>
                        {isPinned && (
                          <Pin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.styleLabel} · Actual {ordinal(row.actualRank)}
                      </div>
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.wins}–{row.draws}–{row.losses}
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {row.winPct.toFixed(1)}%
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs text-slate-700 dark:text-slate-300 hidden sm:table-cell">
                      {row.avgScore.toFixed(1)}
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap hidden md:table-cell">
                      {row.minScore} /{' '}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {row.maxScore}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      ±{row.stdDev.toFixed(1)}
                    </td>

                    <td className="py-2.5 pl-2 pr-4 text-right font-mono-num text-xs text-slate-700 dark:text-slate-300 hidden sm:table-cell">
                      {row.fiftyPlusGws}/{data.playedGws}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SECTION 2: SEASON 8x8 HEAD-TO-HEAD MATRIX                         */}
      {/* ================================================================= */}
      <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Grid3X3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Head-to-Head Matrix
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Row manager&apos;s W–L record vs column rival across all {data.playedGws} gameweeks
                (tap any cell for margin)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/25 border border-emerald-500/40" />
              Winning
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/20 border border-rose-500/35" />
              Trailing
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-center">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0E1627]/50 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 pl-4 pr-2 text-left sticky left-0 z-10 bg-slate-50 dark:bg-[#0E1627] min-w-[110px]">
                  Manager ↓ / vs →
                </th>
                {matrixManagers.map((colMgr) => (
                  <th key={colMgr.colIndex} className="py-2.5 px-1.5 min-w-[58px] whitespace-nowrap">
                    {shortManagerLabel(colMgr.name)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {matrixManagers.map((rowMgr) => {
                const isPinnedRow = pinnedManager === rowMgr.name;
                return (
                  <tr key={rowMgr.colIndex}>
                    <th
                      scope="row"
                      className={`py-2.5 pl-4 pr-2 text-left text-xs font-semibold sticky left-0 z-10 whitespace-nowrap border-r border-slate-100 dark:border-slate-800/70 ${
                        isPinnedRow
                          ? 'bg-emerald-50 dark:bg-[#0F2422] text-emerald-800 dark:text-emerald-300'
                          : 'bg-white dark:bg-[#131C2E] text-slate-900 dark:text-white'
                      }`}
                    >
                      {rowMgr.name}
                    </th>
                    {matrixManagers.map((colMgr) => {
                      if (rowMgr.colIndex === colMgr.colIndex) {
                        return (
                          <td
                            key={colMgr.colIndex}
                            className="py-2 px-1 bg-slate-100/70 dark:bg-slate-800/40 text-slate-300 dark:text-slate-600 font-mono-num text-xs"
                          >
                            —
                          </td>
                        );
                      }

                      const cell = data.matrix[rowMgr.colIndex]?.[colMgr.colIndex] ?? {
                        w: 0,
                        d: 0,
                        l: 0,
                        ptsDiff: 0,
                      };
                      const isSelected =
                        selectedPair?.rowCol === rowMgr.colIndex &&
                        selectedPair?.colCol === colMgr.colIndex;

                      const tone =
                        cell.w > cell.l
                          ? 'bg-emerald-500/15 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                          : cell.w < cell.l
                          ? 'bg-rose-500/12 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-slate-50/70 dark:bg-slate-800/20 text-slate-600 dark:text-slate-300';

                      return (
                        <td key={colMgr.colIndex} className="p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPair(
                                isSelected
                                  ? null
                                  : { rowCol: rowMgr.colIndex, colCol: colMgr.colIndex }
                              )
                            }
                            title={`${rowMgr.name} vs ${colMgr.name}: ${cell.w}W ${cell.d}D ${cell.l}L (${
                              cell.ptsDiff >= 0 ? '+' : ''
                            }${cell.ptsDiff} pts)`}
                            className={`w-full min-h-[36px] rounded-md font-mono-num text-xs font-semibold transition-all ${tone} ${
                              isSelected
                                ? 'ring-2 ring-emerald-500 dark:ring-emerald-400'
                                : 'hover:brightness-95 dark:hover:brightness-125'
                            }`}
                          >
                            {cell.w}–{cell.l}
                            {cell.d > 0 && (
                              <span className="text-[10px] opacity-70">–{cell.d}</span>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Selected Matchup Detail Bar */}
        {selectedDetail && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Swords className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-bold text-slate-900 dark:text-white">
                {selectedDetail.rowMgr.name} vs {selectedDetail.colMgr.name}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono-num text-slate-700 dark:text-slate-200">
                {selectedDetail.cell.w}W – {selectedDetail.cell.d}D – {selectedDetail.cell.l}L
              </span>
              <span className="text-slate-400">·</span>
              <span
                className={`font-mono-num font-bold ${
                  selectedDetail.cell.ptsDiff >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {selectedDetail.cell.ptsDiff >= 0 ? '+' : ''}
                {selectedDetail.cell.ptsDiff} total pts (
                {selectedDetail.cell.ptsDiff >= 0 ? '+' : ''}
                {(selectedDetail.cell.ptsDiff / Math.max(1, data.playedGws)).toFixed(1)}/GW)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPair(null)}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Clear
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
