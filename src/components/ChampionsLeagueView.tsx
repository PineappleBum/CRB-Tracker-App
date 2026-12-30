import { useEffect, useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Calendar,
  Check,
  Crown,
  Filter,
  Loader2,
  Pin,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Trophy,
  X,
} from 'lucide-react';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { SyncedFplDraftData } from '../types/draftAnalytics';
import { ComputedSeason } from '../utils/calculations';
import {
  ChampionsLeagueRecord,
  ClKnockoutTie,
  buildChampionsLeagueSchedule,
  computeChampionsLeague,
  generateRandomRoundRobinFixtures,
} from '../utils/championsLeague';
import { getSeasonTeamOptions } from '../utils/cupBrackets';

interface ChampionsLeagueViewProps {
  season: ComputedSeason;
  cloudRecord: ChampionsLeagueRecord | null;
  draftData?: SyncedFplDraftData | null;
  pinnedManager: string | null;
  isAdmin: boolean;
  canManage: boolean;
  onNotice: (msg: string) => void;
}

function KnockoutTieCard({
  tie,
  isAdmin,
  busy,
  onSetTieBreaker,
}: {
  tie: ClKnockoutTie;
  isAdmin: boolean;
  busy: boolean;
  onSetTieBreaker: (tieIndex: 0 | 1 | 2, val: 0 | 1 | 2) => void;
}) {
  const gwLabel = tie.isTwoLegged ? `GW ${tie.gws[0]} & ${tie.gws[1]}` : `GW ${tie.gws[0]}`;

  const renderSide = (
    side: ClKnockoutTie['sideA'],
    isWinner: boolean,
    isLoser: boolean
  ) => {
    const hasTeam = Boolean(side.team);
    return (
      <div
        className={`px-4 py-3 flex items-center justify-between gap-3 ${
          isWinner ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]' : ''
        }`}
      >
        <div className="min-w-0 flex-1">
          {hasTeam ? (
            <>
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-sm truncate ${
                    isLoser
                      ? 'text-slate-500 dark:text-slate-400 font-medium'
                      : 'text-slate-900 dark:text-white font-semibold'
                  }`}
                >
                  {side.team}
                </span>
                {tie.projected && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                    Proj.
                  </span>
                )}
                {isWinner && (
                  <Check
                    className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-label="Winner"
                  />
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {side.mgr} · {side.seedLabel}
              </div>
            </>
          ) : (
            <div className="text-sm italic text-slate-400 dark:text-slate-500">
              {side.seedLabel}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0 font-mono-num">
          {tie.isTwoLegged && tie.confirmed && hasTeam && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              {side.legs.map((leg, i) => (
                <span key={i} className="w-6 text-right">
                  {leg === null ? '–' : leg}
                </span>
              ))}
            </div>
          )}
          <div
            className={`min-w-[36px] text-right font-bold ${
              isWinner
                ? 'text-base text-emerald-700 dark:text-emerald-400'
                : isLoser
                ? 'text-base text-slate-400 dark:text-slate-500'
                : 'text-base text-slate-900 dark:text-white'
            }`}
          >
            {tie.confirmed && side.total !== null ? side.total : '—'}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden shadow-xs dark:shadow-none">
      <div className="px-4 py-2 bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-slate-800 dark:text-slate-200">{tie.label}</span>
        <span className="font-mono-num text-slate-500 dark:text-slate-400">
          {gwLabel} · {tie.isTwoLegged ? '2 Legs' : '1 Leg'}
        </span>
      </div>

      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
        {renderSide(tie.sideA, tie.winnerSide === 'a', tie.winnerSide === 'b')}
        {renderSide(tie.sideB, tie.winnerSide === 'b', tie.winnerSide === 'a')}
      </div>

      {(tie.note || (tie.isDraw && isAdmin)) && (
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0F1728] border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
          {tie.note && (
            <div className="text-[11px] text-slate-600 dark:text-slate-400">{tie.note}</div>
          )}
          {tie.isDraw && isAdmin && tie.sideA.team && tie.sideB.team && (
            <div className="flex items-center flex-wrap gap-1.5 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Tie-breaker override:
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => onSetTieBreaker(tie.tieIndex, 1)}
                className="px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 font-semibold"
              >
                {tie.sideA.team}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onSetTieBreaker(tie.tieIndex, 2)}
                className="px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 font-semibold"
              >
                {tie.sideB.team}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onSetTieBreaker(tie.tieIndex, 0)}
                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Auto
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ChampionsLeagueView({
  season,
  cloudRecord,
  draftData,
  pinnedManager,
  isAdmin,
  canManage,
  onNotice,
}: ChampionsLeagueViewProps) {
  // Setup state (before tournament starts)
  const [startGw, setStartGw] = useState<number>(23);
  const [skippedGws, setSkippedGws] = useState<number[]>([]);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'redraw' | 'reset' | null>(null);

  // Active tournament UI state
  const [selectedRoundIdx, setSelectedRoundIdx] = useState<number | 'all'>(0);
  const [filterTeamIdx, setFilterTeamIdx] = useState<number | null>(null);

  const teamOptions = useMemo(() => getSeasonTeamOptions(season), [season]);
  const hasEightTeams = teamOptions.length === 8;

  const previewSchedule = useMemo(
    () => buildChampionsLeagueSchedule(startGw, skippedGws),
    [startGw, skippedGws]
  );

  const computed = useMemo(() => {
    if (!cloudRecord) return null;
    return computeChampionsLeague(cloudRecord, season, draftData);
  }, [cloudRecord, season, draftData]);

  // Auto-focus the latest played round or next upcoming round when loaded
  useEffect(() => {
    if (!computed) return;
    const nextUnplayed = computed.rounds.findIndex((r) => !r.played);
    if (nextUnplayed === -1) {
      setSelectedRoundIdx(6);
    } else if (nextUnplayed === 0) {
      setSelectedRoundIdx(0);
    } else {
      // Show the most recently completed round if GW is live/recent
      setSelectedRoundIdx(nextUnplayed - 1);
    }
  }, [computed?.record.seasonId, computed?.groupRoundsPlayed]);

  const toggleSkipGw = (gw: number) => {
    if (gw === startGw) return;
    setSkippedGws((prev) => {
      if (prev.includes(gw)) {
        return prev.filter((g) => g !== gw);
      }
      const next = [...prev, gw];
      // Only allow skipping if 10 GWs still fit up to GW 38
      if (!buildChampionsLeagueSchedule(startGw, next)) return prev;
      return next;
    });
  };

  const handleStartChampionsLeague = async () => {
    if (!isAdmin || !canManage || !auth.currentUser || !previewSchedule || !hasEightTeams) return;
    setBusy(true);
    setErrorMsg(null);
    const docPath = `championsLeagues/${season.id}`;
    try {
      const fixturesCsv = generateRandomRoundRobinFixtures();
      const teams = teamOptions.map((opt) => opt.team.slice(0, 60));
      await setDoc(doc(db, 'championsLeagues', season.id), {
        seasonId: season.id,
        startGw: previewSchedule.startGw,
        groupGws: previewSchedule.groupGws,
        sfGws: previewSchedule.sfGws,
        finalGw: previewSchedule.finalGw,
        teams,
        fixturesCsv,
        koTieBreakers: [0, 0, 0],
        visibility: 'public',
        updatedBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onNotice(
        `Champions League started! 7-GW random fixtures drawn for GW ${previewSchedule.groupGws[0]}–${previewSchedule.groupGws[6]}.`
      );
    } catch (error) {
      setErrorMsg('Could not start Champions League. Please check your admin sign-in and try again.');
      handleFirestoreError(error, OperationType.CREATE, docPath);
    } finally {
      setBusy(false);
    }
  };

  const handleRedrawFixtures = async () => {
    if (!isAdmin || !canManage || !auth.currentUser || !cloudRecord) return;
    setBusy(true);
    setErrorMsg(null);
    const docPath = `championsLeagues/${season.id}`;
    try {
      const fixturesCsv = generateRandomRoundRobinFixtures();
      await updateDoc(doc(db, 'championsLeagues', season.id), {
        fixturesCsv,
        koTieBreakers: [0, 0, 0],
        updatedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      setConfirmAction(null);
      onNotice('Champions League group fixtures re-drawn randomly.');
    } catch (error) {
      setErrorMsg('Could not re-draw fixtures. Please try again.');
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } finally {
      setBusy(false);
    }
  };

  const handleResetTournament = async () => {
    if (!isAdmin || !canManage || !auth.currentUser || !cloudRecord) return;
    setBusy(true);
    setErrorMsg(null);
    const docPath = `championsLeagues/${season.id}`;
    try {
      await deleteDoc(doc(db, 'championsLeagues', season.id));
      setConfirmAction(null);
      setFilterTeamIdx(null);
      onNotice('Champions League reset. Ready to start again whenever you choose.');
    } catch (error) {
      setErrorMsg('Could not reset Champions League. Please try again.');
      handleFirestoreError(error, OperationType.DELETE, docPath);
    } finally {
      setBusy(false);
    }
  };

  const handleSetTieBreaker = async (tieIndex: 0 | 1 | 2, val: 0 | 1 | 2) => {
    if (!isAdmin || !canManage || !auth.currentUser || !cloudRecord) return;
    setBusy(true);
    setErrorMsg(null);
    const docPath = `championsLeagues/${season.id}`;
    try {
      const nextTbs: [number, number, number] = [...cloudRecord.koTieBreakers];
      nextTbs[tieIndex] = val;
      await updateDoc(doc(db, 'championsLeagues', season.id), {
        koTieBreakers: nextTbs,
        updatedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      onNotice('Knockout tie-breaker updated.');
    } catch (error) {
      setErrorMsg('Could not save tie-breaker.');
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } finally {
      setBusy(false);
    }
  };

  // =========================================================================
  // PRE-START SETUP SCREEN
  // =========================================================================
  if (!computed) {
    const candidateGws = Array.from(
      { length: Math.min(13, 39 - startGw) },
      (_, i) => startGw + i
    );

    const getGwRole = (gw: number): { label: string; kind: 'group' | 'sf' | 'final' | 'skip' | 'none' } => {
      if (skippedGws.includes(gw)) return { label: 'Skip', kind: 'skip' };
      if (!previewSchedule) return { label: '—', kind: 'none' };
      const gIdx = previewSchedule.groupGws.indexOf(gw);
      if (gIdx !== -1) return { label: `LP${gIdx + 1}`, kind: 'group' };
      const sfIdx = previewSchedule.sfGws.indexOf(gw);
      if (sfIdx !== -1) return { label: `SF L${sfIdx + 1}`, kind: 'sf' };
      if (previewSchedule.finalGw === gw) return { label: 'FINAL', kind: 'final' };
      return { label: '—', kind: 'none' };
    };

    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white leading-none">
            Champions League
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            7-Gameweek League Phase · 2-Legged Semi-finals (Top 4) · 1-Leg Final
          </p>
        </div>

        {errorMsg && (
          <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs font-medium text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Format Overview Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              1 · League Phase (7 GWs)
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Everyone plays each other once
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Randomly allocated 1 fixture per GW. 3 pts Win, 1 pt Draw, 0 pts Loss. Level teams
              split by total FPL points scored (PF).
            </p>
          </div>

          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
              2 · Semi-finals (2 Legs)
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              1st vs 4th · 2nd vs 3rd
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Top 4 from the mini-league advance automatically. Combined FPL points over two
              gameweeks decide the finalists.
            </p>
          </div>

          <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              3 · Final (1 Leg)
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Single-GW Shootout
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Semi-final winners meet in a one-gameweek final. Scores update automatically from your
              live weekly sync.
            </p>
          </div>
        </div>

        {/* Setup & Launch Card */}
        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Tournament Schedule (10 Gameweeks)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {previewSchedule
                    ? `League Phase GW ${previewSchedule.groupGws[0]}–${previewSchedule.groupGws[6]} · Semi-finals GW ${previewSchedule.sfGws[0]} & ${previewSchedule.sfGws[1]} · Final GW ${previewSchedule.finalGw}`
                    : 'Choose an earlier start GW so all 10 rounds fit by GW 38'}
                </p>
              </div>
            </div>

            {isAdmin && canManage && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Start GW
                </label>
                <select
                  value={startGw}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    setStartGw(nextStart);
                    setSkippedGws((prev) => prev.filter((g) => g > nextStart));
                  }}
                  aria-label="Champions League start gameweek"
                  className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#131C2E] border border-slate-300 dark:border-slate-700 text-xs font-mono-num font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {Array.from({ length: 29 }, (_, i) => i + 1).map((gw) => (
                    <option key={gw} value={gw}>
                      GW {gw}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Interactive GW Pills (admin can click any GW to skip a blank GW) */}
            <div className="space-y-2">
              {isAdmin && canManage && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Tap a gameweek below to skip it (e.g. a blank gameweek).</span>
                  {skippedGws.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSkippedGws([])}
                      className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                    >
                      Clear skips
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {candidateGws.map((gw) => {
                  const role = getGwRole(gw);
                  if (role.kind === 'none' && !skippedGws.includes(gw)) return null;
                  const interactive = isAdmin && canManage && gw !== startGw;
                  return (
                    <button
                      key={gw}
                      type="button"
                      disabled={!interactive}
                      onClick={() => interactive && toggleSkipGw(gw)}
                      className={`min-w-[66px] px-2.5 py-2 rounded-xl border text-center transition-all shrink-0 ${
                        role.kind === 'skip'
                          ? 'bg-slate-100 dark:bg-slate-900 border-dashed border-slate-300 dark:border-slate-700 text-slate-400 line-through'
                          : role.kind === 'final'
                          ? 'bg-amber-500/12 border-amber-500/40 text-amber-800 dark:text-amber-300'
                          : role.kind === 'sf'
                          ? 'bg-sky-500/12 border-sky-500/40 text-sky-800 dark:text-sky-300'
                          : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-300'
                      } ${interactive ? 'hover:brightness-95 dark:hover:brightness-110 cursor-pointer' : ''}`}
                    >
                      <div className="font-mono-num text-xs font-bold">GW {gw}</div>
                      <div className="text-[10px] font-semibold opacity-85 mt-0.5">
                        {role.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Start CTA */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {season.playedGws < startGw - 1
                    ? `Currently on GW ${season.playedGws} — ready for GW ${startGw} launch`
                    : `Ready to start Champions League for GW ${startGw}`}
                </div>
                <div>
                  Clicking Start randomly draws all 28 group fixtures across 7 gameweeks and saves
                  them live for everyone.
                </div>
              </div>

              {isAdmin && canManage ? (
                <button
                  type="button"
                  disabled={busy || !previewSchedule || !hasEightTeams}
                  onClick={handleStartChampionsLeague}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 transition-all whitespace-nowrap shrink-0 shadow-xs"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  <span>Start Champions League</span>
                </button>
              ) : (
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0E1627] border border-slate-200 dark:border-slate-800">
                  Admin launches draw in GW {startGw}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE TOURNAMENT VIEW (TABLE + FIXTURES + KNOCKOUTS)
  // =========================================================================
  const { record, rounds, standings, groupRoundsPlayed, groupComplete, sf1, sf2, finalTie, champion, runnerUp } =
    computed;

  const statusText = champion
    ? `Winner: ${champion.team}`
    : groupComplete
    ? 'Knockout Stage Live'
    : groupRoundsPlayed > 0
    ? `League Phase · ${groupRoundsPlayed}/7 Rounds Played`
    : `Draw Complete · Starts GW ${record.groupGws[0]}`;

  const visibleRounds =
    filterTeamIdx !== null
      ? rounds
      : selectedRoundIdx === 'all'
      ? rounds
      : rounds[selectedRoundIdx]
      ? [rounds[selectedRoundIdx]]
      : rounds;

  const filteredTeamName = filterTeamIdx !== null ? record.teams[filterTeamIdx] : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center flex-wrap gap-2">
            <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white leading-none">
              Champions League
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              {statusText}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            League Phase GW {record.groupGws[0]}–{record.groupGws[6]} · 2-Legged SFs GW{' '}
            {record.sfGws[0]} &amp; {record.sfGws[1]} · 1-Leg Final GW {record.finalGw}
          </p>
        </div>

        {/* Admin Actions: Re-draw / Reset */}
        {isAdmin && canManage && (
          <div className="flex items-center flex-wrap gap-2 self-start">
            {confirmAction ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/12 border border-amber-500/40 text-xs">
                <span className="font-semibold text-amber-800 dark:text-amber-200">
                  {confirmAction === 'redraw'
                    ? 'Generate brand new random fixtures?'
                    : 'Reset back to pre-start screen?'}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={
                    confirmAction === 'redraw' ? handleRedrawFixtures : handleResetTournament
                  }
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-500 disabled:opacity-50"
                >
                  {busy ? 'Working...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmAction(null)}
                  className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  aria-label="Cancel action"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmAction('redraw')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Re-draw</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmAction('reset')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:border-rose-500 inline-flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Champion Celebration Banner */}
      {champion && (
        <div className="px-4 py-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-sky-500/15 border border-amber-500/40 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Champions League Winner
              </div>
              <div className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                {champion.team}{' '}
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  ({champion.mgr})
                </span>
              </div>
            </div>
          </div>
          {runnerUp && (
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Runner-up: <strong className="text-slate-900 dark:text-white">{runnerUp.team}</strong>
            </div>
          )}
        </div>
      )}

      {/* SECTION 1: LEAGUE PHASE MINI-LEAGUE TABLE */}
      <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                League Phase Table
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                3 pts Win · 1 pt Draw · 0 pts Loss · Tie-breaker: Total Points Scored (PF)
              </p>
            </div>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Tap a team to view their 7 fixtures
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-[#0F1728]/60">
                <th className="pl-4 pr-2 py-2.5 text-left font-semibold w-8">#</th>
                <th className="px-2 py-2.5 text-left font-semibold">Team</th>
                <th className="px-2 py-2.5 text-right font-semibold">P</th>
                <th className="px-2 py-2.5 text-right font-semibold">W</th>
                <th className="px-2 py-2.5 text-right font-semibold">D</th>
                <th className="px-2 py-2.5 text-right font-semibold">L</th>
                <th
                  className="px-2.5 py-2.5 text-right font-semibold"
                  title="Total FPL points scored across League Phase gameweeks (Tie-breaker)"
                >
                  PF
                </th>
                <th className="pl-2.5 pr-4 py-2.5 text-right font-bold text-slate-700 dark:text-slate-200">
                  Pts
                </th>
                <th className="px-3 py-2.5 text-right font-semibold hidden md:table-cell">Form</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((row, idx) => {
                const mgrObj = season.managers[row.colIndex];
                const isPinned = Boolean(
                  pinnedManager && (mgrObj?.name === pinnedManager || row.mgr === pinnedManager)
                );
                const isFiltered = filterTeamIdx === row.teamIdx;
                const isCutoff = idx === 3;
                return (
                  <tr
                    key={row.teamIdx}
                    onClick={() =>
                      setFilterTeamIdx((prev) => (prev === row.teamIdx ? null : row.teamIdx))
                    }
                    className={`cursor-pointer transition-colors ${
                      isCutoff
                        ? 'border-b-2 border-dashed border-emerald-500/60 dark:border-emerald-400/50'
                        : 'border-b border-slate-200/70 dark:border-slate-800/60'
                    } ${
                      isFiltered
                        ? 'bg-sky-50/90 dark:bg-sky-500/12'
                        : isPinned
                        ? 'bg-emerald-50/75 dark:bg-emerald-500/[0.07]'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/35'
                    }`}
                  >
                    <td className="pl-4 pr-2 py-3 font-mono-num">
                      <span
                        className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-bold ${
                          row.qualified
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {row.team}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {row.mgr}
                          </div>
                        </div>
                        {isPinned && (
                          <Pin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                      {row.played}
                    </td>
                    <td className="px-2 py-3 text-right font-mono-num text-slate-700 dark:text-slate-200">
                      {row.won}
                    </td>
                    <td className="px-2 py-3 text-right font-mono-num text-slate-500 dark:text-slate-400">
                      {row.drawn}
                    </td>
                    <td className="px-2 py-3 text-right font-mono-num text-slate-500 dark:text-slate-400">
                      {row.lost}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                      {row.pointsFor}
                    </td>
                    <td className="pl-2.5 pr-4 py-3 text-right font-mono-num font-bold text-base text-slate-900 dark:text-white">
                      {row.tablePoints}
                    </td>
                    <td className="px-3 py-3 text-right hidden md:table-cell">
                      <div className="inline-flex items-center gap-1 justify-end">
                        {row.form.length === 0 ? (
                          <span className="text-[11px] text-slate-400">—</span>
                        ) : (
                          row.form.slice(-5).map((res, fIdx) => (
                            <span
                              key={fIdx}
                              className={`w-5 h-5 rounded text-[10px] font-bold inline-flex items-center justify-center ${
                                res === 'W'
                                  ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                                  : res === 'D'
                                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {res}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-[#0E1627]/70 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/35 border border-emerald-500/60" />
            <span>Top 4 qualify for 2-legged Semi-finals (1st vs 4th · 2nd vs 3rd)</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <RefreshCw className="w-3 h-3" />
            <span>Scores auto-populate from synced GWs</span>
          </span>
        </div>
      </section>

      {/* SECTION 2: KNOCKOUT STAGE (2-LEGGED SFs -> 1-LEG FINAL) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Knockout Stage
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {groupComplete
                ? 'Top 4 confirmed — Semi-finals over 2 legs, Final over 1 leg'
                : groupRoundsPlayed > 0
                ? 'Projected pairings based on current League Phase standings'
                : `Top 4 after GW ${record.groupGws[6]} advance automatically`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
          {/* Semi-finals column */}
          <div className="space-y-3">
            <KnockoutTieCard
              tie={sf1}
              isAdmin={Boolean(isAdmin && canManage)}
              busy={busy}
              onSetTieBreaker={handleSetTieBreaker}
            />
            <KnockoutTieCard
              tie={sf2}
              isAdmin={Boolean(isAdmin && canManage)}
              busy={busy}
              onSetTieBreaker={handleSetTieBreaker}
            />
          </div>

          {/* Final column */}
          <div>
            <KnockoutTieCard
              tie={finalTie}
              isAdmin={Boolean(isAdmin && canManage)}
              busy={busy}
              onSetTieBreaker={handleSetTieBreaker}
            />
          </div>
        </div>
      </section>

      {/* SECTION 3: GROUP STAGE FIXTURES (7 ROUNDS) */}
      <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              League Phase Fixtures
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              7 rounds · every team plays every opponent once
            </p>
          </div>

          {filteredTeamName ? (
            <button
              type="button"
              onClick={() => setFilterTeamIdx(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/35 text-xs font-semibold text-sky-700 dark:text-sky-300"
            >
              <Filter className="w-3 h-3" />
              <span>{filteredTeamName} (7 matches)</span>
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                onClick={() => setSelectedRoundIdx('all')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  selectedRoundIdx === 'all'
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-bold'
                    : 'bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All
              </button>
              {rounds.map((r) => {
                const active = selectedRoundIdx === r.roundIndex;
                return (
                  <button
                    key={r.roundIndex}
                    type="button"
                    onClick={() => setSelectedRoundIdx(r.roundIndex)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono-num font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-bold'
                        : r.played
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                        : 'bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    GW {r.gw}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 space-y-5">
          {visibleRounds.map((round) => {
            const matchesToShow =
              filterTeamIdx !== null
                ? round.matches.filter(
                    (m) => m.teamAIdx === filterTeamIdx || m.teamBIdx === filterTeamIdx
                  )
                : round.matches;

            return (
              <div key={round.roundIndex} className="space-y-2.5">
                <div className="flex items-center justify-between text-xs px-0.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Round {round.roundNumber} · GW {round.gw}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      round.played
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {round.played ? 'Played' : 'Upcoming'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {matchesToShow.map((m) => (
                    <div
                      key={`${m.roundIndex}-${m.matchIndex}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0E1627]/75 overflow-hidden divide-y divide-slate-200/70 dark:divide-slate-800/70"
                    >
                      {/* Side A */}
                      <div
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                          m.winner === 'a' ? 'bg-emerald-50/90 dark:bg-emerald-500/[0.08]' : ''
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span
                            className={`text-xs sm:text-sm truncate ${
                              m.winner === 'b'
                                ? 'text-slate-500 dark:text-slate-400 font-medium'
                                : 'text-slate-900 dark:text-white font-semibold'
                            }`}
                          >
                            {m.teamA}
                          </span>
                          {m.winner === 'a' && (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <span
                          className={`font-mono-num text-sm font-bold shrink-0 ${
                            m.winner === 'a'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : m.winner === 'b'
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {m.scoreA !== null ? m.scoreA : '—'}
                        </span>
                      </div>

                      {/* Side B */}
                      <div
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                          m.winner === 'b' ? 'bg-emerald-50/90 dark:bg-emerald-500/[0.08]' : ''
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span
                            className={`text-xs sm:text-sm truncate ${
                              m.winner === 'a'
                                ? 'text-slate-500 dark:text-slate-400 font-medium'
                                : 'text-slate-900 dark:text-white font-semibold'
                            }`}
                          >
                            {m.teamB}
                          </span>
                          {m.winner === 'b' && (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {m.winner === 'draw' && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              Draw
                            </span>
                          )}
                          <span
                            className={`font-mono-num text-sm font-bold ${
                              m.winner === 'b'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : m.winner === 'a'
                                ? 'text-slate-400 dark:text-slate-500'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {m.scoreB !== null ? m.scoreB : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
