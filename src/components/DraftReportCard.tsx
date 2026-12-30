import { useMemo } from 'react';
import { Award, Flame, HeartCrack, Pin, TrendingDown, TrendingUp } from 'lucide-react';
import { SyncedFplDraftData } from '../types/draftAnalytics';
import { computeDraftReportCard, ManagerDraftGrade } from '../utils/advancedAnalytics';
import { ComputedSeason, ManagerSeasonStats } from '../utils/calculations';

interface DraftReportCardProps {
  season: ComputedSeason;
  draftData: SyncedFplDraftData;
  pinnedManager: string | null;
  onSelectManager: (manager: ManagerSeasonStats) => void;
}

function gradeStyle(grade: ManagerDraftGrade['grade']): string {
  if (grade === 'A+' || grade === 'A') {
    return 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/12 border-emerald-500/35';
  }
  if (grade === 'B+' || grade === 'B') {
    return 'text-sky-700 dark:text-sky-400 bg-sky-500/12 border-sky-500/35';
  }
  if (grade === 'C+' || grade === 'C') {
    return 'text-amber-700 dark:text-amber-400 bg-amber-500/12 border-amber-500/35';
  }
  return 'text-rose-700 dark:text-rose-400 bg-rose-500/12 border-rose-500/35';
}

export function DraftReportCard({
  season,
  draftData,
  pinnedManager,
  onSelectManager,
}: DraftReportCardProps) {
  const report = useMemo(
    () => computeDraftReportCard(season, draftData),
    [season, draftData]
  );

  const topSteal = report.topSteals[0] ?? null;
  const topBust = report.topBusts[0] ?? null;
  const topDrop = report.painfulDrops[0] ?? null;

  return (
    <div className="space-y-5">
      {/* ================================================================= */}
      {/* SECTION 1: MANAGER AUGUST DRAFT GRADES (A+ TO D)                  */}
      {/* ================================================================= */}
      <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                August Draft Report Card
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Grades all 120 original draft picks against draft-slot expectations & actual points
                kept
              </p>
            </div>
          </div>
        </div>

        {/* Headline Callouts Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800/80 border-b border-slate-200 dark:border-slate-800/80">
          {topSteal && (
            <div className="px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Biggest Steal of the Draft</span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {topSteal.player.n}{' '}
                  <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
                    ({topSteal.player.t})
                  </span>
                </span>
                <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                  {topSteal.player.pts} pts
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {topSteal.mgr.name} · Rd {topSteal.pick.round} (#{topSteal.pick.overall}) · +
                {topSteal.valueOverExpected.toFixed(0)} vs slot
              </div>
            </div>
          )}

          {topBust && (
            <div className="px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                <TrendingDown className="w-3.5 h-3.5" />
                <span>Biggest Early-Round Bust</span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {topBust.player.n}{' '}
                  <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
                    ({topBust.player.t})
                  </span>
                </span>
                <span className="font-mono-num text-sm font-bold text-rose-600 dark:text-rose-400 shrink-0">
                  {topBust.player.pts} pts
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {topBust.mgr.name} · Rd {topBust.pick.round} (#{topBust.pick.overall}) ·{' '}
                {topBust.valueOverExpected.toFixed(0)} vs slot
              </div>
            </div>
          )}

          {topDrop && (
            <div className="px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                <HeartCrack className="w-3.5 h-3.5" />
                <span>The One That Got Away</span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {topDrop.droppedPlayer.n}{' '}
                  <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
                    ({topDrop.droppedPlayer.t})
                  </span>
                </span>
                <span className="font-mono-num text-sm font-bold text-rose-600 dark:text-rose-400 shrink-0">
                  {topDrop.netSwing} net
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Dropped by {topDrop.mgr.name} in GW{topDrop.gw} · scored {topDrop.ptsAfterDrop} pts
                since
              </div>
            </div>
          )}
        </div>

        {/* Grades Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1627]/60">
                <th className="py-2.5 pl-4 pr-2 w-14">Grade</th>
                <th className="py-2.5 px-2">Manager</th>
                <th className="py-2.5 px-2 text-right">15-Pick Pts</th>
                <th className="py-2.5 px-2 text-right">Kept XI Pts</th>
                <th className="py-2.5 px-2 text-right hidden sm:table-cell">Retained</th>
                <th className="py-2.5 px-2 hidden md:table-cell">Best Value Pick</th>
                <th className="py-2.5 pl-2 pr-4 hidden lg:table-cell">Biggest Miss</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {report.grades.map((g) => {
                const isPinned = pinnedManager === g.mgr.name;
                return (
                  <tr
                    key={g.mgr.colIndex}
                    onClick={() => onSelectManager(g.mgr)}
                    className={`cursor-pointer transition-colors ${
                      isPinned
                        ? 'bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 pl-4 pr-2">
                      <span
                        className={`inline-flex items-center justify-center w-9 h-7 rounded-lg border font-mono-num text-xs font-bold ${gradeStyle(
                          g.grade
                        )}`}
                      >
                        {g.grade}
                      </span>
                    </td>

                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[130px] sm:max-w-none">
                          {g.mgr.name}
                        </span>
                        {isPinned && (
                          <Pin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {g.stealsCount} steals · {g.bustsCount} busts
                      </div>
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                      {g.draftedSeasonPts}
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {g.pointsEarnedForDrafter}
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                      {g.retainedCount}/15
                    </td>

                    <td className="py-2.5 px-2 text-xs hidden md:table-cell">
                      {g.bestPick ? (
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {g.bestPick.player.n}
                          </span>{' '}
                          <span className="font-mono-num text-[11px] text-emerald-700 dark:text-emerald-400">
                            Rd {g.bestPick.pick.round} · {g.bestPick.player.pts} pts
                          </span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>

                    <td className="py-2.5 pl-2 pr-4 text-xs hidden lg:table-cell">
                      {g.worstPick ? (
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {g.worstPick.player.n}
                          </span>{' '}
                          <span className="font-mono-num text-[11px] text-rose-600 dark:text-rose-400">
                            Rd {g.worstPick.pick.round} · {g.worstPick.player.pts} pts
                          </span>
                        </div>
                      ) : (
                        '—'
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
      {/* SECTION 2: TOP STEALS & TOP BUSTS                                 */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Top Draft Steals (Round 4+)
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">vs Slot Exp</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {report.topSteals.map((item) => (
              <div
                key={item.pick.overall}
                className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {item.player.n}{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {item.player.t} · {item.player.p}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectManager(item.mgr)}
                    className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                  >
                    {item.mgr.name} · Rd {item.pick.round} (Pick #{item.pick.overall})
                  </button>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                    +{item.valueOverExpected.toFixed(0)}
                  </div>
                  <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    {item.player.pts} pts
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-rose-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Biggest Early Busts (Rounds 1–8)
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">vs Slot Exp</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {report.topBusts.map((item) => (
              <div
                key={item.pick.overall}
                className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {item.player.n}{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {item.player.t} · {item.player.p}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectManager(item.mgr)}
                    className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                  >
                    {item.mgr.name} · Rd {item.pick.round} (Pick #{item.pick.overall})
                  </button>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-num font-bold text-rose-600 dark:text-rose-400">
                    {item.valueOverExpected.toFixed(0)}
                  </div>
                  <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    {item.player.pts} pts
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* ================================================================= */}
      {/* SECTION 3: "THE ONE THAT GOT AWAY" (MOST PAINFUL DROPS)           */}
      {/* ================================================================= */}
      {report.painfulDrops.length > 0 && (
        <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <HeartCrack className="w-4 h-4 text-amber-500 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  The One That Got Away — Most Painful Drops
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Players dropped on waivers who went on to haul while their replacement lagged
                  behind
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0E1627]/60">
                  <th className="py-2.5 pl-4 pr-2">Dropped Player</th>
                  <th className="py-2.5 px-2">Dropped By</th>
                  <th className="py-2.5 px-2 hidden sm:table-cell">Replaced With</th>
                  <th className="py-2.5 px-2 text-right">Pts Since Drop</th>
                  <th className="py-2.5 pl-2 pr-4 text-right">Net Swing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {report.painfulDrops.map((d) => (
                  <tr
                    key={`${d.mgr.colIndex}-${d.droppedPlayerId}-${d.gw}`}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pl-4 pr-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {d.droppedPlayer.n}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {d.droppedPlayer.t} · {d.droppedPlayer.p}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {d.wasOriginalDraftPick ? `Rd ${d.draftRound} pick` : 'Waiver pickup'}
                        {d.currentOwnerMgr
                          ? ` · Now owned by ${d.currentOwnerMgr.name}`
                          : ''}
                      </div>
                    </td>

                    <td className="py-2.5 px-2">
                      <button
                        type="button"
                        onClick={() => onSelectManager(d.mgr)}
                        className="text-xs font-semibold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400"
                      >
                        {d.mgr.name}
                      </button>
                      <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                        GW{d.gw}
                      </div>
                    </td>

                    <td className="py-2.5 px-2 text-xs text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                      {d.broughtInPlayer?.n ?? '—'}{' '}
                      <span className="font-mono-num text-[11px] text-slate-400">
                        ({d.ptsFromReplacement} pts)
                      </span>
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono-num text-xs font-semibold text-slate-900 dark:text-white">
                      {d.ptsAfterDrop}
                    </td>

                    <td className="py-2.5 pl-2 pr-4 text-right font-mono-num text-xs font-bold text-rose-600 dark:text-rose-400">
                      {d.netSwing}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
