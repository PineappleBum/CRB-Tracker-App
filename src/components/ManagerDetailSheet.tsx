import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Pin, Star, X } from 'lucide-react';
import { PlayerPosition, SyncedFplDraftData } from '../types/draftAnalytics';
import { ComputedSeason, ManagerSeasonStats, ordinal } from '../utils/calculations';
import { MedalIcon, MotmCounts } from './MedalIcons';

interface ManagerDetailSheetProps {
  season: ComputedSeason;
  manager: ManagerSeasonStats | null;
  draftData?: SyncedFplDraftData | null;
  isPinned: boolean;
  onTogglePin: (managerName: string) => void;
  onClose: () => void;
}

const POS_BADGE: Record<PlayerPosition, string> = {
  GKP: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  DEF: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35',
  MID: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  FWD: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
};

function formatDiff(val: number | null): { text: string; colorClass: string } {
  if (val === null) return { text: '—', colorClass: 'text-slate-400 dark:text-slate-500' };
  if (val > 0) return { text: `+${val}`, colorClass: 'text-emerald-600 dark:text-emerald-400' };
  if (val < 0) return { text: `${val}`, colorClass: 'text-rose-600 dark:text-rose-400' };
  return { text: '0', colorClass: 'text-slate-600 dark:text-slate-300' };
}

