import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronRight, Pin, Plus } from 'lucide-react';
import { ComputedSeason, ManagerSeasonStats } from '../utils/calculations';
import { MedalIcon, MotmCounts } from './MedalIcons';

type SortKey = 'rank' | 'avg' | 'form' | 'motm';

interface StandingsViewProps {
  season: ComputedSeason;
  pinnedManager: string | null;
  isAdmin: boolean;
  onSelectManager: (manager: ManagerSeasonStats) => void;
  onGoToGameweeks: () => void;
  onGoToCups?: () => void;
  onOpenScoreEntry?: () => void;
  hasCups: boolean;
}

function formatDiff(val: number | null): { text: string; className: string } {
  if (val === null) return { text: '—', className: 'text-slate-500' };
  if (val > 0) return { text: `+${val}`, className: 'text-emerald-400' };
  if (val < 0) return { text: `${val}`, className: 'text-rose-400' };
  return { text: '0', className: 'text-slate-400' };
}

function getFormBarColor(tier: ManagerSeasonStats['formTier']): string {
  switch (tier) {
    case 'elite':
      return 'bg-emerald-400';
    case 'good':
      return 'bg-lime-400';
    case 'mid':
      return 'bg-amber-400';
    case 'poor':
      return 'bg-orange-400';
    case 'cold':
      return 'bg-rose-400';
    default:
      return 'bg-slate-600';
  }
}

