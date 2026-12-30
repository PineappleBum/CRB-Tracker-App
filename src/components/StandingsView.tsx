import { useMemo, useState } from 'react';
import { AlertTriangle, Award, ChevronRight, Pin, Plus, Trophy } from 'lucide-react';
import { CupCompetition, CupSide } from '../data/seasonsData';
import { SyncedFplDraftData } from '../types/draftAnalytics';
import {
  ComputedSeason,
  ManagerSeasonStats,
  formatScoreUpdateTime,
} from '../utils/calculations';
import { DraftWaiversView } from './DraftWaiversView';
import { MedalIcon, MotmCounts } from './MedalIcons';
import { PositionChart } from './PositionChart';
import { SeasonRecapModal } from './SeasonRecapModal';

type SortKey = 'rank' | 'form' | 'motm';
type StandingsSubView = 'table' | 'draft';

interface StandingsViewProps {
  season: ComputedSeason;
  seasonCups?: Record<string, CupCompetition>;
  pinnedManager: string | null;
  isAdmin: boolean;
  lastScoreUpdatedAt?: number | null;
  draftData?: SyncedFplDraftData | null;
  onSelectManager: (manager: ManagerSeasonStats) => void;
  onGoToGameweeks: () => void;
  onGoToCups?: () => void;
  onOpenScoreEntry?: () => void;
  hasCups: boolean;
}

function formatDiff(val: number | null): { text: string; className: string } {
  if (val === null) return { text: '—', className: 'text-slate-400 dark:text-slate-500' };
  if (val > 0) return { text: `+${val}`, className: 'text-emerald-700 dark:text-emerald-400' };
  if (val < 0) return { text: `${val}`, className: 'text-rose-600 dark:text-rose-400' };
  return { text: '0', className: 'text-slate-500 dark:text-slate-400' };
}

function getFormBarColor(tier: ManagerSeasonStats['formTier']): string {
  switch (tier) {
    case 'elite':
      return 'bg-emerald-500 dark:bg-emerald-400';
    case 'good':
      return 'bg-lime-500 dark:bg-lime-400';
    case 'mid':
      return 'bg-amber-500 dark:bg-amber-400';
    case 'poor':
      return 'bg-orange-500 dark:bg-orange-400';
    case 'cold':
      return 'bg-rose-500 dark:bg-rose-400';
    default:
      return 'bg-slate-400 dark:bg-slate-600';
  }
}

function getSideAggregate(side: CupSide): number | null {
  if (!side.legs || side.legs.length === 0 || side.legs.includes(null)) return null;
  return side.legs.reduce<number>((sum, leg) => sum + (leg ?? 0), 0);
}

function RankDeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) return null;
  if (delta > 0) {
    return (
      <span
        className="font-mono-num text-[10px] font-bold text-emerald-600 dark:text-emerald-400 leading-none"
        title={`Up ${delta} from last GW`}
      >
        ▲{delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span
        className="font-mono-num text-[10px] font-bold text-rose-600 dark:text-rose-400 leading-none"
        title={`Down ${Math.abs(delta)} from last GW`}
      >
        ▼{Math.abs(delta)}
      </span>
    );
  }
  return (
    <span
      className="font-mono-num text-[10px] text-slate-400 dark:text-slate-600 leading-none"
      title="No rank change"
    >
      –
    </span>
  );
}

