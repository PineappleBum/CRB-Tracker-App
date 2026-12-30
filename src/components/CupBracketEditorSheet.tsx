import { useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { AlertCircle, Check, Download, RotateCcw, Shuffle, Trophy, X } from 'lucide-react';
import { normalizeName } from '../data/seasonsData';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { ComputedSeason } from '../utils/calculations';
import {
  BYE_TEAM,
  CUP_KEY_TO_NAME,
  CupBracketRecord,
  EditableCupKey,
  autoSyncBracketWithSeason,
  computeBracketTies,
  generateRandomCupQfDraw,
  getBaselineCupBracket,
  getCupDefaultStartGw,
  getCupMaxStartGw,
  getCupRoundSchedule,
  getScoreSlotIndex,
  getSeasonTeamOptions,
  isByeTeam,
  lookupTeamGwScore,
} from '../utils/cupBrackets';

interface CupBracketEditorSheetProps {
  open: boolean;
  season: ComputedSeason;
  cupKey: EditableCupKey | null;
  cloudCups: Partial<Record<EditableCupKey, CupBracketRecord>>;
  onSaved?: (message: string) => void;
  onClose: () => void;
}

function logFirestorePermissionError(
  error: unknown,
  operationType: OperationType,
  path: string
) {
  try {
    handleFirestoreError(error, operationType, path);
  } catch {
    // handleFirestoreError logs rich JSON context before throwing; keep UI alive to show errorMsg
  }
}

export function CupBracketEditorSheet({
  open,
  season,
  cupKey,
  cloudCups,
  onSaved,
  onClose,
}: CupBracketEditorSheetProps) {
  const [draft, setDraft] = useState<CupBracketRecord | null>(null);
  const [activeRound, setActiveRound] = useState<0 | 1 | 2>(0);
  const [pullLeg1Gw, setPullLeg1Gw] = useState<number>(9);
  const [pullLeg2Gw, setPullLeg2Gw] = useState<number>(10);
  const [pullStatus, setPullStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const teamOptions = useMemo(() => getSeasonTeamOptions(season), [season]);
  const playedGwSet = useMemo(
    () => new Set(season.gameweeks.filter((g) => g.played).map((g) => g.gw)),
    [season.gameweeks]
  );

  // Keep latest cloudCups in a ref so live snapshots never wipe an in-progress draft
  const cloudCupsRef = useRef(cloudCups);
  cloudCupsRef.current = cloudCups;

  useEffect(() => {
    if (!open || !cupKey) return;
    const source = cloudCupsRef.current[cupKey] ?? getBaselineCupBracket(season.id, cupKey);
    setDraft({
      ...source,
      seasonId: season.id,
      startGw: source.startGw ?? getCupDefaultStartGw(cupKey),
      qfTeams: [...source.qfTeams],
      scores: [...source.scores],
      tieBreakers: [...source.tieBreakers],
    });
    setActiveRound(0);
    setConfirmReset(false);
    setErrorMsg(null);
    setSavedMsg(null);
    setPullStatus(null);
  }, [open, cupKey, season.id]);

  // Sync default GW dropdowns when active round, cup, or startGw changes
  useEffect(() => {
    if (!cupKey) return;
    const schedule = getCupRoundSchedule(cupKey, draft?.startGw);
    const [g1, g2] = schedule.defaultRoundGws[activeRound];
    setPullLeg1Gw(g1);
    setPullLeg2Gw(g2);
    setPullStatus(null);
  }, [cupKey, activeRound, draft?.startGw]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !resetting) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, saving, resetting, onClose]);

  const computedTies = useMemo(
    () => (draft ? computeBracketTies(draft) : []),
    [draft]
  );

  if (!open || !cupKey || !draft) return null;

  const compName = CUP_KEY_TO_NAME[cupKey];
  const schedule = getCupRoundSchedule(cupKey, draft.startGw);
  const isTwoLegged = draft.legsPerRound === 2;
  const isInCloud = Boolean(cloudCups[cupKey]);

  const roundTies = computedTies.filter((t) => t.roundIndex === activeRound);
  const qfCompletedCount = computedTies.slice(0, 4).filter((t) => t.winnerTeam).length;
  const sfCompletedCount = computedTies.slice(4, 6).filter((t) => t.winnerTeam).length;
  const finalWinner = computedTies[6]?.winnerTeam ?? null;

  const resolveMgrShort = (team: string): string => {
    const found = teamOptions.find(
      (opt) => opt.team.toLowerCase() === team.toLowerCase()
    );
    return found ? found.manager : normalizeName(team);
  };

  const updateQfTeam = (slotIndex: number, nextTeam: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextTeams = [...prev.qfTeams];
      nextTeams[slotIndex] = nextTeam;
      return { ...prev, qfTeams: nextTeams };
    });
    setErrorMsg(null);
    setSavedMsg(null);
    setPullStatus(null);
  };

  const updateScore = (
    tieIndex: number,
    sideIndex: 0 | 1,
    legIndex: 0 | 1,
    rawInput: string
  ) => {
    const digitsOnly = rawInput.replace(/[^\d]/g, '').slice(0, 3);
    const parsed = digitsOnly === '' ? -1 : Math.min(300, Number(digitsOnly));
    const slot = getScoreSlotIndex(tieIndex, sideIndex, legIndex);

    setDraft((prev) => {
      if (!prev) return prev;
      const nextScores = [...prev.scores];
      nextScores[slot] = parsed;
      return { ...prev, scores: nextScores };
    });
    setErrorMsg(null);
    setSavedMsg(null);
  };

  const updateTieBreaker = (tieIndex: number, val: 0 | 1 | 2) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextTb = [...prev.tieBreakers];
      nextTb[tieIndex] = val;
      return { ...prev, tieBreakers: nextTb };
    });
    setErrorMsg(null);
    setSavedMsg(null);
  };

  const handlePullFromGw = () => {
    let filledCount = 0;
    const nextScores = [...draft.scores];

    roundTies.forEach((tie) => {
      if (tie.isByeTie) return;
      const sides: { sideIdx: 0 | 1; team: string }[] = [
        { sideIdx: 0, team: tie.sideATeam },
        { sideIdx: 1, team: tie.sideBTeam },
      ];

      sides.forEach(({ sideIdx, team }) => {
        if (!team || isByeTeam(team)) return;
        const s1 = lookupTeamGwScore(season, team, pullLeg1Gw);
        if (s1 !== null) {
          nextScores[getScoreSlotIndex(tie.tieIndex, sideIdx, 0)] = Math.min(300, s1);
          filledCount += 1;
        }
        if (isTwoLegged) {
          const s2 = lookupTeamGwScore(season, team, pullLeg2Gw);
          if (s2 !== null) {
            nextScores[getScoreSlotIndex(tie.tieIndex, sideIdx, 1)] = Math.min(300, s2);
            filledCount += 1;
          }
        }
      });
    });

    if (filledCount === 0) {
      const gwDesc = isTwoLegged ? `GW ${pullLeg1Gw} / ${pullLeg2Gw}` : `GW ${pullLeg1Gw}`;
      setPullStatus(
        `No saved scores found for ${gwDesc} (enter GW scores & select teams first).`
      );
      return;
    }

    setDraft((prev) => (prev ? { ...prev, scores: nextScores } : prev));
    const gwDesc = isTwoLegged ? `GW ${pullLeg1Gw} & ${pullLeg2Gw}` : `GW ${pullLeg1Gw}`;
    setPullStatus(`Pulled ${filledCount} scores from ${gwDesc}. Review & Save when ready.`);
    setErrorMsg(null);
    setSavedMsg(null);
  };

  const handleAutoSyncAllRounds = () => {
    const { record: synced, autoFilledCount } = autoSyncBracketWithSeason(draft, season);
    if (autoFilledCount === 0) {
      setPullStatus('All played round scores are already up to date (or those GWs have not been played yet).');
      return;
    }
    setDraft(synced);
    setPullStatus(
      `Synced ${autoFilledCount} score${autoFilledCount === 1 ? '' : 's'} across all played ${compName} rounds.`
    );
    setErrorMsg(null);
    setSavedMsg(null);
  };

  const handleRandomDrawQfs = () => {
    if (teamOptions.length < 4) return;
    const drawn = generateRandomCupQfDraw(teamOptions.map((o) => o.team));
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            qfTeams: drawn,
            scores: Array(28).fill(-1),
            tieBreakers: Array(7).fill(0),
          }
        : prev
    );
    setPullStatus('Randomly drew Quarter-finals (blank scores will auto-sync live on save).');
    setErrorMsg(null);
    setSavedMsg(null);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    setSavedMsg(null);

    const uid = auth.currentUser?.uid;
    if (!uid) {
      setErrorMsg('You must be signed in as admin to save cup brackets.');
      return;
    }

    const cleanTeams = Array.from({ length: 8 }, (_, i) =>
      String(draft.qfTeams[i] ?? '').trim().slice(0, 60)
    );
    const cleanScores = Array.from({ length: 28 }, (_, i) => {
      const v = Number(draft.scores[i]);
      if (!Number.isInteger(v) || v < 0) return -1;
      return Math.min(300, v);
    });
    const cleanTieBreakers = Array.from({ length: 7 }, (_, i) => {
      const v = Number(draft.tieBreakers[i]);
      return v === 1 || v === 2 ? v : 0;
    });

    const scoresCsv = cleanScores.join(',');
    const tieBreakersCsv = cleanTieBreakers.join(',');

    const legsPerRound: 1 | 2 = cupKey === 'league_cup' ? 2 : 1;
    const cleanStartGw = Math.max(
      1,
      Math.min(getCupMaxStartGw(cupKey), Math.round(draft.startGw ?? getCupDefaultStartGw(cupKey)))
    );
    const docId = `${season.id}_${cupKey}`;
    const docPath = `cups/${docId}`;
    const ref = doc(db, 'cups', docId);

    setSaving(true);
    let opType = OperationType.CREATE;
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        opType = OperationType.UPDATE;
        await updateDoc(ref, {
          startGw: cleanStartGw,
          qfTeams: cleanTeams,
          scoresCsv,
          tieBreakersCsv,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        opType = OperationType.CREATE;
        await setDoc(ref, {
          seasonId: season.id,
          cupKey,
          legsPerRound,
          startGw: cleanStartGw,
          qfTeams: cleanTeams,
          scoresCsv,
          tieBreakersCsv,
          visibility: 'public',
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const successText = `${compName} bracket saved — winners & standings updated live.`;
      setSavedMsg(successText);
      onSaved?.(successText);
      onClose();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, opType, docPath);
      }
      setErrorMsg(msg || 'Could not save cup bracket. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!isInCloud) return;
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    const docId = `${season.id}_${cupKey}`;
    const docPath = `cups/${docId}`;
    setResetting(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      await deleteDoc(doc(db, 'cups', docId));
      setConfirmReset(false);
      const resetText =
        season.id === '2627' && cupKey === 'league_cup'
          ? 'League Cup reset to original baseline bracket.'
          : `${compName} bracket cleared.`;
      const baseline = getBaselineCupBracket(season.id, cupKey);
      setDraft({
        ...baseline,
        qfTeams: [...baseline.qfTeams],
        scores: [...baseline.scores],
        tieBreakers: [...baseline.tieBreakers],
      });
      setSavedMsg(resetText);
      onSaved?.(resetText);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, OperationType.DELETE, docPath);
      }
      setErrorMsg(msg || 'Could not reset cup bracket.');
    } finally {
      setResetting(false);
    }
  };

  const roundTabs: { idx: 0 | 1 | 2; label: string; metaText: string }[] = [
    { idx: 0, label: 'Quarter-finals', metaText: `${qfCompletedCount}/4` },
    { idx: 1, label: 'Semi-finals', metaText: `${sfCompletedCount}/2` },
    { idx: 2, label: 'Final', metaText: finalWinner ? 'Done' : '0/1' },
  ];

  const getAdvancesTarget = (tieIndex: number): string => {
    if (tieIndex === 0 || tieIndex === 1) return 'Advances to SF 1';
    if (tieIndex === 2 || tieIndex === 3) return 'Advances to SF 2';
    if (tieIndex === 4 || tieIndex === 5) return 'Advances to Final';
    return `${compName} Champion`;
  };

  const gwOptions = Array.from({ length: 38 }, (_, i) => i + 1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm animate-fade-in"
      onClick={() => !saving && !resetting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${compName} Bracket`}
    >
      <div
        className="w-full md:max-w-2xl max-h-[92dvh] flex flex-col bg-white dark:bg-[#11192B] border-t md:border border-slate-200 dark:border-slate-800 rounded-t-3xl md:rounded-2xl shadow-2xl animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
              Edit {compName} ({season.config.shortLabel})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isTwoLegged
                ? '2 gameweeks per round · Blank scores auto-sync live from weekly GW scores'
                : '1 gameweek per round · Blank scores auto-sync live from weekly GW scores'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || resetting}
            aria-label="Close cup editor"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Round Stepper Tabs + Pull GW Scores Bar */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800/70 space-y-2.5">
          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#152036]"
            role="tablist"
            aria-label="Cup round"
          >
            {roundTabs.map((tab) => {
              const active = activeRound === tab.idx;
              return (
                <button
                  key={tab.idx}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveRound(tab.idx)}
                  className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                  <span className="font-mono-num text-[10px] opacity-75 shrink-0">
                    {tab.metaText}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Start GW + Random Draw + Pull Scores Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center flex-wrap gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 font-medium">
                <span>Start:</span>
                <select
                  value={schedule.startGw}
                  aria-label="Cup start gameweek"
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    setDraft((prev) => (prev ? { ...prev, startGw: nextStart } : prev));
                    setErrorMsg(null);
                    setSavedMsg(null);
                  }}
                  className="min-h-[34px] px-2 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 font-mono-num text-xs font-semibold text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {Array.from({ length: getCupMaxStartGw(cupKey) }, (_, i) => i + 1).map((gw) => (
                    <option key={gw} value={gw}>
                      GW {gw}
                    </option>
                  ))}
                </select>
              </label>

              <span className="text-slate-300 dark:text-slate-700">|</span>

              <select
                value={pullLeg1Gw}
                aria-label={isTwoLegged ? 'Leg 1 gameweek' : 'Round gameweek'}
                onChange={(e) => setPullLeg1Gw(Number(e.target.value))}
                className="min-h-[34px] px-2 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 font-mono-num text-xs font-semibold text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                {gwOptions.map((gw) => (
                  <option key={gw} value={gw}>
                    {isTwoLegged ? `L1: GW ${gw}` : `GW ${gw}`}
                    {playedGwSet.has(gw) ? '' : ' (empty)'}
                  </option>
                ))}
              </select>

              {isTwoLegged && (
                <select
                  value={pullLeg2Gw}
                  aria-label="Leg 2 gameweek"
                  onChange={(e) => setPullLeg2Gw(Number(e.target.value))}
                  className="min-h-[34px] px-2 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 font-mono-num text-xs font-semibold text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {gwOptions.map((gw) => (
                    <option key={gw} value={gw}>
                      L2: GW {gw}
                      {playedGwSet.has(gw) ? '' : ' (empty)'}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              {activeRound === 0 && (
                <button
                  type="button"
                  onClick={handleRandomDrawQfs}
                  className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-emerald-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Random Draw</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAutoSyncAllRounds}
                className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/12 border border-emerald-500/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5 hover:bg-emerald-500/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sync All Rounds</span>
              </button>
              <button
                type="button"
                onClick={handlePullFromGw}
                className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-emerald-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <span>Pull Round</span>
              </button>
            </div>
          </div>

          {pullStatus && (
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
              {pullStatus}
            </div>
          )}

          {!pullStatus && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-0.5">
              <span>
                {activeRound === 0
                  ? 'Select teams or click Random Draw · blank scores auto-sync live'
                  : 'Teams populate automatically from previous round winners'}
              </span>
              <span className="font-mono-num font-semibold shrink-0 ml-2">
                {schedule.roundGws[activeRound]}
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Ties List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          {roundTies.map((tie) => {
            const renderSideEditor = (sideIdx: 0 | 1) => {
              const team = sideIdx === 0 ? tie.sideATeam : tie.sideBTeam;
              const placeholder = sideIdx === 0 ? tie.sideAPlaceholder : tie.sideBPlaceholder;
              const legs = sideIdx === 0 ? tie.legsA : tie.legsB;
              const total = sideIdx === 0 ? tie.totalA : tie.totalB;
              const isWinner =
                (sideIdx === 0 && tie.winnerSide === 'a') ||
                (sideIdx === 1 && tie.winnerSide === 'b');
              const qfSlotIdx = tie.tieIndex * 2 + sideIdx;
              const sideIsBye = isByeTeam(team);

              const usedElsewhere = new Set(
                draft.qfTeams.filter((t, i) => i !== qfSlotIdx && t !== '' && !isByeTeam(t))
              );

              return (
                <div
                  key={sideIdx}
                  className={`px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    isWinner ? 'bg-emerald-50 dark:bg-emerald-500/[0.09]' : ''
                  }`}
                >
                  {/* Team Selector (QF) or Auto-Populated Team (SF / Final) */}
                  <div className="min-w-0 flex-1">
                    {activeRound === 0 ? (
                      <select
                        value={team}
                        aria-label={`${tie.label} Team ${sideIdx === 0 ? 'A' : 'B'}`}
                        onChange={(e) => updateQfTeam(qfSlotIdx, e.target.value)}
                        className="w-full min-h-[42px] px-2.5 rounded-lg bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                      >
                        <option value="">— Select team —</option>
                        <option value={BYE_TEAM}>Bye (auto-advance opponent)</option>
                        {teamOptions.map((opt) => {
                          const alreadyPlaced = usedElsewhere.has(opt.team);
                          return (
                            <option key={opt.team} value={opt.team}>
                              {opt.team} ({opt.manager})
                              {alreadyPlaced ? ' · Placed' : ''}
                            </option>
                          );
                        })}
                      </select>
                    ) : team && !sideIsBye ? (
                      <div className="flex items-center gap-2 min-h-[42px]">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {team}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {resolveMgrShort(team)}
                          </div>
                        </div>
                        {isWinner && (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                    ) : (
                      <div className="min-h-[42px] flex items-center text-sm italic text-slate-400 dark:text-slate-500">
                        {sideIsBye ? 'BYE' : placeholder}
                      </div>
                    )}
                  </div>

                  {/* Score Inputs + Auto Total (hidden when tie is decided by a Bye) */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {tie.isByeTie ? (
                      <span
                        className={`min-h-[42px] px-3 flex items-center text-xs font-semibold ${
                          isWinner
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-500 italic'
                        }`}
                      >
                        {isWinner ? 'Bye · Advances' : 'No opponent'}
                      </span>
                    ) : isTwoLegged ? (
                      <>
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Leg 1
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={3}
                            placeholder="–"
                            disabled={!team || sideIsBye}
                            aria-label={`${tie.label} ${team || 'team'} Leg 1`}
                            value={legs[0] !== null ? String(legs[0]) : ''}
                            onChange={(e) => updateScore(tie.tieIndex, sideIdx, 0, e.target.value)}
                            className="w-14 min-h-[42px] px-2 rounded-lg bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 font-mono-num text-sm font-bold text-center text-slate-900 dark:text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                          />
                        </div>
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Leg 2
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={3}
                            placeholder="–"
                            disabled={!team || sideIsBye}
                            aria-label={`${tie.label} ${team || 'team'} Leg 2`}
                            value={legs[1] !== null ? String(legs[1]) : ''}
                            onChange={(e) => updateScore(tie.tieIndex, sideIdx, 1, e.target.value)}
                            className="w-14 min-h-[42px] px-2 rounded-lg bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 font-mono-num text-sm font-bold text-center text-slate-900 dark:text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                          />
                        </div>
                        <div className="flex flex-col items-center min-w-[42px]">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Total
                          </span>
                          <div
                            className={`min-h-[42px] flex items-center justify-center font-mono-num text-base font-bold ${
                              isWinner
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {total !== null ? total : '—'}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                          Score
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={3}
                          placeholder="–"
                          disabled={!team || sideIsBye}
                          aria-label={`${tie.label} ${team || 'team'} score`}
                          value={legs[0] !== null ? String(legs[0]) : ''}
                          onChange={(e) => updateScore(tie.tieIndex, sideIdx, 0, e.target.value)}
                          className="w-16 min-h-[42px] px-2 rounded-lg bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 font-mono-num text-base font-bold text-center text-slate-900 dark:text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <div
                key={tie.tieIndex}
                className="rounded-xl bg-slate-50 dark:bg-[#152036] border border-slate-200 dark:border-slate-800/90 overflow-hidden divide-y divide-slate-200/80 dark:divide-slate-800/80"
              >
                {/* Tie Label Bar */}
                <div className="px-3.5 py-2 bg-slate-100/90 dark:bg-[#0F1728] flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {tie.label}
                  </span>
                  {tie.winnerTeam ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                      {tie.tieIndex === 6 ? (
                        <Trophy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {resolveMgrShort(tie.winnerTeam)} · {getAdvancesTarget(tie.tieIndex)}
                      </span>
                    </span>
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500">In progress</span>
                  )}
                </div>

                {renderSideEditor(0)}
                {renderSideEditor(1)}

                {/* Tie-Breaker Picker (only shown when scores are tied) */}
                {tie.isDraw && (
                  <div className="px-3.5 py-2.5 bg-amber-50 dark:bg-amber-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-amber-900 dark:text-amber-200">
                      Scores tied ({tie.totalA}–{tie.totalB}) — select tie-breaker winner:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateTieBreaker(tie.tieIndex, tie.tieBreaker === 1 ? 0 : 1)}
                        className={`min-h-[34px] px-2.5 rounded-lg font-semibold transition-colors ${
                          tie.tieBreaker === 1
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {resolveMgrShort(tie.sideATeam)}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTieBreaker(tie.tieIndex, tie.tieBreaker === 2 ? 0 : 2)}
                        className={`min-h-[34px] px-2.5 rounded-lg font-semibold transition-colors ${
                          tie.tieBreaker === 2
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {resolveMgrShort(tie.sideBTeam)}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sticky Footer with Always-Visible Status & Actions */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0E1627] border-t border-slate-200 dark:border-slate-800/80 pb-safe space-y-2.5">
          {errorMsg && (
            <div className="px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{errorMsg}</span>
            </div>
          )}

          {savedMsg && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {isInCloud && (
              <button
                type="button"
                onClick={handleReset}
                disabled={saving || resetting}
                className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                  confirmReset
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white dark:bg-[#152036] text-rose-600 dark:text-rose-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>
                  {resetting ? 'Resetting...' : confirmReset ? 'Tap to confirm' : 'Reset'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || resetting}
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              {saving ? 'Saving...' : `Save ${compName} Bracket`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
