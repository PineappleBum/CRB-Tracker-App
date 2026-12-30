import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Flame,
  Repeat,
  Shield,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { CupCompetition } from '../data/seasonsData';
import { SyncedFplDraftData } from '../types/draftAnalytics';
import { ComputedSeason } from '../utils/calculations';
import {
  buildSeasonRecapHtml,
  buildSeasonRecapText,
  computeSeasonRecap,
} from '../utils/seasonRecap';
import { MedalIcon, MotmCounts } from './MedalIcons';

interface SeasonRecapModalProps {
  season: ComputedSeason;
  seasonCups?: Record<string, CupCompetition>;
  draftData?: SyncedFplDraftData | null;
  onClose: () => void;
}

export function SeasonRecapModal({
  season,
  seasonCups,
  draftData = null,
  onClose,
}: SeasonRecapModalProps) {
  const [copied, setCopied] = useState(false);

  const recap = useMemo(
    () => computeSeasonRecap(season, seasonCups, draftData),
    [season, seasonCups, draftData]
  );

  const plainText = useMemo(() => buildSeasonRecapText(recap), [recap]);
  const htmlText = useMemo(() => buildSeasonRecapHtml(recap), [recap]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCopy = async () => {
    let ok = false;
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([plainText], { type: 'text/plain' }),
            'text/html': new Blob([htmlText], { type: 'text/html' }),
          }),
        ]);
        ok = true;
      } catch {
        // Fallback to plain text
      }
    }

    if (!ok) {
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

    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  const hasDraftSection = Boolean(
    recap.seasonTopPlayers.length > 0 ||
      recap.bestSingleGwPlayers.length > 0 ||
      recap.mostTransactions ||
      recap.leastTransactions ||
      recap.bestTransferNet
  );

  const hasSuperlatives = Boolean(
    recap.mostWeeksAtTop ||
      recap.mostConsistent ||
      recap.mostVolatile ||
      recap.bestAboveAvgStreak ||
      recap.mostBenchPointsSeason ||
      recap.worstBenchGw ||
      recap.luckiestManager ||
      recap.mostGoalsSquad ||
      recap.mostCleanSheetsSquad ||
      recap.dirtiestSquad ||
      recap.closestMonth ||
      recap.biggestMonthBlowout
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="season-recap-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[92dvh] flex flex-col bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="px-5 py-4 bg-white dark:bg-[#131C2E] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500 shrink-0" />
              <h2
                id="season-recap-title"
                className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-none truncate"
              >
                {recap.seasonTitle}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {recap.isComplete
                ? 'End of Season Recap'
                : `Season Recap · After GW ${recap.playedGws} of ${recap.totalGws}`}
              {recap.leagueAvgGw !== null && ` · League Avg ${recap.leagueAvgGw.toFixed(1)} pts/GW`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                copied
                  ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950'
                  : 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 hover:bg-emerald-500 dark:hover:bg-emerald-400'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Copied Recap</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Recap</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close season recap"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 1. Overall Champion & Podium */}
              {recap.champion && (
                <section className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-emerald-500/10 dark:from-amber-500/15 dark:via-[#131C2E] dark:to-emerald-500/10 border border-amber-400/40 dark:border-amber-500/30 p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        <Crown className="w-4 h-4" />
                        <span>{recap.isComplete ? 'Winner' : 'Current Leader'}</span>
                      </div>
                      <div className="mt-1 font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-none">
                        {recap.champion.managers.join(' & ')}
                      </div>
                      <div className="mt-1.5 flex items-center flex-wrap gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          {recap.champion.totalPoints} pts
                        </span>
                        {recap.champion.avgGw !== null && (
                          <span>Avg {recap.champion.avgGw.toFixed(2)} / GW</span>
                        )}
                        {recap.champion.marginOverSecond !== null &&
                          recap.champion.marginOverSecond > 0 && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              {recap.isComplete ? 'Won by' : 'Leads by'} +
                              {recap.champion.marginOverSecond}{' '}
                              {recap.champion.marginOverSecond === 1 ? 'pt' : 'pts'}
                            </span>
                          )}
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-1.5 text-xs">
                      {recap.runnerUp && (
                        <div className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-[#0F1728]/90 border border-slate-200/80 dark:border-slate-700/80 font-mono-num">
                          <span className="text-slate-500 dark:text-slate-400">2nd: </span>
                          <span className="font-sans font-semibold text-slate-900 dark:text-white">
                            {recap.runnerUp.managers.join(' & ')}
                          </span>{' '}
                          <span className="text-slate-600 dark:text-slate-300">
                            ({recap.runnerUp.totalPoints})
                          </span>
                        </div>
                      )}
                      {recap.thirdPlace && (
                        <div className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-[#0F1728]/90 border border-slate-200/80 dark:border-slate-700/80 font-mono-num">
                          <span className="text-slate-500 dark:text-slate-400">3rd: </span>
                          <span className="font-sans font-semibold text-slate-900 dark:text-white">
                            {recap.thirdPlace.managers.join(' & ')}
                          </span>{' '}
                          <span className="text-slate-600 dark:text-slate-300">
                            ({recap.thirdPlace.totalPoints})
                          </span>
                        </div>
                      )}
                      {recap.woodenSpoon && (
                        <div className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 font-mono-num">
                          <span className="text-rose-700 dark:text-rose-300">
                            {recap.isComplete ? 'Wooden Spoon: ' : 'Currently Bottom: '}
                          </span>
                          <span className="font-sans font-semibold text-slate-900 dark:text-white">
                            {recap.woodenSpoon.managers.join(' & ')}
                          </span>{' '}
                          <span className="text-rose-700 dark:text-rose-300">
                            ({recap.woodenSpoon.totalPoints})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* 2. Cup Winners */}
              {recap.cupWinners.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {recap.isComplete || recap.cupWinners.every((c) => c.decided)
                        ? 'Cup Winners'
                        : 'Cup Winners (So Far)'}
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {recap.cupWinners.map((cup) => (
                      <div
                        key={cup.competition}
                        className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3"
                      >
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                          {cup.competition}
                        </div>
                        <div
                          className={`mt-1 font-display text-xl font-bold truncate ${
                            cup.decided
                              ? cup.competition === 'Europa League'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {cup.winner}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 3. Manager of the Month Tally */}
              {recap.motmRows.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MedalIcon tier="gold" size={16} />
                      <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                        {recap.isComplete
                          ? 'Manager of the Month Wins'
                          : 'Manager of the Month Wins (So Far)'}
                      </h3>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                      {recap.completedMonthsCount}{' '}
                      {recap.completedMonthsCount === 1 ? 'month' : 'months'} completed
                    </span>
                  </div>

                  <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200/70 dark:divide-slate-800/70 overflow-hidden">
                    {recap.motmRows.map((row) => (
                      <div
                        key={row.name}
                        className="px-4 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {row.name}
                            </span>
                            {row.monthsWon.length > 0 && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                ({row.monthsWon.join(', ')})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <MotmCounts
                            golds={row.golds}
                            silvers={row.silvers}
                            bronzes={row.bronzes}
                            size={14}
                            compact
                          />
                          <span className="font-mono-num text-sm font-bold text-amber-700 dark:text-amber-300 w-14 text-right">
                            {row.golds} {row.golds === 1 ? 'win' : 'wins'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 4. Gameweek & Monthly Highs / Lows */}
              <section className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Gameweek &amp; Monthly Records
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {recap.highestGw && (
                    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Highest GW
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1.5">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {recap.highestGw.managers.join(', ')}
                        </span>
                        <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          {recap.highestGw.score}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        GW {recap.highestGw.gw}
                      </div>
                    </div>
                  )}

                  {recap.lowestGw && (
                    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Lowest GW
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1.5">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {recap.lowestGw.managers.join(', ')}
                        </span>
                        <span className="font-mono-num text-base font-bold text-rose-600 dark:text-rose-400 shrink-0">
                          {recap.lowestGw.score}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        GW {recap.lowestGw.gw}
                      </div>
                    </div>
                  )}

                  {recap.highestMonth && (
                    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Highest Month
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1.5">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {recap.highestMonth.managers.join(', ')}
                        </span>
                        <span className="font-mono-num text-base font-bold text-amber-700 dark:text-amber-300 shrink-0">
                          {recap.highestMonth.score}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {recap.highestMonth.monthName}
                      </div>
                    </div>
                  )}

                  {recap.lowestMonth && (
                    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Lowest Month
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1.5">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {recap.lowestMonth.managers.join(', ')}
                        </span>
                        <span className="font-mono-num text-base font-bold text-rose-600 dark:text-rose-400 shrink-0">
                          {recap.lowestMonth.score}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {recap.lowestMonth.monthName}
                      </div>
                    </div>
                  )}

                  {recap.mostGwHighs && (
                    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <TrendingUp className="w-3 h-3 text-emerald-500" />
                        <span>Most GW Highs</span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1.5">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {recap.mostGwHighs.managers.join(', ')}
                        </span>
                        <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          ▲{recap.mostGwHighs.count}
                        </span>
                      </div>
                    </div>
                  )}

                  {recap.leastGwHighs && (
                    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Least GW Highs
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1.5">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {recap.leastGwHighs.managers.join(', ')}
                        </span>
                        <span className="font-mono-num text-base font-bold text-slate-600 dark:text-slate-300 shrink-0">
                          ▲{recap.leastGwHighs.count}
                        </span>
                      </div>
                    </div>
                  )}

                  {recap.mostGwLows && (
                    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <TrendingDown className="w-3 h-3 text-rose-500" />
                        <span>Most GW Lows</span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1.5">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {recap.mostGwLows.managers.join(', ')}
                        </span>
                        <span className="font-mono-num text-base font-bold text-rose-600 dark:text-rose-400 shrink-0">
                          ▼{recap.mostGwLows.count}
                        </span>
                      </div>
                    </div>
                  )}

                  {recap.leastGwLows && (
                    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Least GW Lows
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1.5">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {recap.leastGwLows.managers.join(', ')}
                        </span>
                        <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          ▼{recap.leastGwLows.count}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* 5. Top Players & Transfers (Live FPL Draft seasons) */}
              {hasDraftSection && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-500" />
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      Players &amp; Transfers
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {recap.seasonTopPlayers.length > 0 && (
                      <div className="bg-white dark:bg-[#131C2E] border border-amber-400/35 dark:border-amber-500/25 rounded-xl p-3.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                          {recap.isComplete ? 'Player of the Season' : 'Top Player So Far'} (Most
                          Points Started)
                        </div>
                        <div className="mt-1.5 space-y-1">
                          {recap.seasonTopPlayers.map((p, idx) => (
                            <div key={`${p.managerName}-${p.playerName}-${idx}`}>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                                  {p.playerName}
                                </span>
                                <span className="font-mono-num text-base font-bold text-amber-700 dark:text-amber-300 shrink-0">
                                  {p.points} pts
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {p.managerName} · {p.club} ({p.position}) · {p.starts}{' '}
                                {p.starts === 1 ? 'start' : 'starts'}
                              </div>
                            </div>
                          ))}
                        </div>
                        {recap.overallFplTopPlayer && (
                          <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                            {recap.isComplete ? 'Overall FPL Top Scorer:' : 'Current FPL Top Scorer:'}{' '}
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {recap.overallFplTopPlayer.playerName}
                            </span>{' '}
                            ({recap.overallFplTopPlayer.totalFplPts} pts
                            {recap.overallFplTopPlayer.ownerName
                              ? `, ${recap.overallFplTopPlayer.ownerName}`
                              : ''}
                            )
                          </div>
                        )}
                      </div>
                    )}

                    {recap.bestSingleGwPlayers.length > 0 && (
                      <div className="bg-white dark:bg-[#131C2E] border border-emerald-400/35 dark:border-emerald-500/25 rounded-xl p-3.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Best Single-GW Player Haul
                        </div>
                        <div className="mt-1.5 space-y-1">
                          {recap.bestSingleGwPlayers.map((p, idx) => (
                            <div key={`${p.managerName}-${p.playerName}-${p.gw}-${idx}`}>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                                  {p.playerName}
                                </span>
                                <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                                  {p.points} pts
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {p.managerName} · Gameweek {p.gw}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {recap.mostTransactions && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Repeat className="w-3 h-3 text-sky-500" />
                          <span>Most Transactions</span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-1.5">
                          <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                            {recap.mostTransactions.managers.join(', ')}
                          </span>
                          <span className="font-mono-num text-base font-bold text-sky-700 dark:text-sky-400 shrink-0">
                            {recap.mostTransactions.count}
                          </span>
                        </div>
                      </div>
                    )}

                    {recap.leastTransactions && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Least Transactions
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-1.5">
                          <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                            {recap.leastTransactions.managers.join(', ')}
                          </span>
                          <span className="font-mono-num text-base font-bold text-slate-700 dark:text-slate-300 shrink-0">
                            {recap.leastTransactions.count}
                          </span>
                        </div>
                      </div>
                    )}

                    {recap.bestTransferNet && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Best Waiver Master
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-1.5">
                          <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                            {recap.bestTransferNet.managers.join(', ')}
                          </span>
                          <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {recap.bestTransferNet.netDiff > 0 ? '+' : ''}
                            {recap.bestTransferNet.netDiff}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                          {recap.bestTransferNet.netDiff >= 0 ? 'Net pts gained' : 'Net pts diff'}
                        </div>
                      </div>
                    )}

                    {recap.mostOriginalPicks && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Shield className="w-3 h-3 text-emerald-500" />
                          <span>Most Loyal Squad</span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-1.5">
                          <span className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                            {recap.mostOriginalPicks.managers.join(', ')}
                          </span>
                          <span className="font-mono-num text-base font-bold text-slate-700 dark:text-slate-300 shrink-0">
                            {recap.mostOriginalPicks.count}/15
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Original picks kept
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* 6. Bonus End-of-Season Superlatives */}
              {hasSuperlatives && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sky-500" />
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {recap.isComplete
                        ? 'Season Awards & Superlatives'
                        : 'Season Leaders & Superlatives'}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {recap.mostWeeksAtTop && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Most Weeks at #1
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.mostWeeksAtTop.managers.join(' & ')}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-amber-700 dark:text-amber-300 shrink-0">
                          {recap.mostWeeksAtTop.weeks}{' '}
                          {recap.mostWeeksAtTop.weeks === 1 ? 'GW' : 'GWs'}
                        </span>
                      </div>
                    )}

                    {recap.bestAboveAvgStreak && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Longest Above-Avg Streak
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.bestAboveAvgStreak.managers.join(' & ')}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          {recap.bestAboveAvgStreak.streak}{' '}
                          {recap.bestAboveAvgStreak.streak === 1 ? 'GW' : 'GWs'}
                        </span>
                      </div>
                    )}

                    {recap.mostConsistent && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Mr. Consistent (Lowest Swing)
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.mostConsistent.manager}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-sky-700 dark:text-sky-400 shrink-0">
                          ±{recap.mostConsistent.stdDev.toFixed(1)}
                        </span>
                      </div>
                    )}

                    {recap.mostVolatile && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Biggest Rollercoaster
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.mostVolatile.manager}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-orange-600 dark:text-orange-400 shrink-0">
                          ±{recap.mostVolatile.stdDev.toFixed(1)}
                        </span>
                      </div>
                    )}

                    {recap.mostBenchPointsSeason && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Season Bench Blunder King
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.mostBenchPointsSeason.managers.join(' & ')}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-amber-700 dark:text-amber-300 shrink-0">
                          {recap.mostBenchPointsSeason.totalBenchPts} pts
                        </span>
                      </div>
                    )}

                    {recap.worstBenchGw && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Worst Single-GW Bench (GW {recap.worstBenchGw.gw})
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.worstBenchGw.managers.join(' & ')}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-amber-700 dark:text-amber-300 shrink-0">
                          {recap.worstBenchGw.points} pts
                        </span>
                      </div>
                    )}

                    {recap.luckiestManager && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Luckiest Manager (xG / xA / xCS)
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.luckiestManager.manager}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          {recap.luckiestManager.totalLuckPts > 0 ? '+' : ''}
                          {recap.luckiestManager.totalLuckPts.toFixed(1)}
                        </span>
                      </div>
                    )}

                    {recap.unluckiestManager && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Unluckiest Manager (xG / xA / xCS)
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.unluckiestManager.manager}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-rose-600 dark:text-rose-400 shrink-0">
                          {recap.unluckiestManager.totalLuckPts > 0 ? '+' : ''}
                          {recap.unluckiestManager.totalLuckPts.toFixed(1)}
                        </span>
                      </div>
                    )}

                    {recap.mostGoalsSquad && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Golden Boot Squad (Most Goals)
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.mostGoalsSquad.managers.join(' & ')}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          {recap.mostGoalsSquad.goals}{' '}
                          {recap.mostGoalsSquad.goals === 1 ? 'goal' : 'goals'}
                        </span>
                      </div>
                    )}

                    {recap.mostCleanSheetsSquad && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Golden Glove Squad (Clean Sheets)
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.mostCleanSheetsSquad.managers.join(' & ')}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-sky-700 dark:text-sky-400 shrink-0">
                          {recap.mostCleanSheetsSquad.cleanSheets} CS
                        </span>
                      </div>
                    )}

                    {recap.dirtiestSquad && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Dirtiest Squad ({recap.dirtiestSquad.yellows}Y / {recap.dirtiestSquad.reds}R)
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.dirtiestSquad.managers.join(' & ')}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-rose-600 dark:text-rose-400 shrink-0">
                          {recap.dirtiestSquad.cardPts} pts
                        </span>
                      </div>
                    )}

                    {recap.closestMonth && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Tightest MoTM Race ({recap.closestMonth.monthName})
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.closestMonth.margin === 0
                              ? `${recap.closestMonth.winners.join(' & ')} tied`
                              : `${recap.closestMonth.winners.join(' & ')} over ${recap.closestMonth.runnersUp.join(' & ')}`}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-slate-700 dark:text-slate-300 shrink-0">
                          {recap.closestMonth.margin === 0
                            ? 'Tie'
                            : `by ${recap.closestMonth.margin} ${
                                recap.closestMonth.margin === 1 ? 'pt' : 'pts'
                              }`}
                        </span>
                      </div>
                    )}

                    {recap.biggestMonthBlowout && (
                      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Most Dominant Month ({recap.biggestMonthBlowout.monthName})
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {recap.biggestMonthBlowout.winners.join(' & ')}
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          +{recap.biggestMonthBlowout.margin}{' '}
                          {recap.biggestMonthBlowout.margin === 1 ? 'pt' : 'pts'}
                        </span>
                      </div>
                    )}
                  </div>
                </section>
              )}
        </div>
      </div>
    </div>
  );
}
