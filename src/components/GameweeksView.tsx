import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Pencil,
  Pin,
  Plus,
} from 'lucide-react';
import { CupCompetition } from '../data/seasonsData';
import { PlayerPosition, SyncedFplDraftData } from '../types/draftAnalytics';
import {
  ComputedSeason,
  GwTopPlayerEntry,
  ManagerSeasonStats,
  buildGwRecapHtml,
  buildGwRecapText,
  formatScoreUpdateTime,
} from '../utils/calculations';
import { ChampionsLeagueRecord, computeChampionsLeague } from '../utils/championsLeague';
import { buildGwCupRecapLines } from '../utils/cupBrackets';
import { MedalIcon, MotmCounts } from './MedalIcons';
import { SeasonRecapModal } from './SeasonRecapModal';

type SubMode = 'gw' | 'months' | 'matrix';

const POS_BADGE: Record<PlayerPosition, string> = {
  GKP: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  DEF: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35',
  MID: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  FWD: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
};

interface GameweeksViewProps {
  season: ComputedSeason;
  seasonCups?: Record<string, CupCompetition>;
  championsLeagueRecord?: ChampionsLeagueRecord | null;
  pinnedManager: string | null;
  isAdmin: boolean;
  lastScoreUpdatedAt?: number | null;
  draftData?: SyncedFplDraftData | null;
  onSelectManager: (manager: ManagerSeasonStats) => void;
  onEditGw?: (gw: number) => void;
}

function formatDiff(val: number | null): { text: string; className: string } {
  if (val === null) return { text: '—', className: 'text-slate-400 dark:text-slate-500' };
  if (val > 0)
    return { text: `+${val}`, className: 'text-emerald-700 dark:text-emerald-400 font-semibold' };
  if (val < 0)
    return { text: `${val}`, className: 'text-rose-600 dark:text-rose-400 font-semibold' };
  return { text: '0', className: 'text-slate-500 dark:text-slate-400' };
}

