import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardEdit,
  Info,
  Lock,
  Plus,
  RefreshCw,
  Settings2,
  Target,
  TrendingDown,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import {
  LivePlTeamRow,
  PREDICTION_POINTS_BY_DIFF,
  PREDICTION_SEASONS,
  PREDICTION_SEASON_IDS,
} from '../data/predictionsData';
import { SeasonId } from '../data/seasonsData';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { ComputedSeason, ordinal } from '../utils/calculations';
import {
  CloudPredictionEntry,
  CloudPredictionSeasonConfig,
  LivePlTableSnapshot,
  ResolvedPredictionSeason,
  computePredictionResults,
  fetchLivePremierLeagueTable,
  loadCachedPlTable,
  resolvePredictionSeason,
} from '../utils/predictions';

type SubView = 'matrix' | 'manager' | 'clubs';

interface PredictionsViewProps {
  season: ComputedSeason;
  cloudPredictionConfig: CloudPredictionSeasonConfig | null;
  cloudPredictionEntries: CloudPredictionEntry[];
  availablePredictionSeasonIds: SeasonId[];
  pinnedManager: string | null;
  isAdmin: boolean;
  notice?: string | null;
  onJumpToSeason: (season: SeasonId) => void;
  onOpenSetup: () => void;
  onOpenEntry: (participantName?: string) => void;
  onNotice?: (message: string) => void;
}

function logFirestorePermissionError(
  error: unknown,
  operationType: OperationType,
  path: string
) {
  try {
    handleFirestoreError(error, operationType, path);
  } catch {
    // handleFirestoreError logs diagnostic context before throwing
  }
}

function getScoreBadgeClasses(pts: number): string {
  if (pts === 100) {
    return 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold ring-1 ring-inset ring-emerald-500/40';
  }
  if (pts >= 80) {
    return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 font-semibold';
  }
  if (pts >= 58) {
    return 'bg-sky-500/10 text-sky-700 dark:text-sky-300 font-medium';
  }
  if (pts >= 32) {
    return 'bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300';
  }
  if (pts >= 16) {
    return 'bg-amber-500/12 text-amber-700 dark:text-amber-300';
  }
  return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 font-medium';
}

function getZoneAccent(pos: number): string {
  if (pos === 1) return 'border-l-2 border-l-amber-400';
  if (pos <= 4) return 'border-l-2 border-l-emerald-500/70';
  if (pos === 5) return 'border-l-2 border-l-sky-500/70';
  if (pos >= 18) return 'border-l-2 border-l-rose-500/70';
  return 'border-l-2 border-l-transparent';
}

