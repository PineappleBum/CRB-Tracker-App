import { useMemo, useState } from 'react';
import { ArrowLeftRight, Info, Trophy } from 'lucide-react';
import { CupCompetition, SeasonId } from '../data/seasonsData';
import {
  AllTimeManagerRecord,
  ComputedSeason,
  computeAllTimeRecords,
  computeHeadToHead,
  computeTrophyCabinet,
  ordinal,
} from '../utils/calculations';
import { MedalIcon, MotmCounts } from './MedalIcons';

type RecordsTab = 'trophies' | 'h2h' | 'avgFinish' | 'aggregates' | 'singleSeason';
type AggSortKey = 'totalPoints' | 'avgGwScore' | 'gwHighs' | 'gwLows' | 'golds';

interface RecordsViewProps {
  pinnedManager: string | null;
  allSeasons: ComputedSeason[];
  resolvedCupsBySeason: Record<string, Record<string, CupCompetition>>;
}

export function RecordsView({
  pinnedManager,
  allSeasons,
  resolvedCupsBySeason,
}: RecordsViewProps) {
  const { avgFinishList, aggregateList, singleSeasonRecords, globalAvgField } = useMemo(
    () => computeAllTimeRecords(),
    []
  );

  const trophyCabinet = useMemo(
    () => computeTrophyCabinet(allSeasons, resolvedCupsBySeason),
    [allSeasons, resolvedCupsBySeason]
  );

  const allManagerNames = useMemo(() => {
    const names = new Set<string>();
    allSeasons.forEach((s) => s.managers.forEach((m) => names.add(m.name)));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allSeasons]);

  const [activeTab, setActiveTab] = useState<RecordsTab>('trophies');
  const [aggSort, setAggSort] = useState<AggSortKey>('totalPoints');

  // Head-to-Head controls
  const [h2hA, setH2hA] = useState<string>(() =>
    pinnedManager && allManagerNames.includes(pinnedManager)
      ? pinnedManager
      : allManagerNames.includes('CRB')
      ? 'CRB'
      : allManagerNames[0] ?? ''
  );
  const [h2hB, setH2hB] = useState<string>(() => {
    const preferred = allManagerNames.includes('Sant') ? 'Sant' : allManagerNames[1] ?? '';
    return preferred === h2hA ? allManagerNames.find((n) => n !== h2hA) ?? '' : preferred;
  });
  const [h2hSeasonFilter, setH2hSeasonFilter] = useState<SeasonId | 'all'>('all');

  const h2hData = useMemo(() => {
    if (!h2hA || !h2hB) return null;
    return computeHeadToHead(h2hA, h2hB, allSeasons, trophyCabinet, h2hSeasonFilter);
  }, [h2hA, h2hB, allSeasons, trophyCabinet, h2hSeasonFilter]);

  // All shared seasons regardless of current filter (for the scope dropdown)
  const allSharedSeasonsForPair = useMemo(() => {
    if (!h2hA || !h2hB) return [];
    return allSeasons.filter(
      (s) =>
        s.managers.some((m) => m.name === h2hA) &&
        s.managers.some((m) => m.name === h2hB)
    );
  }, [allSeasons, h2hA, h2hB]);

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
    { id: 'trophies', label: 'Trophies' },
    { id: 'h2h', label: 'Head-to-Head' },
    { id: 'avgFinish', label: 'Avg Finish' },
    { id: 'aggregates', label: 'All-Time' },
    { id: 'singleSeason', label: 'Records' },
  ];

  const aggSortItems: { key: AggSortKey; label: string }[] = [
    { key: 'totalPoints', label: 'Points' },
    { key: 'avgGwScore', label: 'Avg GW' },
    { key: 'gwHighs', label: 'GW ▲' },
    { key: 'gwLows', label: 'GW ▼' },
    { key: 'golds', label: 'MoTM' },
  ];

  const handleSwapH2h = () => {
    setH2hA(h2hB);
    setH2hB(h2hA);
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
            League Records
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            All-time trophy cabinet, head-to-head rivalries &amp; historical archive
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 self-start lg:self-auto overflow-x-auto no-scrollbar max-w-full"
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
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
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

      {/* TAB 0: All-Time Trophy Cabinet */}
      {activeTab === 'trophies' && (
        <section className="space-y-4">
          <div className="px-4 py-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 shadow-xs dark:shadow-none">
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              Tracks completed League Titles (18/19–25/26) plus decided Cup trophies (League Cup,
              FA Cup, Champions League &amp; Europa League) including live seasons.
            </span>
          </div>

          {/* Mobile Cards (< md) */}
          <div className="md:hidden bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl divide-y divide-slate-200/80 dark:divide-slate-800/70 overflow-hidden shadow-xs dark:shadow-none">
            {trophyCabinet.map((row, idx) => {
              const isPinned = pinnedManager === row.name;
              return (
                <div
                  key={row.name}
                  className={`px-4 py-3.5 space-y-2 ${
                    isPinned ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]' : ''
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span className="font-mono-num text-sm text-slate-400 dark:text-slate-500 w-5">
                        {idx + 1}
                      </span>
                      <span className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
                        {row.name}
                      </span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 font-mono-num text-lg font-bold text-amber-600 dark:text-amber-400 shrink-0">
                      <Trophy className="w-4 h-4" />
                      <span>{row.totalTrophies}</span>
                    </div>
                  </div>
                  <div className="pl-7 flex items-center flex-wrap gap-x-3 gap-y-1 text-xs font-mono-num text-slate-600 dark:text-slate-400">
                    <span>League {row.leagueTitles}</span>
                    <span>·</span>
                    <span>LC {row.leagueCups}</span>
                    <span>·</span>
                    <span>FA {row.faCups}</span>
                    <span>·</span>
                    <span>CL {row.championsLeagues}</span>
                    <span>·</span>
                    <span>EL {row.europaLeagues}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <MedalIcon tier="gold" size={12} />
                      {row.motmGolds}
                    </span>
                  </div>
                  {row.entries.length > 0 && (
                    <div className="pl-7 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {row.entries.map((e) => `${e.competition} (${e.seasonLabel})`).join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0F1728] text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3.5 pl-5 pr-3 w-12">#</th>
                  <th className="py-3.5 px-3">Manager</th>
                  <th className="py-3.5 px-3 text-right">League</th>
                  <th className="py-3.5 px-3 text-right">League Cup</th>
                  <th className="py-3.5 px-3 text-right">FA Cup</th>
                  <th className="py-3.5 px-3 text-right">Champions Lge</th>
                  <th className="py-3.5 px-3 text-right">Europa Lge</th>
                  <th className="py-3.5 px-3 text-right">Total Silverware</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">MoTM Golds</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60 font-mono-num text-sm">
                {trophyCabinet.map((row, idx) => {
                  const isPinned = pinnedManager === row.name;
                  return (
                    <tr
                      key={row.name}
                      className={
                        isPinned
                          ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }
                    >
                      <td className="py-3.5 pl-5 pr-3 text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3 font-sans">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {row.name}
                        </div>
                        {row.entries.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {row.entries
                              .map((e) => `${e.competition} (${e.seasonLabel})`)
                              .join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-semibold text-slate-900 dark:text-white">
                        {row.leagueTitles || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {row.leagueCups || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {row.faCups || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {row.championsLeagues || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {row.europaLeagues || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-amber-600 dark:text-amber-400">
                        {row.totalTrophies > 0 ? (
                          <span className="inline-flex items-center justify-end gap-1">
                            <Trophy className="w-3.5 h-3.5" />
                            {row.totalTrophies}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600 font-normal">0</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right text-slate-700 dark:text-slate-200">
                        <span className="inline-flex items-center justify-end gap-1">
                          <MedalIcon tier="gold" size={14} />
                          {row.motmGolds}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 1: Head-to-Head Manager Comparison */}
      {activeTab === 'h2h' && h2hData && (
        <section className="space-y-4">
          {/* Picker Bar */}
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 shadow-xs dark:shadow-none flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1">
              <select
                value={h2hA}
                aria-label="First manager"
                onChange={(e) => {
                  const val = e.target.value;
                  setH2hA(val);
                  if (val === h2hB) {
                    setH2hB(allManagerNames.find((n) => n !== val) ?? '');
                  }
                  setH2hSeasonFilter('all');
                }}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-emerald-700 dark:text-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                {allManagerNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleSwapH2h}
                aria-label="Swap managers"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#152036] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>

              <select
                value={h2hB}
                aria-label="Second manager"
                onChange={(e) => {
                  const val = e.target.value;
                  setH2hB(val);
                  if (val === h2hA) {
                    setH2hA(allManagerNames.find((n) => n !== val) ?? '');
                  }
                  setH2hSeasonFilter('all');
                }}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-sky-700 dark:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                {allManagerNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={h2hSeasonFilter}
              aria-label="Filter comparison by season"
              onChange={(e) => setH2hSeasonFilter(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 md:w-48"
            >
              <option value="all">All Seasons ({allSharedSeasonsForPair.length} shared)</option>
              {allSharedSeasonsForPair.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.config.shortLabel} — {s.config.title}
                </option>
              ))}
            </select>
          </div>

          {/* Head-to-Head Scoreboard */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Weekly GW H2H */}
            <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 shadow-xs dark:shadow-none space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Gameweek Head-to-Head
                </span>
                <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                  {h2hData.totalGwsCompared} GWs compared
                </span>
              </div>
              <div className="grid grid-cols-3 items-center text-center">
                <div>
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                    {h2hData.managerA.name}
                  </div>
                  <div className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {h2hData.gwWinsA}
                  </div>
                  <div className="text-[11px] text-slate-500">wins</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Draws</div>
                  <div className="font-mono-num text-xl font-bold text-slate-500 dark:text-slate-400 mt-1">
                    {h2hData.gwDraws}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 truncate">
                    {h2hData.managerB.name}
                  </div>
                  <div className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {h2hData.gwWinsB}
                  </div>
                  <div className="text-[11px] text-slate-500">wins</div>
                </div>
              </div>
              {h2hData.totalGwsCompared > 0 && (
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                  <div
                    className="h-full bg-emerald-500 dark:bg-emerald-400"
                    style={{
                      width: `${(h2hData.gwWinsA / h2hData.totalGwsCompared) * 100}%`,
                    }}
                  />
                  <div
                    className="h-full bg-slate-400 dark:bg-slate-600"
                    style={{
                      width: `${(h2hData.gwDraws / h2hData.totalGwsCompared) * 100}%`,
                    }}
                  />
                  <div
                    className="h-full bg-sky-500 dark:bg-sky-400"
                    style={{
                      width: `${(h2hData.gwWinsB / h2hData.totalGwsCompared) * 100}%`,
                    }}
                  />
                </div>
              )}
            </div>

            {/* Season Finish H2H */}
            <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 shadow-xs dark:shadow-none space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Finished Higher in League
                </span>
                <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                  {h2hData.sharedSeasons.length} shared{' '}
                  {h2hData.sharedSeasons.length === 1 ? 'season' : 'seasons'}
                </span>
              </div>
              <div className="grid grid-cols-2 items-center text-center">
                <div>
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                    {h2hData.managerA.name}
                  </div>
                  <div className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {h2hData.seasonsAboveA}
                  </div>
                  <div className="text-[11px] text-slate-500">seasons ahead</div>
                </div>
                <div className="border-l border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold text-sky-700 dark:text-sky-400 truncate">
                    {h2hData.managerB.name}
                  </div>
                  <div className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {h2hData.seasonsAboveB}
                  </div>
                  <div className="text-[11px] text-slate-500">seasons ahead</div>
                </div>
              </div>
            </div>
          </div>

          {/* Side-by-Side Key Metrics */}
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            <div className="px-4 py-3 bg-slate-100/90 dark:bg-[#0F1728] border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 text-xs font-semibold">
              <span className="text-emerald-700 dark:text-emerald-400 truncate">
                {h2hData.managerA.name}
              </span>
              <span className="text-center text-slate-500 dark:text-slate-400">Stat</span>
              <span className="text-right text-sky-700 dark:text-sky-400 truncate">
                {h2hData.managerB.name}
              </span>
            </div>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60 text-sm">
              {[
                {
                  label: 'Total Points',
                  a: h2hData.managerA.totalPoints.toLocaleString(),
                  b: h2hData.managerB.totalPoints.toLocaleString(),
                  win:
                    h2hData.managerA.totalPoints > h2hData.managerB.totalPoints
                      ? 'a'
                      : h2hData.managerB.totalPoints > h2hData.managerA.totalPoints
                      ? 'b'
                      : null,
                },
                {
                  label: 'Average / GW',
                  a: h2hData.managerA.avgGw !== null ? h2hData.managerA.avgGw.toFixed(2) : '—',
                  b: h2hData.managerB.avgGw !== null ? h2hData.managerB.avgGw.toFixed(2) : '—',
                  win:
                    (h2hData.managerA.avgGw ?? -1) > (h2hData.managerB.avgGw ?? -1)
                      ? 'a'
                      : (h2hData.managerB.avgGw ?? -1) > (h2hData.managerA.avgGw ?? -1)
                      ? 'b'
                      : null,
                },
                {
                  label: 'Best GW',
                  a: h2hData.managerA.bestGw
                    ? `${h2hData.managerA.bestGw.score} (${h2hData.managerA.bestGw.season})`
                    : '—',
                  b: h2hData.managerB.bestGw
                    ? `${h2hData.managerB.bestGw.score} (${h2hData.managerB.bestGw.season})`
                    : '—',
                  win:
                    (h2hData.managerA.bestGw?.score ?? -1) >
                    (h2hData.managerB.bestGw?.score ?? -1)
                      ? 'a'
                      : (h2hData.managerB.bestGw?.score ?? -1) >
                        (h2hData.managerA.bestGw?.score ?? -1)
                      ? 'b'
                      : null,
                },
                {
                  label: 'Lowest GW',
                  a: h2hData.managerA.worstGw
                    ? `${h2hData.managerA.worstGw.score} (${h2hData.managerA.worstGw.season})`
                    : '—',
                  b: h2hData.managerB.worstGw
                    ? `${h2hData.managerB.worstGw.score} (${h2hData.managerB.worstGw.season})`
                    : '—',
                  win:
                    h2hData.managerA.worstGw && h2hData.managerB.worstGw
                      ? h2hData.managerA.worstGw.score > h2hData.managerB.worstGw.score
                        ? 'a'
                        : h2hData.managerB.worstGw.score > h2hData.managerA.worstGw.score
                        ? 'b'
                        : null
                      : null,
                },
                {
                  label: 'GW Highs (▲)',
                  a: String(h2hData.managerA.gwHighs),
                  b: String(h2hData.managerB.gwHighs),
                  win:
                    h2hData.managerA.gwHighs > h2hData.managerB.gwHighs
                      ? 'a'
                      : h2hData.managerB.gwHighs > h2hData.managerA.gwHighs
                      ? 'b'
                      : null,
                },
                {
                  label: 'MoTM Golds',
                  a: String(h2hData.managerA.golds),
                  b: String(h2hData.managerB.golds),
                  win:
                    h2hData.managerA.golds > h2hData.managerB.golds
                      ? 'a'
                      : h2hData.managerB.golds > h2hData.managerA.golds
                      ? 'b'
                      : null,
                },
                {
                  label: 'Career Trophies',
                  a: String(h2hData.managerA.trophies),
                  b: String(h2hData.managerB.trophies),
                  win:
                    h2hData.managerA.trophies > h2hData.managerB.trophies
                      ? 'a'
                      : h2hData.managerB.trophies > h2hData.managerA.trophies
                      ? 'b'
                      : null,
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="px-4 py-3 grid grid-cols-3 items-center font-mono-num"
                >
                  <span
                    className={
                      metric.win === 'a'
                        ? 'font-bold text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }
                  >
                    {metric.a}
                  </span>
                  <span className="font-sans text-xs text-center text-slate-500 dark:text-slate-400">
                    {metric.label}
                  </span>
                  <span
                    className={`text-right ${
                      metric.win === 'b'
                        ? 'font-bold text-sky-700 dark:text-sky-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {metric.b}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Season-by-Season Shared History */}
          {h2hData.sharedSeasons.length > 0 && (
            <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
              <div className="px-4 py-3 bg-slate-100/90 dark:bg-[#0F1728] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
                Season-by-Season Matchup
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                {h2hData.sharedSeasons.map((s) => (
                  <div
                    key={s.seasonId}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <span className="font-mono-num font-bold text-slate-800 dark:text-slate-200 w-14">
                      {s.shortLabel}
                    </span>
                    <div className="flex items-center gap-3 font-mono-num flex-1 justify-center">
                      <span
                        className={
                          s.rankA < s.rankB
                            ? 'font-bold text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {ordinal(s.rankA)} ({s.ptsA})
                      </span>
                      <span className="text-slate-400">vs</span>
                      <span
                        className={
                          s.rankB < s.rankA
                            ? 'font-bold text-sky-700 dark:text-sky-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {ordinal(s.rankB)} ({s.ptsB})
                      </span>
                    </div>
                    <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      {s.hasGwData ? `GWs: ${s.gwWinsA}-${s.gwDraws}-${s.gwWinsB}` : 'Monthly only'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Live Season Cutoff Notice for Archive Tabs */}
      {(activeTab === 'avgFinish' || activeTab === 'aggregates' || activeTab === 'singleSeason') && (
        <div className="px-4 py-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 shadow-xs dark:shadow-none">
          <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Archive stats include all completed seasons up to and including 25/26. Live seasons will
            be merged in once finished.
          </span>
        </div>
      )}

      {/* TAB 2: Average Finishing Position */}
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

      {/* TAB 3: All-Time Aggregate Records */}
      {activeTab === 'aggregates' && (
        <section className="space-y-4">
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

      {/* TAB 4: Single Season Records */}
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