export function GameweeksView({
  season,
  seasonCups,
  championsLeagueRecord = null,
  pinnedManager,
  isAdmin,
  lastScoreUpdatedAt = null,
  draftData = null,
  onSelectManager,
  onEditGw,
}: GameweeksViewProps) {
  const isFull = season.config.type === 'full';
  const playedGws = useMemo(
    () => season.gameweeks.filter((g) => g.played),
    [season.gameweeks]
  );

  const isEditableSeason = season.id === '2627' || Boolean(season.config.isCustom);
  const [subMode, setSubMode] = useState<SubMode>(isFull ? 'gw' : 'months');
  const [selectedGw, setSelectedGw] = useState<number>(
    playedGws.length ? playedGws[playedGws.length - 1].gw : 1
  );
  const [expandedMonthIdx, setExpandedMonthIdx] = useState<number | null>(null);
  const [expandedLineupCol, setExpandedLineupCol] = useState<number | null>(null);
  const [highlightCol, setHighlightCol] = useState<number | null>(null);
  const [copiedRecap, setCopiedRecap] = useState(false);
  const [seasonRecapOpen, setSeasonRecapOpen] = useState(false);

  const scrollerRef = useRef<HTMLDivElement>(null);

  // Sync defaults when season switches
  useEffect(() => {
    if (!isFull && subMode === 'gw') {
      setSubMode('months');
    }
    const lastPlayed = playedGws.length ? playedGws[playedGws.length - 1].gw : 1;
    setSelectedGw(lastPlayed);
    setExpandedMonthIdx(null);
    setExpandedLineupCol(null);
    setHighlightCol(null);
    setCopiedRecap(false);
    setSeasonRecapOpen(false);
  }, [season.id, isFull, playedGws]);

  useEffect(() => {
    setExpandedLineupCol(null);
  }, [selectedGw]);

  const handleCopyRecap = async (gw: number) => {
    const gwLineups = draftData?.gwBreakdowns[gw];
    const gwBench = gwLineups?.map((b) =>
      typeof b?.benchPoints === 'number' ? b.benchPoints : null
    );
    const playersMap = draftData?.players ?? {};
    let gwTopPlayers: GwTopPlayerEntry[] | null = null;
    if (Array.isArray(gwLineups)) {
      let maxPlayerPts = 0;
      const candidates: GwTopPlayerEntry[] = [];
      gwLineups.forEach((lineup, colIndex) => {
        if (!lineup || !Array.isArray(lineup.xi)) return;
        const managerName = season.managers[colIndex]?.name;
        if (!managerName) return;
        for (const [elId, pts] of lineup.xi) {
          if (typeof pts !== 'number' || pts <= 0 || pts < maxPlayerPts) continue;
          const pInfo = playersMap[String(elId)];
          if (!pInfo) continue;
          const playerName = pInfo.fn || pInfo.n;
          if (pts > maxPlayerPts) {
            maxPlayerPts = pts;
            candidates.length = 0;
          }
          candidates.push({ managerName, playerName, points: pts });
        }
      });
      if (candidates.length > 0) {
        gwTopPlayers = candidates;
      }
    }
    const computedCl = championsLeagueRecord
      ? computeChampionsLeague(championsLeagueRecord, season, draftData)
      : null;
    const cupLines = buildGwCupRecapLines(gw, seasonCups, computedCl);
    const plainText = buildGwRecapText(season, gw, undefined, gwBench, cupLines, gwTopPlayers);
    const htmlText = buildGwRecapHtml(season, gw, undefined, gwBench, cupLines, gwTopPlayers);
    let copied = false;

    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([plainText], { type: 'text/plain' }),
            'text/html': new Blob([htmlText], { type: 'text/html' }),
          }),
        ]);
        copied = true;
      } catch {
        // Fall back to plain text clipboard write
      }
    }

    if (!copied) {
      try {
        await navigator.clipboard.writeText(plainText);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = plainText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
        } finally {
          document.body.removeChild(ta);
        }
      }
    }
    setCopiedRecap(true);
    window.setTimeout(() => setCopiedRecap(false), 2500);
  };

  const activeGwData = useMemo(() => {
    return playedGws.find((g) => g.gw === selectedGw) ?? playedGws[playedGws.length - 1];
  }, [playedGws, selectedGw]);

  const activeGwIdx = playedGws.findIndex((g) => g.gw === activeGwData?.gw);

  const sortedGwScores = useMemo(() => {
    if (!activeGwData) return [];
    return [...activeGwData.scores].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  }, [activeGwData]);

  const modeTabs: { id: SubMode; label: string }[] = isFull
    ? [
        { id: 'gw', label: 'Matchdays' },
        { id: 'months', label: 'Months' },
        { id: 'matrix', label: 'Full Matrix' },
      ]
    : [
        { id: 'months', label: 'Months' },
        { id: 'matrix', label: 'Full Matrix' },
      ];

  const activeMonths = useMemo(
    () => season.months.filter((m) => m.hasData),
    [season.months]
  );

  const formattedUpdate = useMemo(
    () => (isEditableSeason ? formatScoreUpdateTime(lastScoreUpdatedAt) : null),
    [isEditableSeason, lastScoreUpdatedAt]
  );

  return (
    <div className="space-y-5">
      {/* Header + Segmented View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
            {isFull ? 'Gameweeks & Months' : 'Monthly Breakdown'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            {season.config.title}
            {isFull ? ` · ${playedGws.length} gameweeks played` : ' · Monthly totals only'}
            {formattedUpdate && (
              <span
                className="text-slate-500 dark:text-slate-400"
                title={`Last score update: ${formattedUpdate.full}`}
              >
                {` · Updated ${formattedUpdate.short}`}
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 self-start sm:self-auto">
          {isEditableSeason && isAdmin && onEditGw && (
            <button
              type="button"
              onClick={() => onEditGw(Math.min(38, season.playedGws + 1))}
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Add GW {Math.min(38, season.playedGws + 1)}</span>
            </button>
          )}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800"
            role="tablist"
            aria-label="Gameweek view mode"
          >
            {modeTabs.map((t) => {
              const active = subMode === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubMode(t.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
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
      </div>

      {/* MODE 1: Touch-First Matchday Card View */}
      {subMode === 'gw' && !activeGwData && (
        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-8 text-center shadow-xs dark:shadow-none">
          <div className="text-base font-semibold text-slate-900 dark:text-white">
            No Gameweeks Recorded Yet
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Scores for {season.config.title} will appear here once Gameweek 1 is entered.
          </p>
          {isEditableSeason && isAdmin && onEditGw && (
            <button
              type="button"
              onClick={() => onEditGw(1)}
              className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-emerald-500 dark:hover:bg-emerald-400 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add GW 1 Scores</span>
            </button>
          )}
        </div>
      )}

      {subMode === 'gw' && activeGwData && (
        <div className="space-y-4">
          {/* Horizontal GW Picker Strip (Latest first for quick mobile access) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activeGwIdx <= 0}
              onClick={() => activeGwIdx > 0 && setSelectedGw(playedGws[activeGwIdx - 1].gw)}
              aria-label="Previous gameweek"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div
              ref={scrollerRef}
              className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
            >
              {[...playedGws].reverse().map((g) => {
                const active = g.gw === activeGwData.gw;
                return (
                  <button
                    key={g.gw}
                    type="button"
                    onClick={() => setSelectedGw(g.gw)}
                    className={`min-h-[44px] px-3.5 rounded-xl font-mono-num text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      active
                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-bold'
                        : 'bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    GW {g.gw}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={activeGwIdx >= playedGws.length - 1}
              onClick={() =>
                activeGwIdx < playedGws.length - 1 && setSelectedGw(playedGws[activeGwIdx + 1].gw)
              }
              aria-label="Next gameweek"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Matchday Scoreboard Card */}
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            {/* Matchday Banner */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0F1728] flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white leading-none">
                  Gameweek {activeGwData.gw}
                </h2>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-1 flex items-center gap-2">
                  <span>{activeGwData.monthName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    Avg {activeGwData.avgScore !== null ? activeGwData.avgScore.toFixed(1) : '—'}
                  </span>
                </div>
              </div>
              <div className="flex items-center flex-wrap gap-2.5 text-xs font-mono-num font-semibold">
                <span className="text-emerald-700 dark:text-emerald-400">
                  High {activeGwData.maxScore}
                </span>
                <span className="text-rose-600 dark:text-rose-400">
                  Low {activeGwData.minScore}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleCopyRecap(activeGwData.gw)}
                    className={`min-h-[36px] px-2.5 rounded-lg border font-sans text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      copiedRecap
                        ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white dark:text-slate-950'
                        : 'bg-white dark:bg-[#152036] border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {copiedRecap ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied Recap</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Recap</span>
                      </>
                    )}
                  </button>
                )}
                {activeGwData.gw === season.totalGws && (
                  <button
                    type="button"
                    onClick={() => setSeasonRecapOpen(true)}
                    className="min-h-[36px] px-2.5 rounded-lg bg-amber-500/15 border border-amber-400/50 dark:border-amber-500/40 font-sans text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 hover:bg-amber-500/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Season Recap</span>
                  </button>
                )}
                {isEditableSeason && isAdmin && onEditGw && (
                  <button
                    type="button"
                    onClick={() => onEditGw(activeGwData.gw)}
                    className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 font-sans text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
              </div>
            </div>

            {/* Ranked Manager Bars */}
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
              {(() => {
                const gwLineups = draftData?.gwBreakdowns[activeGwData.gw] ?? null;
                const playersMap = draftData?.players ?? {};
                const maxBenchGw = gwLineups
                  ? Math.max(0, ...gwLineups.map((l) => l?.benchPoints ?? 0))
                  : 0;

                return sortedGwScores.map((sc, idx) => {
                  const mgr = season.managers[sc.colIndex];
                  const maxVal = activeGwData.maxScore || 1;
                  const pct =
                    sc.value !== null ? Math.max(8, Math.round((sc.value / maxVal) * 100)) : 0;
                  const isPinned = pinnedManager === sc.name;
                  const lineup = gwLineups?.[sc.colIndex] ?? null;
                  const isExpanded = expandedLineupCol === sc.colIndex;

                  // Best starting XI player for this manager in this GW
                  let topPlayer: { name: string; pts: number } | null = null;
                  if (lineup && lineup.xi.length > 0) {
                    const best = [...lineup.xi].sort((a, b) => b[1] - a[1])[0];
                    const pInfo = best ? playersMap[String(best[0])] : null;
                    if (pInfo) {
                      topPlayer = { name: pInfo.n, pts: best[1] };
                    }
                  }
                  const isWorstBench =
                    lineup !== null && maxBenchGw > 0 && lineup.benchPoints === maxBenchGw;

                  return (
                    <div
                      key={sc.colIndex}
                      className={isPinned ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]' : ''}
                    >
                      <div className="px-5 py-3.5 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => mgr && onSelectManager(mgr)}
                          className="flex-1 min-w-0 flex items-center gap-4 text-left hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
                        >
                          <span className="font-mono-num text-sm text-slate-400 dark:text-slate-500 w-5 shrink-0">
                            {idx + 1}
                          </span>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {sc.name}
                                </span>
                                {isPinned && (
                                  <Pin
                                    className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0"
                                    aria-label="Pinned"
                                  />
                                )}
                                {sc.isSeasonHigh && (
                                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                    Season High
                                  </span>
                                )}
                                {sc.isSeasonLow && (
                                  <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-300 whitespace-nowrap">
                                    Season Low
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {sc.isGwHigh && (
                                  <ArrowUp
                                    className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                                    aria-label="GW High"
                                  />
                                )}
                                {sc.isGwLow && (
                                  <ArrowDown
                                    className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400"
                                    aria-label="GW Low"
                                  />
                                )}
                                <span
                                  className={`font-mono-num text-base font-bold ${
                                    sc.isGwHigh
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : sc.isGwLow
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {sc.value ?? '—'}
                                </span>
                              </div>
                            </div>

                            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800/90 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-transform duration-200 ${
                                  sc.isGwHigh
                                    ? 'bg-emerald-500 dark:bg-emerald-400'
                                    : sc.isGwLow
                                    ? 'bg-rose-500 dark:bg-rose-400'
                                    : isPinned
                                    ? 'bg-sky-500 dark:bg-sky-400'
                                    : 'bg-slate-400 dark:bg-slate-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>

                            {lineup && (
                              <div className="mt-1.5 flex items-center flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                {topPlayer && (
                                  <span>
                                    Top:{' '}
                                    <span className="font-sans font-medium text-slate-700 dark:text-slate-300">
                                      {topPlayer.name}
                                    </span>{' '}
                                    ({topPlayer.pts})
                                  </span>
                                )}
                                <span
                                  className={
                                    isWorstBench
                                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                      : ''
                                  }
                                >
                                  Bench: {lineup.benchPoints}
                                  {isWorstBench ? ' (Most left)' : ''}
                                </span>
                              </div>
                            )}
                          </div>
                        </button>

                        {lineup && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedLineupCol(isExpanded ? null : sc.colIndex)
                            }
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? 'Hide' : 'Show'} ${sc.name} GW ${activeGwData.gw} XI`}
                            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                              isExpanded
                                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white'
                                : 'bg-slate-50 dark:bg-[#0F1728] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>XI</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      {lineup && isExpanded && (
                        <div className="px-5 pb-4 pt-1 bg-slate-50/80 dark:bg-[#0E1627]/80 border-t border-slate-200/70 dark:border-slate-800/70 space-y-3">
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                              Starting XI ({sc.value ?? 0} pts)
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                              {lineup.xi.map(([elId, pts], pIdx) => {
                                const p = playersMap[String(elId)];
                                if (!p) return null;
                                return (
                                  <div
                                    key={`xi-${elId}-${pIdx}`}
                                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#152036] border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span
                                        className={`text-[9px] font-bold px-1 py-0.5 rounded border shrink-0 ${
                                          POS_BADGE[p.p]
                                        }`}
                                      >
                                        {p.p}
                                      </span>
                                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                        {p.n}
                                      </span>
                                    </div>
                                    <span
                                      className={`font-mono-num font-bold shrink-0 ${
                                        pts >= 8
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : pts <= 1
                                          ? 'text-slate-400 dark:text-slate-500'
                                          : 'text-slate-900 dark:text-white'
                                      }`}
                                    >
                                      {pts}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1.5">
                              Bench ({lineup.benchPoints} pts left behind)
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {lineup.bench.map(([elId, pts], pIdx) => {
                                const p = playersMap[String(elId)];
                                if (!p) return null;
                                return (
                                  <div
                                    key={`bench-${elId}-${pIdx}`}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/[0.06] border border-amber-500/25 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span
                                        className={`text-[9px] font-bold px-1 py-0.5 rounded border shrink-0 ${
                                          POS_BADGE[p.p]
                                        }`}
                                      >
                                        {p.p}
                                      </span>
                                      <span className="truncate text-slate-700 dark:text-slate-300">
                                        {p.n}
                                      </span>
                                    </div>
                                    <span
                                      className={`font-mono-num font-bold shrink-0 ${
                                        pts >= 6
                                          ? 'text-amber-700 dark:text-amber-300'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      {pts}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: Manager of the Month Cards */}
      {subMode === 'months' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeMonths.map((month) => {
            const ranked = [...month.scores]
              .filter((s) => s.value !== null)
              .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
            const isExpanded = expandedMonthIdx === month.monthIdx;
            const visibleRows = isExpanded ? ranked : ranked.slice(0, 3);

            return (
              <div
                key={month.monthIdx}
                className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden flex flex-col shadow-xs dark:shadow-none"
              >
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0F1728] flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-none">
                      {month.monthName}
                    </h2>
                    {month.startGw !== null && month.endGw !== null && (
                      <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                        GW {month.startGw}–{month.endGw}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedMonthIdx(isExpanded ? null : month.monthIdx)
                    }
                    className="min-h-[36px] px-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded"
                  >
                    {isExpanded ? 'Show podium' : `All ${ranked.length}`}
                  </button>
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60 flex-1">
                  {visibleRows.map((sc) => {
                    const mgr = season.managers[sc.colIndex];

                    return (
                      <button
                        key={sc.colIndex}
                        type="button"
                        onClick={() => mgr && onSelectManager(mgr)}
                        className={`w-full min-h-[52px] px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors ${
                          sc.isSeasonHigh
                            ? 'bg-amber-50 dark:bg-amber-400/10'
                            : sc.isSeasonLow
                            ? 'bg-rose-50 dark:bg-rose-500/10'
                            : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 flex items-center justify-center shrink-0">
                            {sc.medal ? (
                              <MedalIcon tier={sc.medal} size={18} />
                            ) : (
                              <span className="text-xs text-slate-400 dark:text-slate-600 font-mono-num">
                                —
                              </span>
                            )}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {sc.name}
                          </span>
                          {sc.isSeasonHigh && (
                            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                              Best Month
                            </span>
                          )}
                          {sc.isSeasonLow && (
                            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-300 whitespace-nowrap">
                              Lowest Month
                            </span>
                          )}
                        </div>
                        <span
                          className={`font-mono-num text-base font-bold shrink-0 ${
                            sc.isSeasonHigh
                              ? 'text-amber-700 dark:text-amber-300'
                              : sc.isSeasonLow
                              ? 'text-rose-600 dark:text-rose-300'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {sc.value}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODE 3: Classic Full Season Matrix (Upgraded with Sticky Frozen Left Column) */}
      {subMode === 'matrix' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Tap a manager header to highlight their column · Scroll horizontally on mobile</span>
            {highlightCol !== null && (
              <button
                type="button"
                onClick={() => setHighlightCol(null)}
                className="text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 font-medium whitespace-nowrap"
              >
                Clear highlight
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
            <div className="overflow-x-auto max-h-[74dvh]">
              <table className="w-full border-collapse text-center min-w-[640px]">
                <thead>
                  <tr className="bg-slate-100 dark:bg-[#0F1728] border-b border-slate-200 dark:border-slate-700/80">
                    <th className="sticky left-0 top-0 z-30 bg-slate-100 dark:bg-[#0F1728] px-3 py-3 text-left text-xs font-semibold text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 w-24">
                      {season.config.shortLabel}
                    </th>
                    {season.managers.map((mgr) => {
                      const isColHi = highlightCol === mgr.colIndex;
                      const rankColor =
                        mgr.rank === 1
                          ? 'text-amber-600 dark:text-amber-400'
                          : mgr.rank === 2
                          ? 'text-slate-600 dark:text-slate-200'
                          : mgr.rank === 3
                          ? 'text-orange-600 dark:text-orange-400'
                          : 'text-slate-500 dark:text-slate-400';

                      return (
                        <th
                          key={mgr.colIndex}
                          onClick={() =>
                            setHighlightCol(isColHi ? null : mgr.colIndex)
                          }
                          className={`sticky top-0 z-20 px-2.5 py-2.5 cursor-pointer select-none transition-colors border-r border-slate-200/80 dark:border-slate-800/60 last:border-r-0 ${
                            isColHi
                              ? 'bg-emerald-100 dark:bg-emerald-500/20'
                              : 'bg-slate-100 dark:bg-[#0F1728] hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <div className={`font-mono-num text-[11px] font-bold ${rankColor}`}>
                            #{mgr.rank}
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[82px] mx-auto">
                            {mgr.name}
                          </div>
                          {isFull && (
                            <div
                              className="mt-1 font-mono-num text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                              aria-label={`${mgr.gwHighs} GW highs, ${mgr.gwLows} GW lows`}
                            >
                              <span className="text-emerald-700 dark:text-emerald-400">
                                ▲{mgr.gwHighs}
                              </span>
                              <span className="text-rose-600 dark:text-rose-400">
                                ▼{mgr.gwLows}
                              </span>
                            </div>
                          )}
                          <div className="mt-0.5 flex justify-center">
                            <MotmCounts
                              golds={mgr.golds}
                              silvers={mgr.silvers}
                              bronzes={mgr.bronzes}
                              size={12}
                              compact
                            />
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60 font-mono-num text-xs">
                  {/* Average Row (Full seasons) */}
                  {isFull && (
                    <tr className="bg-sky-50/90 dark:bg-[#16233B] border-b border-slate-200 dark:border-slate-700/80">
                      <td className="sticky left-0 z-10 bg-sky-50 dark:bg-[#16233B] px-3 py-2.5 text-left font-sans font-semibold text-sky-800 dark:text-sky-300 border-r border-slate-200 dark:border-slate-800">
                        Average
                      </td>
                      {season.managers.map((mgr) => (
                        <td
                          key={mgr.colIndex}
                          className={`px-2 py-2.5 font-semibold text-sky-900 dark:text-sky-200 border-r border-slate-200/60 dark:border-slate-800/50 last:border-r-0 ${
                            highlightCol === mgr.colIndex
                              ? 'bg-emerald-100/70 dark:bg-emerald-500/15'
                              : ''
                          }`}
                        >
                          {mgr.avgGw !== null ? mgr.avgGw.toFixed(2) : '—'}
                        </td>
                      ))}
                    </tr>
                  )}

                  {/* Form Row (26/27 live season) */}
                  {season.id === '2627' && (
                    <tr className="bg-emerald-50/60 dark:bg-[#141F36] border-b border-slate-200 dark:border-slate-700/80">
                      <td className="sticky left-0 z-10 bg-emerald-50 dark:bg-[#141F36] px-3 py-2.5 text-left font-sans font-semibold text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800">
                        Form (4)
                      </td>
                      {season.managers.map((mgr) => (
                        <td
                          key={mgr.colIndex}
                          className={`px-2 py-2.5 font-semibold text-emerald-700 dark:text-emerald-300 border-r border-slate-200/60 dark:border-slate-800/50 last:border-r-0 ${
                            highlightCol === mgr.colIndex
                              ? 'bg-emerald-100/70 dark:bg-emerald-500/15'
                              : ''
                          }`}
                        >
                          {mgr.formTotal ?? '—'}
                        </td>
                      ))}
                    </tr>
                  )}

                  {/* Full Season: Gameweeks interleaved with Months + 26/27 comparison rows */}
                  {isFull
                    ? season.months.map((month) => {
                        const monthGws = season.gameweeks.filter(
                          (g) => g.monthIdx === month.monthIdx
                        );
                        return [
                          ...monthGws.map((gwRow) => {
                            const isLatest2627 =
                              season.id === '2627' && gwRow.gw === season.playedGws;
                            return [
                              <tr
                                key={`gw-${gwRow.gw}`}
                                className={gwRow.played ? '' : 'opacity-40'}
                              >
                                <td className="sticky left-0 z-10 bg-white dark:bg-[#131C2E] px-3 py-2 text-left text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                                  GW {gwRow.gw}
                                </td>
                                {gwRow.scores.map((sc) => {
                                  const isColHi = highlightCol === sc.colIndex;
                                  const cellTone = sc.isSeasonHigh
                                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold ring-1 ring-inset ring-emerald-500/70 dark:ring-emerald-400/70'
                                    : sc.isSeasonLow
                                    ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 font-bold ring-1 ring-inset ring-rose-500/70 dark:ring-rose-400/70'
                                    : sc.isGwHigh
                                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                    : sc.isGwLow
                                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                    : 'text-slate-800 dark:text-slate-200';
                                  return (
                                    <td
                                      key={sc.colIndex}
                                      className={`px-2 py-2 border-r border-slate-200/60 dark:border-slate-800/40 last:border-r-0 whitespace-nowrap ${cellTone} ${
                                        isColHi && !sc.isSeasonHigh && !sc.isSeasonLow
                                          ? 'bg-emerald-50 dark:bg-emerald-500/10'
                                          : ''
                                      }`}
                                    >
                                      {sc.value !== null ? (
                                        <>
                                          {sc.value}
                                          {sc.isGwHigh ? ' ▲' : sc.isGwLow ? ' ▼' : ''}
                                        </>
                                      ) : (
                                        '·'
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>,
                              ...(isLatest2627
                                ? [
                                    <tr key="vs-2526" className="bg-slate-50 dark:bg-[#182236]">
                                      <td className="sticky left-0 z-10 bg-slate-50 dark:bg-[#182236] px-3 py-2 text-left font-sans text-[11px] text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                                        vs 25/26
                                      </td>
                                      {season.managers.map((mgr) => {
                                        const d = formatDiff(mgr.vsLastSeasonDiff);
                                        return (
                                          <td
                                            key={mgr.colIndex}
                                            className={`px-2 py-2 border-r border-slate-200/60 dark:border-slate-800/40 last:border-r-0 ${d.className}`}
                                          >
                                            {d.text}
                                          </td>
                                        );
                                      })}
                                    </tr>,
                                    <tr key="vs-champ" className="bg-slate-50 dark:bg-[#182236]">
                                      <td className="sticky left-0 z-10 bg-slate-50 dark:bg-[#182236] px-3 py-2 text-left font-sans text-[11px] text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                                        vs Ali (25/26)
                                      </td>
                                      {season.managers.map((mgr) => {
                                        const d = formatDiff(mgr.vsChampDiff);
                                        return (
                                          <td
                                            key={mgr.colIndex}
                                            className={`px-2 py-2 border-r border-slate-200/60 dark:border-slate-800/40 last:border-r-0 ${d.className}`}
                                          >
                                            {d.text}
                                          </td>
                                        );
                                      })}
                                    </tr>,
                                  ]
                                : []),
                            ];
                          }),
                          <tr
                            key={`mon-${month.monthIdx}`}
                            className="bg-slate-100/90 dark:bg-[#1B273F] font-semibold"
                          >
                            <td className="sticky left-0 z-10 bg-slate-100 dark:bg-[#1B273F] px-3 py-2.5 text-left font-sans text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800">
                              {month.monthName}
                            </td>
                            {month.scores.map((sc) => {
                              const medalClass = sc.isSeasonHigh
                                ? 'bg-amber-200/80 dark:bg-amber-400/25 text-amber-900 dark:text-amber-200 ring-1 ring-inset ring-amber-500 dark:ring-amber-400'
                                : sc.isSeasonLow
                                ? 'bg-rose-200/80 dark:bg-rose-500/25 text-rose-900 dark:text-rose-200 ring-1 ring-inset ring-rose-500 dark:ring-rose-400'
                                : sc.medal === 'gold'
                                ? 'bg-amber-100/90 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : sc.medal === 'silver'
                                ? 'bg-slate-200/80 dark:bg-slate-400/15 text-slate-800 dark:text-slate-100'
                                : sc.medal === 'bronze'
                                ? 'bg-orange-100/90 dark:bg-orange-500/15 text-orange-800 dark:text-orange-300'
                                : 'text-slate-700 dark:text-slate-300';
                              return (
                                <td
                                  key={sc.colIndex}
                                  className={`px-2 py-2.5 border-r border-slate-200/70 dark:border-slate-800/50 last:border-r-0 whitespace-nowrap ${medalClass}`}
                                >
                                  {sc.value !== null ? sc.value : '—'}
                                </td>
                              );
                            })}
                          </tr>,
                        ];
                      })
                    : season.months.map((month) => (
                        <tr
                          key={`mon-only-${month.monthIdx}`}
                          className="bg-slate-50/90 dark:bg-[#162035] font-semibold"
                        >
                          <td className="sticky left-0 z-10 bg-slate-50 dark:bg-[#162035] px-3 py-2.5 text-left font-sans text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800">
                            {month.monthName}
                          </td>
                          {month.scores.map((sc) => {
                            const medalClass = sc.isSeasonHigh
                              ? 'bg-amber-200/80 dark:bg-amber-400/25 text-amber-900 dark:text-amber-200 ring-1 ring-inset ring-amber-500 dark:ring-amber-400'
                              : sc.isSeasonLow
                              ? 'bg-rose-200/80 dark:bg-rose-500/25 text-rose-900 dark:text-rose-200 ring-1 ring-inset ring-rose-500 dark:ring-rose-400'
                              : sc.medal === 'gold'
                              ? 'bg-amber-100/90 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : sc.medal === 'silver'
                              ? 'bg-slate-200/80 dark:bg-slate-400/15 text-slate-800 dark:text-slate-100'
                              : sc.medal === 'bronze'
                              ? 'bg-orange-100/90 dark:bg-orange-500/15 text-orange-800 dark:text-orange-300'
                              : 'text-slate-600 dark:text-slate-400';
                            return (
                              <td
                                key={sc.colIndex}
                                className={`px-2 py-2.5 border-r border-slate-200/70 dark:border-slate-800/50 last:border-r-0 ${medalClass}`}
                              >
                                {sc.value !== null ? sc.value : '—'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}

                  {/* Total Row */}
                  <tr className="bg-slate-100 dark:bg-[#0F1728] border-t-2 border-emerald-500/60 dark:border-emerald-500/50 font-bold">
                    <td className="sticky left-0 z-10 bg-slate-100 dark:bg-[#0F1728] px-3 py-3 text-left font-sans text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800">
                      Total
                    </td>
                    {season.managers.map((mgr) => (
                      <td
                        key={mgr.colIndex}
                        className={`px-2 py-3 text-slate-900 dark:text-white text-sm border-r border-slate-200/70 dark:border-slate-800/50 last:border-r-0 ${
                          highlightCol === mgr.colIndex
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                            : ''
                        }`}
                      >
                        {mgr.totalPoints > 0 ? mgr.totalPoints : '—'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {seasonRecapOpen && (
        <SeasonRecapModal
          season={season}
          seasonCups={seasonCups}
          draftData={draftData}
          onClose={() => setSeasonRecapOpen(false)}
        />
      )}
    </div>
  );
}