export function PredictionsView({
  season,
  cloudPredictionConfig,
  cloudPredictionEntries,
  availablePredictionSeasonIds,
  pinnedManager,
  isAdmin,
  notice,
  onJumpToSeason,
  onOpenSetup,
  onOpenEntry,
  onNotice,
}: PredictionsViewProps) {
  const resolved: ResolvedPredictionSeason | null = useMemo(
    () => resolvePredictionSeason(season.id, cloudPredictionConfig, cloudPredictionEntries),
    [season.id, cloudPredictionConfig, cloudPredictionEntries]
  );

  const [subView, setSubView] = useState<SubView>('matrix');
  const [selectedManagerName, setSelectedManagerName] = useState<string>('');
  const [showScoringKey, setShowScoringKey] = useState(false);
  const [togglingLock, setTogglingLock] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);

  // Live PL standings snapshot for live-eligible seasons (26/27 and future cloud seasons)
  const [liveSnapshot, setLiveSnapshot] = useState<LivePlTableSnapshot | null>(null);
  const [fetchingLive, setFetchingLive] = useState(false);
  const [liveSeasonNotStarted, setLiveSeasonNotStarted] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const refreshLiveTable = useCallback(async () => {
    if (!resolved || !resolved.isLiveEligible) return;
    setFetchingLive(true);
    setFetchError(null);
    setLiveSeasonNotStarted(false);

    try {
      const snap = await fetchLivePremierLeagueTable(resolved.teams);
      setLiveSnapshot(snap);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('different Premier League season roster')) {
        // E.g. user set up 27/28 in summer while live PL API is still showing 26/27
        setLiveSnapshot(null);
        setLiveSeasonNotStarted(true);
      } else if (resolved.seasonId === '2627') {
        const cached = loadCachedPlTable();
        if (cached) {
          setLiveSnapshot(cached);
        } else if (resolved.seasonData.fallbackLiveTable) {
          setLiveSnapshot({
            rows: resolved.seasonData.fallbackLiveTable,
            seasonName: '2026-27 Premier League',
            fetchedAt: 0,
            source: 'fallback',
          });
        }
        setFetchError('Live sync unavailable — showing latest saved PL standings.');
      } else {
        setLiveSnapshot(null);
        setLiveSeasonNotStarted(true);
      }
    } finally {
      setFetchingLive(false);
    }
  }, [resolved]);

  useEffect(() => {
    setLockError(null);
    setFetchError(null);
    setLiveSeasonNotStarted(false);

    if (!resolved || !resolved.isLiveEligible) {
      setLiveSnapshot(null);
      return;
    }

    if (resolved.seasonId === '2627') {
      const cached = loadCachedPlTable();
      if (cached) {
        setLiveSnapshot(cached);
      } else if (resolved.seasonData.fallbackLiveTable) {
        setLiveSnapshot({
          rows: resolved.seasonData.fallbackLiveTable,
          seasonName: '2026-27 Premier League',
          fetchedAt: 0,
          source: 'fallback',
        });
      }
    } else {
      setLiveSnapshot(null);
    }

    void refreshLiveTable();
  }, [resolved?.seasonId, resolved?.isLiveEligible, refreshLiveTable]);

  // Reset selected manager when switching prediction seasons
  useEffect(() => {
    if (!resolved) return;
    const submittedNames = resolved.seasonData.managers.map((m) => m.name);
    const pinnedMatch = submittedNames.find((n) => n === pinnedManager);
    setSelectedManagerName(pinnedMatch ?? submittedNames[0] ?? '');
  }, [resolved?.seasonId, resolved?.seasonData.managers.length, pinnedManager]);

  const activeLiveRows: LivePlTeamRow[] | undefined =
    resolved?.isLiveEligible
      ? liveSnapshot?.rows ??
        (resolved.seasonId === '2627' ? resolved.seasonData.fallbackLiveTable : undefined)
      : undefined;

  const hasLiveActualTable = Boolean(
    !resolved?.isLiveEligible || (activeLiveRows && activeLiveRows.length === 20)
  );

  const computed = useMemo(() => {
    if (!resolved) return null;
    return computePredictionResults(resolved.seasonData, activeLiveRows);
  }, [resolved, activeLiveRows]);

  const handleToggleLock = async () => {
    if (!isAdmin || !resolved) return;
    const uid = auth.currentUser?.uid;
    if (!uid) return;

    const nextLocked = !resolved.locked;
    const docPath = `predictionSeasons/${resolved.seasonId}`;
    const ref = doc(db, 'predictionSeasons', resolved.seasonId);

    setTogglingLock(true);
    setLockError(null);
    let opType: OperationType = OperationType.UPDATE;
    try {
      const existingSnap = await getDoc(ref);
      const existsInCloud = existingSnap.exists();
      opType = existsInCloud ? OperationType.UPDATE : OperationType.CREATE;

      if (existsInCloud) {
        await updateDoc(ref, {
          locked: nextLocked,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          seasonId: resolved.seasonId,
          shortLabel: resolved.shortLabel,
          title: resolved.title,
          participants: resolved.participants,
          teams: resolved.teams,
          locked: nextLocked,
          visibility: 'public',
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      onNotice?.(
        nextLocked
          ? `${resolved.shortLabel} predictions locked — no further edits allowed.`
          : `${resolved.shortLabel} predictions unlocked — players can now enter their tables.`
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, opType, docPath);
      }
      setLockError(msg || 'Could not update lock state.');
    } finally {
      setTogglingLock(false);
    }
  };

  // Empty state for seasons without predictions yet (with Admin Setup CTA for custom/new seasons!)
  if (!resolved || !computed) {
    const canSetupThisSeason =
      isAdmin && (season.config.isCustom || Number(season.id) >= 2627);
    const jumpIds = availablePredictionSeasonIds.length
      ? availablePredictionSeasonIds
      : PREDICTION_SEASON_IDS;

    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
            {season.config.shortLabel} PL Predictions
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            Pre-season 1–20 Premier League table predictions scored against the live PL table
          </p>
        </div>

        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center text-slate-500 dark:text-slate-400">
            <Target className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              No predictions set up for {season.config.shortLabel} yet
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {canSetupThisSeason
                ? `Add the people taking part and confirm the 20 Premier League clubs for ${season.config.shortLabel} so players can submit their predictions.`
                : 'Select a season with prediction results below.'}
            </p>
          </div>
          <div className="flex items-center justify-center flex-wrap gap-2 pt-1">
            {canSetupThisSeason && (
              <button
                type="button"
                onClick={onOpenSetup}
                className="min-h-[42px] px-5 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-500 dark:hover:bg-emerald-400 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Set Up {season.config.shortLabel} Predictions</span>
              </button>
            )}
            {jumpIds.map((sid) => {
              const label =
                PREDICTION_SEASONS[sid]?.shortLabel ??
                `${sid.slice(0, 2)}/${sid.slice(2, 4)}`;
              return (
                <button
                  key={sid}
                  type="button"
                  onClick={() => onJumpToSeason(sid)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  View {label} Predictions
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const playersCanEdit = !resolved.locked;
  const activeManagerDetail =
    computed.managers.find((m) => m.name === selectedManagerName) ?? computed.managers[0];

  const biggestOverachiever = [...computed.clubBreakdown]
    .filter((c) => c.deltaFromConsensus !== null)
    .sort((a, b) => (b.deltaFromConsensus ?? 0) - (a.deltaFromConsensus ?? 0))[0];

  const biggestFlop = [...computed.clubBreakdown]
    .filter((c) => c.deltaFromConsensus !== null)
    .sort((a, b) => (a.deltaFromConsensus ?? 0) - (b.deltaFromConsensus ?? 0))[0];

  const mostPredictable = [...computed.clubBreakdown].sort(
    (a, b) => b.totalPointsEarned - a.totalPointsEarned
  )[0];

  const liveMatchday = activeLiveRows
    ? Math.max(...activeLiveRows.map((r) => r.gp))
    : null;

  return (
    <div className="space-y-6">
      {/* Header & Admin Lock / Live Sync Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="flex items-center flex-wrap gap-2.5">
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
              {resolved.shortLabel} PL Predictions
            </h1>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                resolved.locked
                  ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {resolved.locked ? (
                <>
                  <Lock className="w-3 h-3" />
                  <span>Locked</span>
                </>
              ) : (
                <>
                  <Unlock className="w-3 h-3" />
                  <span>Open for Entries</span>
                </>
              )}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 flex items-center flex-wrap gap-x-2 gap-y-0.5">
            {resolved.isLiveEligible ? (
              hasLiveActualTable ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Auto-scored against live Premier League table
                  </span>
                  {liveMatchday ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">PL Matchday {liveMatchday}</span>
                    </>
                  ) : null}
                </>
              ) : (
                <span>
                  Pre-season · Live PL scoring activates automatically once {resolved.shortLabel} kicks off
                </span>
              )
            ) : (
              <span>Final end-of-season results · {resolved.seasonData.managers.length} managers</span>
            )}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {/* Player CTA when unlocked */}
          {playersCanEdit && (
            <button
              type="button"
              onClick={() => onOpenEntry()}
              className="min-h-[38px] px-4 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-500 dark:hover:bg-emerald-400 transition-colors"
            >
              <ClipboardEdit className="w-3.5 h-3.5" />
              <span>Enter Predictions</span>
            </button>
          )}

          {/* Admin-only Lock / Unlock toggle + Edit Setup */}
          {isAdmin && (
            <>
              <button
                type="button"
                disabled={togglingLock}
                onClick={() => void handleToggleLock()}
                className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                  resolved.locked
                    ? 'bg-amber-500/15 border-amber-500/45 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
                    : 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-950 hover:opacity-90'
                }`}
              >
                {resolved.locked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{togglingLock ? 'Updating...' : 'Unlock Predictions'}</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>{togglingLock ? 'Updating...' : 'Lock Predictions'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenSetup}
                className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Edit Setup</span>
              </button>
            </>
          )}

          {resolved.isLiveEligible && (
            <button
              type="button"
              disabled={fetchingLive}
              onClick={() => void refreshLiveTable()}
              className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fetchingLive ? 'animate-spin' : ''}`} />
              <span>{fetchingLive ? 'Syncing...' : 'Refresh PL'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowScoringKey((v) => !v)}
            className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131C2E] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Info className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Scoring</span>
            {showScoringKey ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {lockError && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-300">
          {lockError}
        </div>
      )}

      {fetchError && resolved.isLiveEligible && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-300">
          {fetchError}
        </div>
      )}

      {/* Open Submissions Tracker Card (shown whenever Unlocked, or when participants are still pending) */}
      {(playersCanEdit || resolved.pendingParticipants.length > 0) && (
        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {playersCanEdit
                  ? 'Predictions Open — Select Your Name to Submit or Edit'
                  : 'Participant Submissions'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {resolved.seasonData.managers.length} of {resolved.participants.length} submitted
                {playersCanEdit
                  ? ' · Edits will be disabled once the admin locks predictions'
                  : ' · Locked by admin'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {resolved.participants.map((name) => {
              const submitted = Boolean(resolved.submittedByParticipant[name]);
              const canEditRow = playersCanEdit;
              return (
                <button
                  key={name}
                  type="button"
                  disabled={!canEditRow}
                  onClick={() => canEditRow && onOpenEntry(name)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-all ${
                    submitted
                      ? canEditRow
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 cursor-default'
                      : canEditRow
                      ? 'bg-amber-500/10 border-amber-500/45 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20'
                      : 'bg-slate-50 dark:bg-[#0F1728] border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-default'
                  }`}
                >
                  {submitted ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                  )}
                  <span>{name}</span>
                  <span className="text-[10px] font-normal opacity-75">
                    {submitted ? (canEditRow ? 'Edit' : 'Done') : canEditRow ? 'Enter' : 'Pending'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Scoring Key */}
      {showScoringKey && (
        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Points Per Team (By Positions Off Actual Table)
            </h2>
            <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              Max possible: 2,000 pts
            </span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {PREDICTION_POINTS_BY_DIFF.map((pts, diff) => (
              <div
                key={diff}
                className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0F1728] border border-slate-200/80 dark:border-slate-800 text-center"
              >
                <div className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                  {diff === 0 ? 'Exact' : `±${diff}`}
                </div>
                <div className="font-mono-num text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                  {pts}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* No submissions yet empty state */}
      {computed.managers.length === 0 ? (
        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Waiting for the first prediction table!
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {playersCanEdit
              ? 'Tap any participant name above or click Enter Predictions to rank all 20 Premier League clubs.'
              : 'Predictions are currently locked. Unlock them as admin when you are ready to collect entries.'}
          </p>
        </div>
      ) : (
        <>
          {/* Section 1: Ranked Predictions Leaderboard (when live/actual table is active) */}
          {hasLiveActualTable ? (
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
                  Predictions Standings
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Tap a manager to inspect all 20 picks
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                {computed.managers.map((mgr) => {
                  const isLeader = mgr.rank === 1;
                  const isPinned = pinnedManager === mgr.name;
                  return (
                    <button
                      key={mgr.name}
                      type="button"
                      onClick={() => {
                        setSelectedManagerName(mgr.name);
                        setSubView('manager');
                      }}
                      className={`text-left p-2.5 sm:p-3.5 rounded-xl border transition-all hover:border-emerald-400/60 dark:hover:border-emerald-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                        isLeader
                          ? 'bg-emerald-50/70 dark:bg-emerald-500/[0.08] border-emerald-300/80 dark:border-emerald-500/35'
                          : isPinned
                          ? 'bg-white dark:bg-[#131C2E] border-sky-400/60 dark:border-sky-500/40'
                          : 'bg-white dark:bg-[#131C2E] border-slate-200 dark:border-slate-800/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5 sm:gap-2.5">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <span
                            className={`font-mono-num text-[10px] sm:text-xs font-bold w-6 h-6 sm:w-7 sm:h-7 rounded-md flex items-center justify-center shrink-0 ${
                              isLeader
                                ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {ordinal(mgr.rank)}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
                              {mgr.name}
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-mono-num text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {isLeader ? 'Leader' : `-${mgr.gapToLeader} pts`}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-base sm:text-xl font-bold text-slate-900 dark:text-white leading-none">
                            {mgr.totalPoints.toLocaleString()}
                          </div>
                          <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                            pts
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 grid grid-cols-3 gap-1 text-center">
                        <div>
                          <div className="font-mono-num text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-400 leading-tight">
                            {mgr.exactHits}
                          </div>
                          <div className="text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400">
                            Exact
                          </div>
                        </div>
                        <div>
                          <div className="font-mono-num text-[11px] sm:text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight">
                            {mgr.withinOne}
                          </div>
                          <div className="text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400">
                            <span className="sm:hidden">±1</span>
                            <span className="hidden sm:inline">Within ±1</span>
                          </div>
                        </div>
                        <div>
                          <div className="font-mono-num text-[11px] sm:text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight">
                            ±{mgr.avgAbsDiff.toFixed(1)}
                          </div>
                          <div className="text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400">
                            <span className="sm:hidden">Avg</span>
                            <span className="hidden sm:inline">Avg Miss</span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : liveSeasonNotStarted ? (
            <div className="px-4 py-3 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-800 dark:text-sky-200">
              {resolved.shortLabel} Premier League matches haven&apos;t started yet — all submitted tables and the Group Average consensus table are shown below, and points will score automatically once the live PL table updates.
            </div>
          ) : null}

          {/* Sub-view Switcher */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div
              className="inline-flex p-1 rounded-xl bg-slate-200/80 dark:bg-[#0E1627] border border-slate-200 dark:border-slate-800"
              role="tablist"
              aria-label="Predictions view mode"
            >
              {(
                [
                  { id: 'matrix', label: 'Results Sheet' },
                  { id: 'manager', label: 'By Manager' },
                  {
                    id: 'clubs',
                    label: resolved.isLiveEligible ? 'Live PL & Clubs' : 'Actual Table & Clubs',
                  },
                ] as { id: SubView; label: string }[]
              ).map((tab) => {
                const active = subView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSubView(tab.id)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#1A2640] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {hasLiveActualTable && (
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-emerald-500" />
                  100 / 80
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-sky-500" />
                  68 / 58
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-amber-500" />
                  27–16
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-rose-500" />
                  ≤13
                </span>
              </div>
            )}
          </div>

          {/* VIEW 1: Exact Spreadsheet Results Matrix */}
          {subView === 'matrix' && (
            <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      <th className="sticky left-0 z-20 bg-slate-50 dark:bg-[#0E1627] px-2.5 py-3 text-center font-mono-num font-bold w-9 border-r border-slate-200 dark:border-slate-800">
                        #
                      </th>
                      {(hasLiveActualTable ? computed.managers : computed.managersByCol).map((mgr) => (
                        <th
                          key={mgr.name}
                          colSpan={2}
                          className={`px-2.5 py-3 text-left font-bold border-r border-slate-200/80 dark:border-slate-800/80 whitespace-nowrap ${
                            hasLiveActualTable && mgr.rank === 1
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedManagerName(mgr.name);
                              setSubView('manager');
                            }}
                            className="hover:underline inline-flex items-center gap-1.5"
                          >
                            <span>{mgr.name}</span>
                            {hasLiveActualTable && (
                              <span className="font-mono-num text-[10px] font-medium opacity-70">
                                ({ordinal(mgr.rank)})
                              </span>
                            )}
                          </button>
                        </th>
                      ))}
                      <th
                        colSpan={2}
                        className="px-2.5 py-3 text-left font-bold text-slate-700 dark:text-slate-300 border-r border-slate-200/80 dark:border-slate-800/80 whitespace-nowrap"
                      >
                        Group Avg
                      </th>
                      {hasLiveActualTable && (
                        <th
                          colSpan={2}
                          className="px-2.5 py-3 text-left font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
                        >
                          {resolved.isLiveEligible ? 'Live PL' : 'Actual PL'}
                        </th>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                    {Array.from({ length: 20 }, (_, rowIdx) => {
                      const pos = rowIdx + 1;
                      const consensus = computed.consensusTable[rowIdx];
                      const actualRow = computed.clubBreakdown[rowIdx];

                      return (
                        <tr
                          key={pos}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td
                            className={`sticky left-0 z-10 bg-white dark:bg-[#131C2E] px-2.5 py-2 text-center font-mono-num font-bold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 ${getZoneAccent(
                              pos
                            )}`}
                          >
                            {pos}
                          </td>

                          {(hasLiveActualTable ? computed.managers : computed.managersByCol).map((mgr) => {
                            const pick = mgr.picks[rowIdx];
                            return (
                              <td
                                key={`${mgr.name}-pair-${pos}`}
                                colSpan={2}
                                className="px-2 py-1.5 border-r border-slate-200/60 dark:border-slate-800/60 whitespace-nowrap"
                              >
                                <div className="flex items-center justify-between gap-2 min-w-[122px]">
                                  <span
                                    className="text-slate-800 dark:text-slate-200 truncate max-w-[96px]"
                                    title={
                                      hasLiveActualTable
                                        ? `${pick.team} — Actual: ${
                                            pick.actualPos ? ordinal(pick.actualPos) : '—'
                                          } (${pick.points} pts)`
                                        : pick.team
                                    }
                                  >
                                    {pick.team}
                                  </span>
                                  {hasLiveActualTable && (
                                    <span
                                      className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded min-w-[30px] text-center ${getScoreBadgeClasses(
                                        pick.points
                                      )}`}
                                    >
                                      {pick.points}
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          })}

                          {/* Group Average Predicted Column */}
                          <td
                            colSpan={2}
                            className="px-2 py-1.5 border-r border-slate-200/60 dark:border-slate-800/60 bg-slate-50/60 dark:bg-[#0F1728]/50 whitespace-nowrap"
                          >
                            {consensus && (
                              <div className="flex items-center justify-between gap-2 min-w-[116px]">
                                <span className="text-slate-700 dark:text-slate-300 truncate max-w-[88px]">
                                  {consensus.team}
                                </span>
                                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                                  {consensus.avgPredictedPos.toFixed(1)}
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Actual PL Table Column */}
                          {hasLiveActualTable && (
                            <td
                              colSpan={2}
                              className="px-2.5 py-1.5 bg-emerald-50/40 dark:bg-emerald-500/[0.04] whitespace-nowrap"
                            >
                              {actualRow && (
                                <div className="flex items-center justify-between gap-2 min-w-[136px]">
                                  <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[96px]">
                                    {actualRow.team}
                                  </span>
                                  <span
                                    className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400"
                                    title={`Total group prediction points earned on ${actualRow.team}: ${actualRow.totalPointsEarned}`}
                                  >
                                    {actualRow.liveStats
                                      ? `${actualRow.liveStats.pts}p`
                                      : `${actualRow.totalPointsEarned}`}
                                  </span>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>

                  {hasLiveActualTable && (
                    <tfoot>
                      <tr className="bg-slate-100 dark:bg-[#0E1627] border-t-2 border-slate-300 dark:border-slate-700 font-bold">
                        <td className="sticky left-0 z-10 bg-slate-100 dark:bg-[#0E1627] px-2.5 py-3 text-center text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                          Tot
                        </td>
                        {(hasLiveActualTable ? computed.managers : computed.managersByCol).map((mgr) => (
                          <td
                            key={`tot-${mgr.name}`}
                            colSpan={2}
                            className={`px-2.5 py-3 font-mono-num text-sm border-r border-slate-200/80 dark:border-slate-800/80 ${
                              mgr.rank === 1
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span>{mgr.totalPoints.toLocaleString()}</span>
                              <span className="text-[10px] font-sans font-semibold opacity-70">
                                {ordinal(mgr.rank)}
                              </span>
                            </div>
                          </td>
                        ))}
                        <td
                          colSpan={2}
                          className="px-2.5 py-3 text-[11px] font-normal text-slate-500 dark:text-slate-400 border-r border-slate-200/80 dark:border-slate-800/80"
                        >
                          Avg Pos
                        </td>
                        <td
                          colSpan={2}
                          className="px-2.5 py-3 text-[11px] font-normal text-slate-500 dark:text-slate-400"
                        >
                          {resolved.isLiveEligible ? 'PL Pts' : 'Grp Pts'}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}

          {/* VIEW 2: By Manager Deep-Dive */}
          {subView === 'manager' && activeManagerDetail && (
            <div className="space-y-4">
              <div className="flex items-center flex-wrap gap-1.5">
                {computed.managers.map((m) => {
                  const active = m.name === activeManagerDetail.name;
                  return (
                    <button
                      key={m.name}
                      type="button"
                      onClick={() => setSelectedManagerName(m.name)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                        active
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 border-emerald-600 dark:border-emerald-500'
                          : 'bg-white dark:bg-[#131C2E] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{m.name}</span>
                      {hasLiveActualTable && (
                        <span className="font-mono-num text-[11px] opacity-80">
                          {m.totalPoints}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden">
                <div className="px-4 py-3.5 bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {activeManagerDetail.name}&apos;s {resolved.shortLabel} Table
                    </h3>
                    {hasLiveActualTable ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ordinal(activeManagerDetail.rank)} place · {activeManagerDetail.exactHits}{' '}
                        exact hits · avg ±{activeManagerDetail.avgAbsDiff.toFixed(2)} positions off
                        {activeManagerDetail.worstPick
                          ? ` · Biggest miss: ${activeManagerDetail.worstPick.team} (off by ${activeManagerDetail.worstPick.absDiff})`
                          : ''}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Submitted pre-season predictions
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {playersCanEdit && (
                      <button
                        type="button"
                        onClick={() => onOpenEntry(activeManagerDetail.name)}
                        className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Edit Table
                      </button>
                    )}
                    {hasLiveActualTable && (
                      <div className="font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
                        {activeManagerDetail.totalPoints.toLocaleString()} pts
                      </div>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                  {activeManagerDetail.picks.map((pick) => (
                    <div
                      key={pick.predictedPos}
                      className={`px-4 py-2.5 flex items-center justify-between gap-3 ${getZoneAccent(
                        pick.predictedPos
                      )}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-num text-xs font-bold text-slate-400 dark:text-slate-500 w-6 text-center shrink-0">
                          {pick.predictedPos}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {pick.team}
                          </div>
                          {hasLiveActualTable && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Actual:{' '}
                              <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-300">
                                {pick.actualPos ? ordinal(pick.actualPos) : '—'}
                              </span>
                              {pick.absDiff !== null && (
                                <span className="ml-2">
                                  {pick.absDiff === 0 ? (
                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                      Exact match!
                                    </span>
                                  ) : (
                                    <span className="font-mono-num">
                                      Off by {pick.absDiff}
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {hasLiveActualTable && (
                        <span
                          className={`font-mono-num text-xs px-2.5 py-1 rounded-lg min-w-[44px] text-center shrink-0 ${getScoreBadgeClasses(
                            pick.points
                          )}`}
                        >
                          {pick.points}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 3: Live PL Table & Club Predictability Breakdown */}
          {subView === 'clubs' && (
            <div className="space-y-4">
              {!hasLiveActualTable ? (
                <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  The live {resolved.shortLabel} Premier League table will populate here automatically once Matchday 1 begins.
                </div>
              ) : (
                <>
                  {/* Quick Storyline Highlights */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {biggestOverachiever && biggestOverachiever.deltaFromConsensus !== null && (
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>Biggest Overachiever</span>
                        </div>
                        <div className="text-base font-bold text-slate-900 dark:text-white mt-1">
                          {biggestOverachiever.team}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                          Actual {ordinal(biggestOverachiever.actualPos)} vs Avg Pred{' '}
                          {biggestOverachiever.avgPredictedPos?.toFixed(1)} (+
                          {biggestOverachiever.deltaFromConsensus.toFixed(1)})
                        </div>
                      </div>
                    )}

                    {biggestFlop && biggestFlop.deltaFromConsensus !== null && (
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                          <TrendingDown className="w-3.5 h-3.5" />
                          <span>Biggest Shock Drop</span>
                        </div>
                        <div className="text-base font-bold text-slate-900 dark:text-white mt-1">
                          {biggestFlop.team}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                          Actual {ordinal(biggestFlop.actualPos)} vs Avg Pred{' '}
                          {biggestFlop.avgPredictedPos?.toFixed(1)} (
                          {biggestFlop.deltaFromConsensus.toFixed(1)})
                        </div>
                      </div>
                    )}

                    {mostPredictable && (
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                          <Target className="w-3.5 h-3.5" />
                          <span>Most Predictable Club</span>
                        </div>
                        <div className="text-base font-bold text-slate-900 dark:text-white mt-1">
                          {mostPredictable.team}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                          {mostPredictable.totalPointsEarned} group pts (avg{' '}
                          {mostPredictable.avgPointsEarned.toFixed(0)}/mgr)
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Full Premier League Table + Predictions Comparison */}
                  <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <th className="px-3 py-3 text-center w-10">#</th>
                            <th className="px-3 py-3 text-left">Club</th>
                            {resolved.isLiveEligible && (
                              <>
                                <th className="px-2.5 py-3 text-center font-mono-num">P</th>
                                <th className="px-2.5 py-3 text-center font-mono-num hidden sm:table-cell">
                                  W-D-L
                                </th>
                                <th className="px-2.5 py-3 text-center font-mono-num">GD</th>
                                <th className="px-2.5 py-3 text-center font-mono-num text-slate-900 dark:text-white">
                                  PL Pts
                                </th>
                              </>
                            )}
                            <th className="px-3 py-3 text-right font-mono-num">Group Avg</th>
                            <th className="px-3 py-3 text-right font-mono-num">vs Pred</th>
                            <th className="px-3 py-3 text-right font-mono-num">Group Pts</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                          {computed.clubBreakdown.map((club) => {
                            const delta = club.deltaFromConsensus;
                            return (
                              <tr
                                key={club.team}
                                className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                              >
                                <td
                                  className={`px-3 py-2.5 text-center font-mono-num font-bold text-slate-500 dark:text-slate-400 ${getZoneAccent(
                                    club.actualPos
                                  )}`}
                                >
                                  {club.actualPos}
                                </td>
                                <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                  {club.team}
                                </td>
                                {resolved.isLiveEligible && (
                                  <>
                                    <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-600 dark:text-slate-400">
                                      {club.liveStats?.gp ?? '—'}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                                      {club.liveStats
                                        ? `${club.liveStats.w}-${club.liveStats.d}-${club.liveStats.l}`
                                        : '—'}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-600 dark:text-slate-300">
                                      {club.liveStats?.gd ?? '—'}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-center font-mono-num font-bold text-slate-900 dark:text-white">
                                      {club.liveStats?.pts ?? '—'}
                                    </td>
                                  </>
                                )}
                                <td className="px-3 py-2.5 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                  {club.avgPredictedPos !== null
                                    ? club.avgPredictedPos.toFixed(1)
                                    : '—'}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono-num font-semibold">
                                  {delta !== null ? (
                                    <span
                                      className={
                                        delta >= 2
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : delta <= -2
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }
                                    >
                                      {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                                  {club.totalPointsEarned}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