export function StandingsView({
  season,
  seasonCups,
  pinnedManager,
  isAdmin,
  lastScoreUpdatedAt = null,
  draftData = null,
  onSelectManager,
  onGoToGameweeks,
  onGoToCups,
  onOpenScoreEntry,
  hasCups,
}: StandingsViewProps) {
  const isLive = season.id === '2627' || Boolean(season.config.isCustom);
  const formattedUpdate = useMemo(
    () => (isLive ? formatScoreUpdateTime(lastScoreUpdatedAt) : null),
    [isLive, lastScoreUpdatedAt]
  );
  const [sortBy, setSortBy] = useState<SortKey>('rank');
  const [subView, setSubView] = useState<StandingsSubView>('table');
  const [recapOpen, setRecapOpen] = useState(false);
  const effectiveSubView: StandingsSubView = draftData ? subView : 'table';
  const canShowSeasonRecap = season.playedGws > 0 || season.config.type === 'monthly';
  const isSeasonComplete = season.config.type === 'monthly' || season.playedGws >= season.totalGws;

  // Reset form sort if switching away from 26/27
  const effectiveSort: SortKey = !isLive && sortBy === 'form' ? 'rank' : sortBy;

  const sortedManagers = useMemo(() => {
    const list = [...season.managers];
    list.sort((a, b) => {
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

  const fullMonthNames: Record<string, string> = {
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

  const latestCompletedMotm = useMemo(() => {
    if (!isLive) return null;
    const completedMonths = season.months.filter(
      (m) => m.hasData && m.endGw !== null && m.endGw <= season.playedGws
    );
    const latest = completedMonths[completedMonths.length - 1];
    if (!latest) return null;
    const winners = latest.scores.filter((s) => s.medal === 'gold' && s.value !== null);
    if (winners.length === 0) return null;
    return {
      monthName: fullMonthNames[latest.monthName] || latest.monthName,
      startGw: latest.startGw,
      endGw: latest.endGw,
      managers: winners.map((w) => w.name),
      score: winners[0].value!,
    };
  }, [season.months, season.playedGws, isLive]);

  const currentInProgressMotm = useMemo(() => {
    if (!isLive || season.playedGws === 0) return null;
    const inProgress = season.months.find(
      (m) =>
        m.hasData &&
        m.startGw !== null &&
        m.endGw !== null &&
        season.playedGws >= m.startGw &&
        season.playedGws < m.endGw
    );
    if (!inProgress) return null;
    const leaders = inProgress.scores.filter((s) => s.medal === 'gold' && s.value !== null);
    if (leaders.length === 0) return null;
    return {
      monthName: inProgress.monthName,
      fullMonthName: fullMonthNames[inProgress.monthName] || inProgress.monthName,
      managers: leaders.map((l) => l.name),
      score: leaders[0].value!,
      gwsLeft: (inProgress.endGw ?? season.playedGws) - season.playedGws,
    };
  }, [season.months, season.playedGws, isLive]);

  const cupWinners = useMemo(() => {
    if (!seasonCups) return null;
    const resolveManagerName = (side: CupSide): string => {
      if (side.team) {
        const cleanTeam = side.team.replace(/[\u2018\u2019]/g, "'").toLowerCase();
        const matched = season.managers.find(
          (m) => m.teamName && m.teamName.replace(/[\u2018\u2019]/g, "'").toLowerCase() === cleanTeam
        );
        if (matched) return matched.name;
      }
      return side.mgr ?? side.team ?? 'TBD';
    };

    return Object.entries(seasonCups).map(([cupName, comp]) => {
      const rounds = comp.rounds ?? [];
      if (rounds.length === 0) {
        return { name: cupName, winner: 'TBD', decided: false };
      }
      const finalRound = rounds[rounds.length - 1];
      const finalTie = finalRound.ties[0];
      if (!finalTie) {
        return { name: cupName, winner: 'TBD', decided: false };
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
        return { name: cupName, winner: 'TBD', decided: false };
      }
      return {
        name: cupName,
        winner: resolveManagerName(winningSide),
        decided: true,
      };
    });
  }, [seasonCups, season.managers]);

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: 'rank', label: 'Table' },
    ...(isLive ? [{ key: 'form' as SortKey, label: 'Form' }] : []),
    { key: 'motm', label: 'MoTM' },
  ];

  const hasMotmCard = isLive && Boolean(latestCompletedMotm || currentInProgressMotm);
  const hasSixCards = isLive && hasMotmCard && Boolean(cupWinners);

  return (
    <div className="space-y-5">
      {/* Season Hero Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wide text-slate-900 dark:text-white leading-none text-balance">
            {season.config.title}
          </h1>
          <div className="mt-2 flex items-center flex-wrap gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            <span>{season.config.managers.length} managers</span>
            <span aria-hidden="true">·</span>
            {!isSeasonComplete ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                Live after GW {season.playedGws} of {season.totalGws}
              </span>
            ) : season.config.type === 'monthly' ? (
              <span>Monthly totals · Completed</span>
            ) : (
              <span>{season.totalGws} gameweeks · Completed</span>
            )}
            {formattedUpdate && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className="text-slate-500 dark:text-slate-400"
                  title={`Last score update: ${formattedUpdate.full}`}
                >
                  Updated {formattedUpdate.short}
                </span>
              </>
            )}
            {pinnedManager && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-800 dark:text-slate-300 font-medium">
                  Pinned: {pinnedManager}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {isLive && isAdmin && onOpenScoreEntry && (
            <button
              type="button"
              onClick={onOpenScoreEntry}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Add GW {Math.min(38, season.playedGws + 1)}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoToGameweeks}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-white dark:bg-[#152036] border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            {season.config.type === 'full' ? `GW ${season.playedGws} Scores` : 'Monthly Breakdown'}
          </button>
          {hasCups && onGoToCups && (
            <button
              type="button"
              onClick={onGoToCups}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-white dark:bg-[#152036] border border-slate-200 dark:border-slate-800 text-sm font-medium text-amber-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              Cup Brackets
            </button>
          )}
          {canShowSeasonRecap && (
            <button
              type="button"
              onClick={() => setRecapOpen(true)}
              className={`min-h-[44px] px-4 py-2 rounded-lg border text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                isSeasonComplete
                  ? 'bg-amber-500/15 dark:bg-amber-500/15 border-amber-400/50 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
                  : 'bg-white dark:bg-[#152036] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Season Recap</span>
            </button>
          )}
        </div>
      </section>

      {draftData && (
        <div
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800"
          role="tablist"
          aria-label="Standings view"
        >
          {(
            [
              { id: 'table', label: 'League Table' },
              { id: 'draft', label: 'Draft & Waivers' },
            ] as { id: StandingsSubView; label: string }[]
          ).map((t) => {
            const active = effectiveSubView === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubView(t.id)}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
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
      )}

      {effectiveSubView === 'draft' && draftData ? (
        <DraftWaiversView
          season={season}
          draftData={draftData}
          pinnedManager={pinnedManager}
          onSelectManager={onSelectManager}
        />
      ) : (
        <>

      {/* COVID Notice for 19/20 */}
      {season.config.isCovid && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            Monthly data stops after February due to the COVID-19 pause. Final totals and league
            positions shown below are official.
          </span>
        </div>
      )}

      {/* Compact Symmetrical KPI Summary Strip */}
      <section
        className={`grid grid-cols-2 gap-2.5 ${
          hasSixCards ? 'md:grid-cols-3' : 'lg:grid-cols-4'
        }`}
      >
        {/* 1. Current Leader / Winner */}
        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {isSeasonComplete ? 'Winner' : 'Current Leader'}
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
              {leader?.name ?? '—'}
            </span>
            <span className="font-mono-num text-base font-bold text-amber-600 dark:text-amber-400 shrink-0">
              {leader?.totalPoints ?? '—'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
            {leader?.avgGw ? `Avg ${leader.avgGw.toFixed(2)} / GW` : 'Official total'}
          </div>
        </div>

        {/* 2. Hottest Form (Live) or Most MoTM (Archive) */}
        {isLive && bestFormMgr ? (
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Hottest Form (Last 4)
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                {bestFormMgr.name}
              </span>
              <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                {bestFormMgr.formTotal}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
              GW {season.last4Gws[0]}–{season.last4Gws[season.last4Gws.length - 1]}
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Most MoTM
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                {mostGoldsMgr?.name ?? '—'}
              </span>
              <span className="font-mono-num text-base font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 shrink-0">
                <MedalIcon tier="gold" size={14} />
                <span>{mostGoldsMgr?.golds ?? 0}</span>
              </span>
            </div>
            <div className="mt-1">
              <MotmCounts
                golds={mostGoldsMgr?.golds ?? 0}
                silvers={mostGoldsMgr?.silvers ?? 0}
                bronzes={mostGoldsMgr?.bronzes ?? 0}
                size={12}
                compact
              />
            </div>
          </div>
        )}

        {/* 3. Latest MoTM + This Month's Live Leader (Live only) */}
        {hasMotmCard && (
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none">
            {latestCompletedMotm ? (
              <>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Latest MoTM · {latestCompletedMotm.monthName}
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                    {latestCompletedMotm.managers.join(', ')}
                  </span>
                  <span className="font-mono-num text-base font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 shrink-0">
                    <MedalIcon tier="gold" size={14} />
                    <span>{latestCompletedMotm.score}</span>
                  </span>
                </div>
                {currentInProgressMotm ? (
                  <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 dark:border-slate-800/80 flex items-baseline justify-between gap-1.5 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {currentInProgressMotm.monthName} Leader:{' '}
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {currentInProgressMotm.managers.join(', ')}
                      </span>
                    </span>
                    <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {currentInProgressMotm.score}
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                    GW {latestCompletedMotm.startGw}–{latestCompletedMotm.endGw}
                  </div>
                )}
              </>
            ) : (
              currentInProgressMotm && (
                <>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    This Month&apos;s MoTM · {currentInProgressMotm.fullMonthName}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                      {currentInProgressMotm.managers.join(', ')}
                    </span>
                    <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {currentInProgressMotm.score}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                    {currentInProgressMotm.gwsLeft}{' '}
                    {currentInProgressMotm.gwsLeft === 1 ? 'GW' : 'GWs'} left
                  </div>
                </>
              )
            )}
          </div>
        )}

        {/* 4. Season Best GW / Highest Month */}
        {season.seasonGwHigh ? (
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Season Best GW
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                {season.seasonGwHigh.managers.join(', ')}
              </span>
              <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                {season.seasonGwHigh.score}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
              Gameweek {season.seasonGwHigh.gw}
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Highest Month
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                {season.seasonMonthHigh?.managers.join(', ') ?? '—'}
              </span>
              <span className="font-mono-num text-base font-bold text-amber-700 dark:text-amber-300 shrink-0">
                {season.seasonMonthHigh?.score ?? '—'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {season.seasonMonthHigh?.monthName ?? '—'}
            </div>
          </div>
        )}

        {/* 5. Season Lowest GW / Lowest Month */}
        {season.seasonGwLow ? (
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Season Lowest GW
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                {season.seasonGwLow.managers.join(', ')}
              </span>
              <span className="font-mono-num text-base font-bold text-rose-600 dark:text-rose-400 shrink-0">
                {season.seasonGwLow.score}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
              Gameweek {season.seasonGwLow.gw}
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Lowest Month
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                {season.seasonMonthLow?.managers.join(', ') ?? '—'}
              </span>
              <span className="font-mono-num text-base font-bold text-rose-600 dark:text-rose-400 shrink-0">
                {season.seasonMonthLow?.score ?? '—'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {season.seasonMonthLow?.monthName ?? '—'}
            </div>
          </div>
        )}

        {/* 6. Cup Winners (26/27 & any season with cups) */}
        {isLive && cupWinners && (
          <button
            type="button"
            onClick={() => onGoToCups?.()}
            className="text-left bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 hover:border-amber-400/70 dark:hover:border-amber-400/40 rounded-xl p-3 flex flex-col justify-between shadow-xs dark:shadow-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                Cup Winners
              </span>
              <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>
            <div className="mt-1.5 space-y-1">
              {cupWinners.map((cup) => (
                <div
                  key={cup.name}
                  className="flex items-baseline justify-between gap-1.5 text-[11px] leading-tight"
                >
                  <span
                    className="text-slate-600 dark:text-slate-400 truncate"
                    title={cup.name}
                  >
                    {cup.name}
                  </span>
                  <span
                    className={`font-semibold shrink-0 ${
                      cup.decided
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-400 dark:text-slate-500 font-mono-num'
                    }`}
                  >
                    {cup.winner}
                  </span>
                </div>
              ))}
            </div>
          </button>
        )}
      </section>

      {/* Standings Section */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
              League Standings
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Tap any manager for gameweek chart, monthly totals, and pace breakdown
            </p>
          </div>

          {/* Interactive Sort Segmented Control */}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 self-start sm:self-auto"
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
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile & Tablet Touch List (< lg) */}
        <div className="lg:hidden bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl divide-y divide-slate-200/80 dark:divide-slate-800/70 overflow-hidden shadow-xs dark:shadow-none">
          {sortedManagers.map((mgr) => {
            const isPinned = pinnedManager === mgr.name;
            const diffLast = formatDiff(mgr.vsLastSeasonDiff);
            const rankColor =
              mgr.rank === 1
                ? 'text-amber-600 dark:text-amber-400'
                : mgr.rank === 2
                ? 'text-slate-600 dark:text-slate-200'
                : mgr.rank === 3
                ? 'text-orange-600 dark:text-orange-400'
                : 'text-slate-500 dark:text-slate-400';

            return (
              <button
                key={mgr.colIndex}
                type="button"
                onClick={() => onSelectManager(mgr)}
                className={`w-full min-h-[76px] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors active:bg-slate-100 dark:active:bg-slate-800/60 focus-visible:outline-none focus-visible:bg-slate-100 dark:focus-visible:bg-slate-800/60 ${
                  isPinned
                    ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                }`}
              >
                {/* Rank + Movement + Manager Info */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-7 flex flex-col items-center justify-center shrink-0 gap-0.5">
                    <span className={`font-mono-num text-lg font-bold leading-none ${rankColor}`}>
                      {mgr.rank}
                    </span>
                    <RankDeltaBadge delta={mgr.rankDelta} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
                        {mgr.name}
                      </span>
                      {isPinned && (
                        <Pin
                          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                          aria-label="Pinned"
                        />
                      )}
                    </div>
                    {mgr.teamName && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {mgr.teamName}
                      </div>
                    )}
                    <div className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400 font-mono-num">
                      <span>Avg {mgr.avgGw !== null ? mgr.avgGw.toFixed(1) : '—'}</span>
                      {season.config.type === 'full' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            <span className="text-emerald-700 dark:text-emerald-400">
                              ▲{mgr.gwHighs}
                            </span>{' '}
                            <span className="text-rose-600 dark:text-rose-400">
                              ▼{mgr.gwLows}
                            </span>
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
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                            Form{' '}
                            <span className="font-mono-num text-slate-800 dark:text-slate-200 font-semibold">
                              {mgr.formTotal}
                            </span>
                          </span>
                          <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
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
                    <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-white leading-none">
                      {mgr.totalPoints}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">pts</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Desktop Full-Width League Table (>= lg) */}
        <div className="hidden lg:block bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0F1728] text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3.5 pl-5 pr-3 w-20">Pos</th>
                <th className="py-3.5 px-3">Manager</th>
                <th className="py-3.5 px-3 text-right">Total</th>
                <th className="py-3.5 px-3 text-right">Avg / GW</th>
                {isLive && <th className="py-3.5 px-4 w-44">Form (Last 4)</th>}
                {season.id === '2627' && (
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">
                    vs 25/26 (GW {season.playedGws})
                  </th>
                )}
                {season.id === '2627' && (
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">vs Champ (Ali)</th>
                )}
                {season.config.type === 'full' && (
                  <th className="py-3.5 px-3 text-right">GW ▲ / ▼</th>
                )}
                <th className="py-3.5 px-3 text-right">MoTM</th>
                <th className="py-3.5 pl-2 pr-5 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
              {sortedManagers.map((mgr) => {
                const isPinned = pinnedManager === mgr.name;
                const diffLast = formatDiff(mgr.vsLastSeasonDiff);
                const diffChamp = formatDiff(mgr.vsChampDiff);
                const rankColor =
                  mgr.rank === 1
                    ? 'text-amber-600 dark:text-amber-400'
                    : mgr.rank === 2
                    ? 'text-slate-600 dark:text-slate-200'
                    : mgr.rank === 3
                    ? 'text-orange-600 dark:text-orange-400'
                    : 'text-slate-500 dark:text-slate-400';

                return (
                  <tr
                    key={mgr.colIndex}
                    onClick={() => onSelectManager(mgr)}
                    className={`cursor-pointer transition-colors ${
                      isPinned
                        ? 'bg-emerald-50 hover:bg-emerald-100/70 dark:bg-emerald-500/[0.08] dark:hover:bg-emerald-500/[0.12]'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-4 pl-5 pr-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span className={`font-mono-num text-base font-bold ${rankColor}`}>
                          {mgr.rank}
                        </span>
                        <RankDeltaBadge delta={mgr.rankDelta} />
                      </div>
                    </td>
                    <td className="py-4 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white text-sm">
                          {mgr.name}
                        </span>
                        {isPinned && (
                          <Pin
                            className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                            aria-label="Pinned"
                          />
                        )}
                      </div>
                      {mgr.teamName && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {mgr.teamName}
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-3 text-right font-mono-num text-base font-bold text-slate-900 dark:text-white">
                      {mgr.totalPoints}
                    </td>
                    <td className="py-4 px-3 text-right font-mono-num text-sm text-slate-700 dark:text-slate-300">
                      {mgr.avgGw !== null ? mgr.avgGw.toFixed(2) : '—'}
                    </td>
                    {isLive && (
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono-num text-sm font-semibold text-slate-800 dark:text-slate-200 w-9">
                            {mgr.formTotal ?? '—'}
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${getFormBarColor(mgr.formTier)}`}
                              style={{ width: `${mgr.formPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    )}
                    {season.id === '2627' && (
                      <td
                        className={`py-4 px-3 text-right font-mono-num text-sm font-semibold ${diffLast.className}`}
                      >
                        {diffLast.text}
                      </td>
                    )}
                    {season.id === '2627' && (
                      <td
                        className={`py-4 px-3 text-right font-mono-num text-sm font-semibold ${diffChamp.className}`}
                      >
                        {diffChamp.text}
                      </td>
                    )}
                    {season.config.type === 'full' && (
                      <td className="py-4 px-3 text-right font-mono-num text-sm whitespace-nowrap">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          ▲{mgr.gwHighs}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600 mx-1.5">/</span>
                        <span className="text-rose-600 dark:text-rose-400">▼{mgr.gwLows}</span>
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
                      <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 inline-block" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* League Position Progression Chart */}
      <PositionChart season={season} pinnedManager={pinnedManager} />
        </>
      )}

      {recapOpen && (
        <SeasonRecapModal
          season={season}
          seasonCups={seasonCups}
          draftData={draftData}
          onClose={() => setRecapOpen(false)}
        />
      )}
    </div>
  );
}
