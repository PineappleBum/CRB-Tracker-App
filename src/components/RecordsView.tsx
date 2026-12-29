import { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import {
  AllTimeManagerRecord,
  computeAllTimeRecords,
  ordinal,
} from '../utils/calculations';
import { MedalIcon, MotmCounts } from './MedalIcons';

type RecordsTab = 'avgFinish' | 'aggregates' | 'singleSeason';
type AggSortKey = 'totalPoints' | 'avgGwScore' | 'gwHighs' | 'gwLows' | 'golds';

interface RecordsViewProps {
  pinnedManager: string | null;
}

export function RecordsView({ pinnedManager }: RecordsViewProps) {
  const { avgFinishList, aggregateList, singleSeasonRecords, globalAvgField } = useMemo(
    () => computeAllTimeRecords(),
    []
  );

  const [activeTab, setActiveTab] = useState<RecordsTab>('avgFinish');
  const [aggSort, setAggSort] = useState<AggSortKey>('totalPoints');

  const sortedAggregates = useMemo(() => {
    const list = [...aggregateList];
    list.sort((a: AllTimeManagerRecord, b: AllTimeManagerRecord) => {
      if (aggSort === 'avgGwScore') return (b.avgGwScore ?? 0) - (a.avgGwScore ?? 0);
      if (aggSort === 'gwHighs') return b.gwHighs - a.gwHighs;
      if (aggSort === 'gwLows') return b.gwLows - a.gwLows;
      if (aggSort === 'golds') return b.golds - a.golds || b.silvers - a.silvers;
      return b.totalPoints - a.totalPoints;
    });
    return list;
  }, [aggregateList, aggSort]);

  const tabItems: { id: RecordsTab; label: string }[] = [
    { id: 'avgFinish', label: 'Avg Finish' },
    { id: 'aggregates', label: 'All-Time Stats' },
    { id: 'singleSeason', label: 'Single Season' },
  ];

  const aggSortItems: { key: AggSortKey; label: string }[] = [
    { key: 'totalPoints', label: 'Points' },
    { key: 'avgGwScore', label: 'Avg GW' },
    { key: 'gwHighs', label: 'GW ▲' },
    { key: 'gwLows', label: 'GW ▼' },
    { key: 'golds', label: 'MoTM' },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
            League Records
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            All-time archive · 18/19 through 25/26 completed seasons
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 self-start sm:self-auto"
          role="tablist"
          aria-label="Records category"
        >
          {tabItems.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Season Cutoff Notice */}
      <div className="px-4 py-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 shadow-xs dark:shadow-none">
        <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <span>
          Records include all completed seasons up to and including 25/26. The live 26/27 season
          will be merged in once finished.
        </span>
      </div>

      {/* TAB 1: Average Finishing Position */}
      {activeTab === 'avgFinish' && (
        <section className="space-y-4">
          {/* Mobile List (< md) */}
          <div className="md:hidden bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl divide-y divide-slate-200/80 dark:divide-slate-800/70 overflow-hidden shadow-xs dark:shadow-none">
            {avgFinishList.map((stat, idx) => {
              const isPinned = pinnedManager === stat.name;
              const rankColor =
                idx === 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : idx === 1
                  ? 'text-slate-600 dark:text-slate-200'
                  : idx === 2
                  ? 'text-orange-600 dark:text-orange-400'
                  : 'text-slate-500 dark:text-slate-400';

              return (
                <div
                  key={stat.name}
                  className={`px-4 py-3.5 flex items-center justify-between gap-3 ${
                    isPinned ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`font-mono-num text-base font-bold w-6 text-center ${rankColor}`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
                        {stat.name}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono-num">
                        Best {ordinal(stat.bestFinish)} · Lowest {ordinal(stat.worstFinish)} ·{' '}
                        {stat.seasonsPlayed} {stat.seasonsPlayed === 1 ? 'season' : 'seasons'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-white leading-none">
                      {stat.avgFinish.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">avg pos</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0F1728] text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3.5 pl-5 pr-3 w-14">#</th>
                  <th className="py-3.5 px-4">Manager</th>
                  <th className="py-3.5 px-4 text-right">Normalised Avg Finish</th>
                  <th className="py-3.5 px-4 text-right">Best Finish</th>
                  <th className="py-3.5 px-4 text-right">Lowest Finish</th>
                  <th className="py-3.5 pl-4 pr-5 text-right">Seasons Played</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {avgFinishList.map((stat, idx) => {
                  const isPinned = pinnedManager === stat.name;
                  return (
                    <tr
                      key={stat.name}
                      className={
                        isPinned
                          ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono-num text-sm font-bold text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white text-sm">
                        {stat.name}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
                        {stat.avgFinish.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-sm text-slate-800 dark:text-slate-200">
                        {ordinal(stat.bestFinish)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-sm text-slate-600 dark:text-slate-400">
                        {ordinal(stat.worstFinish)}
                      </td>
                      <td className="py-3.5 pl-4 pr-5 text-right font-mono-num text-sm text-slate-700 dark:text-slate-300">
                        {stat.seasonsPlayed}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Average Finish uses a normalised formula accounting for varying league sizes (global
            average field: {globalAvgField.toFixed(2)}):{' '}
            <span className="font-mono-num text-slate-800 dark:text-slate-300">
              avg((rank − 1) / (field − 1)) × (global avg field − 1) + 1
            </span>
            .
          </p>
        </section>
      )}

      {/* TAB 2: All-Time Aggregate Records */}
      {activeTab === 'aggregates' && (
        <section className="space-y-4">
          {/* Sort Control */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-slate-600 dark:text-slate-400">Sort by metric</span>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar max-w-full">
              {aggSortItems.map((item) => {
                const active = aggSort === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setAggSort(item.key)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Cards (< lg) */}
          <div className="lg:hidden bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl divide-y divide-slate-200/80 dark:divide-slate-800/70 overflow-hidden shadow-xs dark:shadow-none">
            {sortedAggregates.map((stat, idx) => {
              const isPinned = pinnedManager === stat.name;
              return (
                <div
                  key={stat.name}
                  className={`px-4 py-4 space-y-2.5 ${
                    isPinned ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]' : ''
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span className="font-mono-num text-sm text-slate-400 dark:text-slate-500 w-5">
                        {idx + 1}
                      </span>
                      <span className="text-base font-semibold text-slate-900 dark:text-white truncate">
                        {stat.name}
                      </span>
                    </div>
                    <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white shrink-0">
                      {stat.totalPoints.toLocaleString()}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        pts
                      </span>
                    </div>
                  </div>

                  <div className="pl-7 flex items-center flex-wrap gap-x-3 gap-y-1 text-xs font-mono-num text-slate-600 dark:text-slate-400">
                    <span>
                      Avg GW{' '}
                      <span className="text-slate-800 dark:text-slate-200 font-semibold">
                        {stat.avgGwScore !== null ? stat.avgGwScore.toFixed(2) : '—'}
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        ▲{stat.gwHighs}
                      </span>{' '}
                      <span className="text-rose-600 dark:text-rose-400">▼{stat.gwLows}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <MotmCounts
                      golds={stat.golds}
                      silvers={stat.silvers}
                      bronzes={stat.bronzes}
                      size={14}
                      compact
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= lg) */}
          <div className="hidden lg:block bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0F1728] text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3.5 pl-5 pr-3 w-12">#</th>
                  <th className="py-3.5 px-3">Manager</th>
                  <th className="py-3.5 px-3 text-right">GW Highs (▲)</th>
                  <th className="py-3.5 px-3 text-right">GW Lows (▼)</th>
                  <th className="py-3.5 px-3 text-right">
                    <span className="inline-flex items-center justify-end gap-1">
                      <MedalIcon tier="gold" size={14} />
                      <span>MoTM</span>
                    </span>
                  </th>
                  <th className="py-3.5 px-3 text-right">
                    <span className="inline-flex items-center justify-end gap-1">
                      <MedalIcon tier="silver" size={14} />
                      <span>MoTM</span>
                    </span>
                  </th>
                  <th className="py-3.5 px-3 text-right">
                    <span className="inline-flex items-center justify-end gap-1">
                      <MedalIcon tier="bronze" size={14} />
                      <span>MoTM</span>
                    </span>
                  </th>
                  <th className="py-3.5 px-3 text-right">Total Points</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">Avg GW Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60 font-mono-num text-sm">
                {sortedAggregates.map((stat, idx) => {
                  const isPinned = pinnedManager === stat.name;
                  return (
                    <tr
                      key={stat.name}
                      className={
                        isPinned
                          ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }
                    >
                      <td className="py-3.5 pl-5 pr-3 text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3 font-sans font-semibold text-slate-900 dark:text-white">
                        {stat.name}
                      </td>
                      <td className="py-3.5 px-3 text-right text-emerald-700 dark:text-emerald-400">
                        ▲ {stat.gwHighs}
                      </td>
                      <td className="py-3.5 px-3 text-right text-rose-600 dark:text-rose-400">
                        ▼ {stat.gwLows}
                      </td>
                      <td className="py-3.5 px-3 text-right text-amber-700 dark:text-amber-300 font-semibold">
                        {stat.golds}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-700 dark:text-slate-200">
                        {stat.silvers}
                      </td>
                      <td className="py-3.5 px-3 text-right text-orange-700 dark:text-orange-400">
                        {stat.bronzes}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-slate-900 dark:text-white">
                        {stat.totalPoints.toLocaleString()}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right text-slate-700 dark:text-slate-200">
                        {stat.avgGwScore !== null ? stat.avgGwScore.toFixed(2) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            MoTM counts the top three monthly totals each season. Total points include 18/19
            monthly totals and official 19/20 final totals (both treated as 38 gameweeks for Average
            GW Score). GW highs and lows cover 20/21 onwards.
          </p>
        </section>
      )}

      {/* TAB 3: Single Season Records */}
      {activeTab === 'singleSeason' && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {singleSeasonRecords.map((rec) => {
            const isLowRecord =
              rec.record.includes('Lowest') ||
              rec.record.includes('Most GW Losses') ||
              rec.record.includes('Least GW Wins');
            return (
              <div
                key={rec.record}
                className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs dark:shadow-none"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">{rec.record}</div>
                    <div className="text-base font-semibold text-slate-900 dark:text-white mt-1">
                      {rec.holder}
                    </div>
                  </div>
                  <div
                    className={`font-mono-num text-2xl font-bold leading-none shrink-0 ${
                      isLowRecord
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {rec.score}
                  </div>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num border-t border-slate-200/80 dark:border-slate-800/70 pt-2.5 flex items-center justify-between">
                  <span>Season</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium">
                    {rec.season}
                  </span>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