export function ManagerDetailSheet({
  season,
  manager,
  draftData = null,
  isPinned,
  onTogglePin,
  onClose,
}: ManagerDetailSheetProps) {
  const [squadExpanded, setSquadExpanded] = useState(true);

  useEffect(() => {
    if (!manager) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [manager, onClose]);

  if (!manager) return null;

  const playedGws = season.gameweeks.filter((g) => g.played);
  const managerGwEntries = playedGws.map((g) => ({
    gw: g.gw,
    monthName: g.monthName,
    entry: g.scores[manager.colIndex],
    leagueAvg: g.avgScore ?? 0,
    benchPoints: draftData?.gwBreakdowns[g.gw]?.[manager.colIndex]?.benchPoints ?? null,
  }));

  const maxChartScore = Math.max(
    60,
    ...managerGwEntries.map((x) => x.entry.value ?? 0)
  );
  const overallAvg = manager.avgGw ?? 0;

  const vsLast = formatDiff(manager.vsLastSeasonDiff);
  const vsChamp = formatDiff(manager.vsChampDiff);

  const insight = draftData?.managerInsights[manager.colIndex] ?? null;
  const playersMap = draftData?.players ?? {};

  // Activity rank for transactions
  let transactionSubtitle = '';
  if (insight && draftData) {
    const allTx = draftData.managerInsights.map((m) => m.transactionsTotal);
    const higherCount = allTx.filter((t) => t > insight.transactionsTotal).length;
    const maxTx = Math.max(...allTx);
    const minTx = Math.min(...allTx);
    const rankLabel =
      insight.transactionsTotal === maxTx
        ? 'Most active'
        : insight.transactionsTotal === minTx
        ? 'Fewest'
        : `${ordinal(higherCount + 1)} most`;
    const snipedPart = insight.waiversSniped > 0 ? ` · ${insight.waiversSniped} sniped` : '';
    transactionSubtitle = `${rankLabel}${snipedPart}`;
  }

  // Bench points rank
  let benchSubtitle = '';
  if (insight && draftData) {
    const avgBench =
      season.playedGws > 0 ? (insight.totalBenchPoints / season.playedGws).toFixed(1) : '0.0';
    const worstPart = insight.worstBenchGw
      ? ` · Max ${insight.worstBenchGw.points} (GW${insight.worstBenchGw.gw})`
      : '';
    benchSubtitle = `${avgBench}/GW${worstPart}`;
  }

  // Draft vs Waiver split percentages
  const splitTotal = insight ? insight.draftPointsEarned + insight.waiverPointsEarned : 0;
  const draftPct =
    insight && splitTotal > 0 ? Math.round((insight.draftPointsEarned / splitTotal) * 100) : 0;
  const waiverPct = insight && splitTotal > 0 ? 100 - draftPct : 0;

  const mvpPlayer = insight?.mvp ? playersMap[String(insight.mvp.elementId)] ?? null : null;

  const rankColor =
    manager.rank === 1
      ? 'text-amber-600 dark:text-amber-400'
      : manager.rank === 2
      ? 'text-slate-600 dark:text-slate-200'
      : manager.rank === 3
      ? 'text-orange-600 dark:text-orange-400'
      : 'text-emerald-700 dark:text-emerald-400';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-black/60 dark:bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${manager.name} season breakdown`}
    >
      <div
        className="w-full md:max-w-lg max-h-[88dvh] md:max-h-none md:h-dvh flex flex-col bg-white dark:bg-[#11192B] border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 rounded-t-3xl md:rounded-none shadow-2xl animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab bar */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/80 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5">
              <span className={`font-display text-3xl font-bold leading-none ${rankColor}`}>
                {ordinal(manager.rank)}
              </span>
              <h2 className="font-display text-3xl font-bold tracking-wide text-slate-900 dark:text-white truncate leading-none">
                {manager.name}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 truncate">
              {manager.teamName ? `${manager.teamName} · ` : ''}
              {season.config.title}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePin(manager.name)}
              aria-label={isPinned ? 'Unpin manager' : 'Pin manager to highlight'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                isPinned
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
              title={isPinned ? 'Pinned manager' : 'Pin your team'}
            >
              <Pin className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close manager details"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 pb-safe">
          {/* Core 4-stat summary grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800/70 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Points</div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {manager.totalPoints}
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Avg / GW</div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                {manager.avgGw !== null ? manager.avgGw.toFixed(2) : '—'}
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">GW High / Low</div>
              <div className="font-mono-num text-lg font-bold mt-1.5 flex items-center gap-2.5">
                {season.config.type === 'full' ? (
                  <>
                    <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-0.5">
                      <ArrowUp className="w-3.5 h-3.5" />
                      {manager.gwHighs}
                    </span>
                    <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-0.5">
                      <ArrowDown className="w-3.5 h-3.5" />
                      {manager.gwLows}
                    </span>
                  </>
                ) : (
                  <span className="text-slate-500 text-sm">Monthly only</span>
                )}
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">MoTM</div>
              <div className="mt-2">
                <MotmCounts
                  golds={manager.golds}
                  silvers={manager.silvers}
                  bronzes={manager.bronzes}
                  size={15}
                  compact
                />
              </div>
            </div>
          </div>

          {/* 26/27 Live Pace, Form, Transactions & Bench */}
          {season.id === '2627' && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Form, Activity &amp; Pace (After GW {season.playedGws})
              </h3>
              <div
                className={`grid gap-px bg-slate-200 dark:bg-slate-800/70 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 ${
                  insight ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3'
                }`}
              >
                <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Last 4 GWs</div>
                  <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {manager.formTotal ?? '—'}
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        manager.formTier === 'elite'
                          ? 'bg-emerald-500 dark:bg-emerald-400'
                          : manager.formTier === 'good'
                          ? 'bg-lime-500 dark:bg-lime-400'
                          : manager.formTier === 'mid'
                          ? 'bg-amber-500 dark:bg-amber-400'
                          : manager.formTier === 'poor'
                          ? 'bg-orange-500 dark:bg-orange-400'
                          : 'bg-rose-500 dark:bg-rose-400'
                      }`}
                      style={{ width: `${manager.formPct}%` }}
                    />
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">vs Own 25/26</div>
                  <div className={`font-mono-num text-xl font-bold mt-1 ${vsLast.colorClass}`}>
                    {vsLast.text}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {manager.vsLastSeasonDiff === null ? 'New in 26/27' : 'Same stage'}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">vs 25/26 Champ</div>
                  <div className={`font-mono-num text-xl font-bold mt-1 ${vsChamp.colorClass}`}>
                    {vsChamp.text}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Ali ({season.champSum2526AtStage ?? '—'})
                  </div>
                </div>
                {insight && (
                  <>
                    <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Transactions</div>
                      <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-white mt-1">
                        {insight.transactionsTotal}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                        {transactionSubtitle}
                      </div>
                    </div>
                    <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Bench Pts Left
                      </div>
                      <div className="font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                        {insight.totalBenchPoints}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                        {benchSubtitle}
                      </div>
                    </div>
                    <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Draft Picks Kept
                      </div>
                      <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-white mt-1">
                        {insight.originalPicksRetained}
                        <span className="text-sm font-normal text-slate-400">/15</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                        {draftPct}% draft · {waiverPct}% waiver
                      </div>
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {/* Season MVP + Draft vs Waiver Split */}
          {insight && (mvpPlayer || splitTotal > 0) && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Season MVP &amp; Points Source
              </h3>
              <div className="bg-slate-50 dark:bg-[#152036] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
                {mvpPlayer && insight.mvp && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
                        <Star className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {mvpPlayer.n}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                              POS_BADGE[mvpPlayer.p]
                            }`}
                          >
                            {mvpPlayer.p}
                          </span>
                          <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                            {mvpPlayer.t}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Season MVP · {insight.mvp.starts} starts for {manager.name}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400 leading-none">
                        {insight.mvp.pointsForManager}
                      </div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">
                        pts
                      </div>
                    </div>
                  </div>
                )}

                {splitTotal > 0 && (
                  <div className={mvpPlayer ? 'pt-2.5 border-t border-slate-200 dark:border-slate-800/80' : ''}>
                    <div className="flex items-center justify-between text-[11px] font-mono-num mb-1.5">
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Draft Picks: {insight.draftPointsEarned} ({draftPct}%)
                      </span>
                      <span className="text-sky-700 dark:text-sky-400 font-semibold">
                        Waivers: {insight.waiverPointsEarned} ({waiverPct}%)
                      </span>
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
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Current 15-Man Squad */}
          {insight && insight.squad.length > 0 && (
            <section className="space-y-2.5">
              <button
                type="button"
                onClick={() => setSquadExpanded((v) => !v)}
                className="w-full flex items-center justify-between text-left group"
              >
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Current 15-Man Squad
                </h3>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200">
                  <span>{squadExpanded ? 'Hide' : 'Show'}</span>
                  {squadExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              {squadExpanded && (
                <div className="divide-y divide-slate-200 dark:divide-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-[#152036] overflow-hidden">
                  {insight.squad.map((sp) => {
                    const p = playersMap[String(sp.elementId)];
                    if (!p) return null;
                    return (
                      <div
                        key={sp.elementId}
                        className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border w-9 text-center shrink-0 ${
                              POS_BADGE[p.p]
                            }`}
                          >
                            {p.p}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {p.n}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono-num">
                              {p.t} · {sp.starts} {sp.starts === 1 ? 'start' : 'starts'} · Season{' '}
                              {p.pts}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                              sp.origin === 'draft'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30'
                            }`}
                          >
                            {sp.origin === 'draft' && sp.draftedRound !== null
                              ? `Rd ${sp.draftedRound}`
                              : 'Waiver'}
                          </span>
                          <span
                            className="font-mono-num text-sm font-bold text-slate-900 dark:text-white w-9 text-right"
                            title={`Starting points earned for ${manager.name}`}
                          >
                            {sp.pointsForManager}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Consistency, Streaks & Season Projection (Full seasons) */}
          {season.config.type === 'full' && manager.gwCount > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Consistency &amp; Streaks
              </h3>
              <div className="grid grid-cols-3 gap-px bg-slate-200 dark:bg-slate-800/70 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">vs League Avg</div>
                  <div
                    className={`font-mono-num text-lg font-bold mt-1 ${
                      manager.currentAboveAvgStreak > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : manager.currentAboveAvgStreak < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {manager.currentAboveAvgStreak > 0
                      ? `+${manager.currentAboveAvgStreak} GW`
                      : manager.currentAboveAvgStreak < 0
                      ? `${manager.currentAboveAvgStreak} GW`
                      : '0'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    {manager.aboveAvgCount}/{manager.gwCount} above · Best {manager.bestAboveAvgStreak}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Consistency</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-1.5 leading-tight">
                    {manager.consistencyLabel ?? '—'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    {manager.stdDev !== null ? `±${manager.stdDev.toFixed(1)} pts` : 'Need 2+ GWs'}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-[#152036] p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {manager.projectedTotal !== null ? 'Projected (38)' : 'Score Range'}
                  </div>
                  <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white mt-1">
                    {manager.projectedTotal !== null
                      ? manager.projectedTotal.toLocaleString()
                      : manager.bestGw && manager.worstGw
                      ? `${manager.worstGw.score}–${manager.bestGw.score}`
                      : '—'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    {manager.projectedTotal !== null && manager.bestGw && manager.worstGw
                      ? `Range ${manager.worstGw.score}–${manager.bestGw.score}`
                      : manager.bestGw
                      ? `Best GW ${manager.bestGw.gw}`
                      : '—'}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Gameweek Trend Chart (Full seasons) */}
          {managerGwEntries.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Gameweek Scoring Trend
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                  Avg {overallAvg.toFixed(1)}
                </span>
              </div>
              <div className="bg-slate-50 dark:bg-[#152036] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <svg
                  viewBox={`0 0 ${Math.max(managerGwEntries.length * 20, 280)} 110`}
                  className="w-full h-28 overflow-visible"
                  role="img"
                  aria-label={`Gameweek score chart for ${manager.name}`}
                >
                  {/* Average dashed line */}
                  {overallAvg > 0 && (
                    <line
                      x1="0"
                      x2={Math.max(managerGwEntries.length * 20, 280)}
                      y1={92 - (overallAvg / maxChartScore) * 80}
                      y2={92 - (overallAvg / maxChartScore) * 80}
                      stroke="#94A3B8"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                  )}
                  {managerGwEntries.map((item, idx) => {
                    const val = item.entry.value ?? 0;
                    const barHeight = Math.max(4, (val / maxChartScore) * 80);
                    const totalW = Math.max(managerGwEntries.length * 20, 280);
                    const slotW = totalW / managerGwEntries.length;
                    const barW = Math.max(4, Math.min(12, slotW - 4));
                    const x = idx * slotW + (slotW - barW) / 2;
                    const y = 92 - barHeight;
                    const fill = item.entry.isGwHigh
                      ? '#10B981'
                      : item.entry.isGwLow
                      ? '#F43F5E'
                      : '#64748B';

                    return (
                      <g key={item.gw}>
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barHeight}
                          rx={2}
                          fill={fill}
                        />
                        {(idx === 0 ||
                          idx === managerGwEntries.length - 1 ||
                          (idx + 1) % Math.max(1, Math.ceil(managerGwEntries.length / 6)) === 0) && (
                          <text
                            x={x + barW / 2}
                            y={107}
                            textAnchor="middle"
                            fontSize="9"
                            fill="#64748B"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {item.gw}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Green = GW High · Red = GW Low</span>
                  <span>Dashed = Season Avg</span>
                </div>
              </div>
            </section>
          )}

          {/* Monthly Totals */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Monthly Totals
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-[#152036] overflow-hidden">
              {manager.monthlyScores
                .filter((m) => m.score !== null)
                .map((m) => (
                  <div
                    key={m.monthIdx}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {m.monthName}
                      </span>
                      {m.startGw !== null && m.endGw !== null && (
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-2 font-mono-num">
                          GW {m.startGw}–{m.endGw}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {m.isSeasonHigh && (
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                          Season Best
                        </span>
                      )}
                      {m.isSeasonLow && (
                        <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          Season Low
                        </span>
                      )}
                      {m.medal && (
                        <span className="inline-flex items-center">
                          <MedalIcon tier={m.medal} size={18} />
                        </span>
                      )}
                      <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white w-10 text-right">
                        {m.score}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </section>

          {/* Gameweek-by-Gameweek Log (Reverse chronological) */}
          {managerGwEntries.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Gameweek Log (Latest First)
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {[...managerGwEntries].reverse().map((item) => (
                  <div
                    key={item.gw}
                    className={`px-3.5 py-2.5 rounded-lg border flex items-center justify-between ${
                      item.entry.isSeasonHigh
                        ? 'bg-emerald-500/15 border-emerald-500/60'
                        : item.entry.isSeasonLow
                        ? 'bg-rose-500/15 border-rose-500/60'
                        : 'bg-slate-50 dark:bg-[#152036] border-slate-200 dark:border-slate-800/80'
                    }`}
                  >
                    <div>
                      <div className="font-mono-num text-xs font-semibold text-slate-700 dark:text-slate-300">
                        GW {item.gw}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-num">
                        {item.monthName}
                        {item.benchPoints !== null ? ` · Bench ${item.benchPoints}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {item.entry.isGwHigh && (
                        <ArrowUp
                          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                          aria-label="GW High"
                        />
                      )}
                      {item.entry.isGwLow && (
                        <ArrowDown
                          className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400"
                          aria-label="GW Low"
                        />
                      )}
                      <span
                        className={`font-mono-num text-base font-bold ${
                          item.entry.isGwHigh
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : item.entry.isGwLow
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {item.entry.value ?? '—'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