export function StandingsView({
  season,
  pinnedManager,
  isAdmin,
  onSelectManager,
  onGoToGameweeks,
  onGoToCups,
  onOpenScoreEntry,
  hasCups,
}: StandingsViewProps) {
  const isLive = season.id === '2627';
  const [sortBy, setSortBy] = useState<SortKey>('rank');

  // Reset form sort if switching away from 26/27
  const effectiveSort: SortKey = !isLive && sortBy === 'form' ? 'rank' : sortBy;

  const sortedManagers = useMemo(() => {
    const list = [...season.managers];
    list.sort((a, b) => {
      if (effectiveSort === 'avg') {
        return (b.avgGw ?? 0) - (a.avgGw ?? 0);
      }
      if (effectiveSort === 'form') {
        return (b.formTotal ?? 0) - (a.formTotal ?? 0);
      }
      if (effectiveSort === 'motm') {
        if (b.golds !== a.golds) return b.golds - a.golds;
        if (b.silvers !== a.silvers) return b.silvers - a.silvers;
        return b.bronzes - a.bronzes;
      }
      if (a.rank !== b.rank) return a.rank - b.rank;
      return b.totalPoints - a.totalPoints;
    });
    return list;
  }, [season.managers, effectiveSort]);

  const leader = useMemo(
    () => [...season.managers].sort((a, b) => a.rank - b.rank)[0],
    [season.managers]
  );

  const bestFormMgr = useMemo(() => {
    if (!isLive) return null;
    return [...season.managers].sort((a, b) => (b.formTotal ?? 0) - (a.formTotal ?? 0))[0];
  }, [season.managers, isLive]);

  const mostGoldsMgr = useMemo(() => {
    return [...season.managers].sort((a, b) => b.golds - a.golds || b.silvers - a.silvers)[0];
  }, [season.managers]);

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: 'rank', label: 'Table' },
    { key: 'avg', label: 'Avg GW' },
    ...(isLive ? [{ key: 'form' as SortKey, label: 'Form' }] : []),
    { key: 'motm', label: 'MoTM' },
  ];

  return (
    <div className="space-y-6">
      {/* Season Hero Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wide text-white leading-none text-balance">
            {season.config.title}
          </h1>
          <div className="mt-2 flex items-center flex-wrap gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-400">
            <span>{season.config.managers.length} managers</span>
            <span aria-hidden="true">·</span>
            {isLive ? (
              <span className="text-emerald-400 font-medium">
                Live after GW {season.playedGws} of {season.totalGws}
              </span>
            ) : season.config.type === 'monthly' ? (
              <span>Monthly totals · Completed</span>
            ) : (
              <span>38 gameweeks · Completed</span>
            )}
            {pinnedManager && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-300">Pinned: {pinnedManager}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {isLive && isAdmin && onOpenScoreEntry && (
            <button
              type="button"
              onClick={onOpenScoreEntry}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-400 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Add GW {Math.min(38, season.playedGws + 1)}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoToGameweeks}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#152036] border border-slate-800 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {season.config.type === 'full' ? `GW ${season.playedGws} Scores` : 'Monthly Breakdown'}
          </button>
          {hasCups && onGoToCups && (
            <button
              type="button"
              onClick={onGoToCups}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#152036] border border-slate-800 text-sm font-medium text-amber-300 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              Cup Brackets
            </button>
          )}
        </div>
      </section>

      {/* COVID Notice for 19/20 */}
      {season.config.isCovid && (
        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-sm text-amber-200">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Monthly data stops after February due to the COVID-19 pause. Final totals and league
            positions shown below are official.
          </span>
        </div>
      )}

      {/* 4-Column KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#131C2E] border border-slate-800/80 rounded-xl p-4">
          <div className="text-xs text-slate-400">{isLive ? 'League Leader' : 'Season Champion'}</div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-display text-2xl font-bold text-white truncate">
              {leader?.name ?? '—'}
            </span>
            <span className="font-mono-num text-lg font-bold text-amber-400 shrink-0">
              {leader?.totalPoints ?? '—'}
            </span>
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono-num">
            {leader?.avgGw ? `Avg ${leader.avgGw.toFixed(2)} / GW` : 'Official total'}
          </div>
        </div>

        {isLive && bestFormMgr ? (
          <div className="bg-[#131C2E] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Hottest Form (Last 4)</div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-white truncate">
                {bestFormMgr.name}
              </span>
              <span className="font-mono-num text-lg font-bold text-emerald-400 shrink-0">
                {bestFormMgr.formTotal}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono-num">
              GW {season.last4Gws[0]}–{season.last4Gws[season.last4Gws.length - 1]}
            </div>
          </div>
        ) : (
          <div className="bg-[#131C2E] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Most MoTM</div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-white truncate">
                {mostGoldsMgr?.name ?? '—'}
              </span>
              <span className="font-mono-num text-lg font-bold text-amber-300 inline-flex items-center gap-1 shrink-0">
                <MedalIcon tier="gold" size={16} />
                <span>{mostGoldsMgr?.golds ?? 0}</span>
              </span>
            </div>
            <div className="mt-1.5">
              <MotmCounts
                golds={mostGoldsMgr?.golds ?? 0}
                silvers={mostGoldsMgr?.silvers ?? 0}
                bronzes={mostGoldsMgr?.bronzes ?? 0}
                size={13}
                compact
              />
            </div>
          </div>
        )}

        {season.seasonGwHigh ? (
          <div className="bg-[#131C2E] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Season Best GW</div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-white truncate">
                {season.seasonGwHigh.managers.join(', ')}
              </span>
              <span className="font-mono-num text-lg font-bold text-emerald-400 shrink-0">
                {season.seasonGwHigh.score}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono-num">
              Gameweek {season.seasonGwHigh.gw}
            </div>
          </div>
        ) : (
          <div className="bg-[#131C2E] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Highest Month</div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-white truncate">
                {season.seasonMonthHigh?.managers.join(', ') ?? '—'}
              </span>
              <span className="font-mono-num text-lg font-bold text-amber-300 shrink-0">
                {season.seasonMonthHigh?.score ?? '—'}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {season.seasonMonthHigh?.monthName ?? '—'}
            </div>
          </div>
        )}

        {season.seasonGwLow ? (
          <div className="bg-[#131C2E] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Season Lowest GW</div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-white truncate">
                {season.seasonGwLow.managers.join(', ')}
              </span>
              <span className="font-mono-num text-lg font-bold text-rose-400 shrink-0">
                {season.seasonGwLow.score}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono-num">
              Gameweek {season.seasonGwLow.gw}
            </div>
          </div>
        ) : (
          <div className="bg-[#131C2E] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Lowest Month</div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-white truncate">
                {season.seasonMonthLow?.managers.join(', ') ?? '—'}
              </span>
              <span className="font-mono-num text-lg font-bold text-rose-400 shrink-0">
                {season.seasonMonthLow?.score ?? '—'}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {season.seasonMonthLow?.monthName ?? '—'}
            </div>
          </div>
        )}
      </section>

      {/* Standings Section */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white leading-none">
              League Standings
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Tap any manager for gameweek chart, monthly totals, and pace breakdown
            </p>
          </div>

          {/* Interactive Sort Segmented Control */}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[#131C2E] border border-slate-800 self-start sm:self-auto"
            role="group"
            aria-label="Sort standings"
          >
            {sortOptions.map((opt) => {
              const active = effectiveSort === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSortBy(opt.key)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    active
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile & Tablet Touch List (< lg) */}
        <div className="lg:hidden bg-[#131C2E] border border-slate-800/80 rounded-2xl divide-y divide-slate-800/70 overflow-hidden">
          {sortedManagers.map((mgr) => {
            const isPinned = pinnedManager === mgr.name;
            const diffLast = formatDiff(mgr.vsLastSeasonDiff);
            const rankColor =
              mgr.rank === 1
                ? 'text-amber-400'
                : mgr.rank === 2
                ? 'text-slate-200'
                : mgr.rank === 3
                ? 'text-orange-400'
                : 'text-slate-400';

            return (
              <button
                key={mgr.colIndex}
                type="button"
                onClick={() => onSelectManager(mgr)}
                className={`w-full min-h-[76px] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors active:bg-slate-800/60 focus-visible:outline-none focus-visible:bg-slate-800/60 ${
                  isPinned ? 'bg-emerald-500/[0.08]' : 'hover:bg-slate-800/30'
                }`}
              >
                {/* Rank + Manager Info */}
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div
                    className={`font-mono-num text-lg font-bold w-6 text-center shrink-0 ${rankColor}`}
                  >
                    {mgr.rank}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[15px] font-semibold text-white truncate">
                        {mgr.name}
                      </span>
                      {isPinned && (
                        <Pin className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-label="Pinned" />
                      )}
                    </div>
                    {mgr.teamName && (
                      <div className="text-xs text-slate-400 truncate">{mgr.teamName}</div>
                    )}
                    <div className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-400 font-mono-num">
                      <span>Avg {mgr.avgGw !== null ? mgr.avgGw.toFixed(1) : '—'}</span>
                      {season.config.type === 'full' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            <span className="text-emerald-400">▲{mgr.gwHighs}</span>{' '}
                            <span className="text-rose-400">▼{mgr.gwLows}</span>
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <MotmCounts
                        golds={mgr.golds}
                        silvers={mgr.silvers}
                        bronzes={mgr.bronzes}
                        size={14}
                        compact
                      />
                    </div>

                    {/* Live 26/27 mini form bar + pace delta */}
                    {isLive && (
                      <div className="mt-2 flex items-center gap-3">
                        <div className="flex items-center gap-2 flex-1 max-w-[140px]">
                          <span className="text-[11px] text-slate-400 shrink-0">
                            Form <span className="font-mono-num text-slate-200">{mgr.formTotal}</span>
                          </span>
                          <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${getFormBarColor(mgr.formTier)}`}
                              style={{ width: `${mgr.formPct}%` }}
                            />
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          vs 25/26{' '}
                          <span className={`font-mono-num font-semibold ${diffLast.className}`}>
                            {diffLast.text}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Points + Chevron */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div className="font-mono-num text-xl font-bold text-white leading-none">
                      {mgr.totalPoints}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">pts</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Desktop Full-Width League Table (>= lg) */}
        <div className="hidden lg:block bg-[#131C2E] border border-slate-800/80 rounded-2xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0F1728] text-xs font-semibold text-slate-400">
                <th className="py-3.5 pl-5 pr-3 w-14">Pos</th>
                <th className="py-3.5 px-3">Manager</th>
                <th className="py-3.5 px-3 text-right">Total</th>
                <th className="py-3.5 px-3 text-right">Avg / GW</th>
                {isLive && <th className="py-3.5 px-4 w-44">Form (Last 4)</th>}
                {isLive && (
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">
                    vs 25/26 (GW {season.playedGws})
                  </th>
                )}
                {isLive && (
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">vs Champ (Ali)</th>
                )}
                {season.config.type === 'full' && (
                  <th className="py-3.5 px-3 text-right">GW ▲ / ▼</th>
                )}
                <th className="py-3.5 px-3 text-right">MoTM</th>
                <th className="py-3.5 pl-2 pr-5 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {sortedManagers.map((mgr) => {
                const isPinned = pinnedManager === mgr.name;
                const diffLast = formatDiff(mgr.vsLastSeasonDiff);
                const diffChamp = formatDiff(mgr.vsChampDiff);
                const rankColor =
                  mgr.rank === 1
                    ? 'text-amber-400'
                    : mgr.rank === 2
                    ? 'text-slate-200'
                    : mgr.rank === 3
                    ? 'text-orange-400'
                    : 'text-slate-400';

                return (
                  <tr
                    key={mgr.colIndex}
                    onClick={() => onSelectManager(mgr)}
                    className={`cursor-pointer transition-colors ${
                      isPinned
                        ? 'bg-emerald-500/[0.08] hover:bg-emerald-500/[0.12]'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className={`py-4 pl-5 pr-3 font-mono-num text-base font-bold ${rankColor}`}>
                      {mgr.rank}
                    </td>
                    <td className="py-4 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white text-sm">{mgr.name}</span>
                        {isPinned && (
                          <Pin className="w-3.5 h-3.5 text-emerald-400" aria-label="Pinned" />
                        )}
                      </div>
                      {mgr.teamName && (
                        <div className="text-xs text-slate-400 mt-0.5">{mgr.teamName}</div>
                      )}
                    </td>
                    <td className="py-4 px-3 text-right font-mono-num text-base font-bold text-white">
                      {mgr.totalPoints}
                    </td>
                    <td className="py-4 px-3 text-right font-mono-num text-sm text-slate-300">
                      {mgr.avgGw !== null ? mgr.avgGw.toFixed(2) : '—'}
                    </td>
                    {isLive && (
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono-num text-sm font-semibold text-slate-200 w-9">
                            {mgr.formTotal ?? '—'}
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${getFormBarColor(mgr.formTier)}`}
                              style={{ width: `${mgr.formPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    )}
                    {isLive && (
                      <td
                        className={`py-4 px-3 text-right font-mono-num text-sm font-semibold ${diffLast.className}`}
                      >
                        {diffLast.text}
                      </td>
                    )}
                    {isLive && (
                      <td
                        className={`py-4 px-3 text-right font-mono-num text-sm font-semibold ${diffChamp.className}`}
                      >
                        {diffChamp.text}
                      </td>
                    )}
                    {season.config.type === 'full' && (
                      <td className="py-4 px-3 text-right font-mono-num text-sm whitespace-nowrap">
                        <span className="text-emerald-400">▲{mgr.gwHighs}</span>
                        <span className="text-slate-600 mx-1.5">/</span>
                        <span className="text-rose-400">▼{mgr.gwLows}</span>
                      </td>
                    )}
                    <td className="py-4 px-3 text-right whitespace-nowrap">
                      <MotmCounts
                        golds={mgr.golds}
                        silvers={mgr.silvers}
                        bronzes={mgr.bronzes}
                        size={15}
                      />
                    </td>
                    <td className="py-4 pl-2 pr-5 text-right">
                      <ChevronRight className="w-4 h-4 text-slate-500 inline-block" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
