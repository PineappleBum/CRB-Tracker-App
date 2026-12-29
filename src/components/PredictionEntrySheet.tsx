import { useEffect, useMemo, useState } from 'react';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  LogIn,
  RotateCcw,
  X,
} from 'lucide-react';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { ordinal } from '../utils/calculations';
import {
  ResolvedPredictionSeason,
  makePredictionEntryId,
} from '../utils/predictions';

interface PredictionEntrySheetProps {
  open: boolean;
  predictionSeason: ResolvedPredictionSeason;
  initialParticipant?: string | null;
  user: User | null;
  isAdmin: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onSaved: (participant: string, message: string) => void;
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
    // handleFirestoreError logs JSON diagnostic info before throwing
  }
}

function getPosBadgeClass(pos: number): string {
  if (pos === 1) return 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400/50';
  if (pos <= 4) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/40';
  if (pos === 5) return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/40';
  if (pos >= 18) return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-400/40';
  return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';
}

export function PredictionEntrySheet({
  open,
  predictionSeason,
  initialParticipant = null,
  user,
  isAdmin,
  authBusy,
  onSignIn,
  onSaved,
  onClose,
}: PredictionEntrySheetProps) {
  const [participant, setParticipant] = useState<string>('');
  const [picks, setPicks] = useState<string[]>(() => Array(20).fill(''));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sortedTeams = useMemo(
    () => [...predictionSeason.teams].sort((a, b) => a.localeCompare(b)),
    [predictionSeason.teams]
  );

  // Initialize selected participant when sheet opens
  useEffect(() => {
    if (!open) return;
    const target =
      initialParticipant && predictionSeason.participants.includes(initialParticipant)
        ? initialParticipant
        : predictionSeason.pendingParticipants[0] ?? predictionSeason.participants[0] ?? '';
    setParticipant(target);
    setErrorMsg(null);
  }, [open, initialParticipant, predictionSeason.participants, predictionSeason.pendingParticipants]);

  // Populate 20 slots when participant changes
  useEffect(() => {
    if (!open || !participant) return;
    const existing = predictionSeason.submittedByParticipant[participant];
    if (existing && existing.length === 20) {
      const validSet = new Set(predictionSeason.teams);
      setPicks(existing.map((t) => (validSet.has(t) ? t : '')));
    } else {
      setPicks(Array(20).fill(''));
    }
    setErrorMsg(null);
  }, [open, participant, predictionSeason.submittedByParticipant, predictionSeason.teams]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, saving, onClose]);

  const pickedSet = useMemo(() => new Set(picks.filter(Boolean)), [picks]);
  const remainingTeams = useMemo(
    () => sortedTeams.filter((t) => !pickedSet.has(t)),
    [sortedTeams, pickedSet]
  );
  const filledCount = pickedSet.size;
  const isComplete =
    picks.length === 20 &&
    picks.every((t) => t && predictionSeason.teams.includes(t)) &&
    pickedSet.size === 20;

  if (!open) return null;

  const isLockedForUser = predictionSeason.locked && !isAdmin;
  const isSignedInVerified = Boolean(user && user.emailVerified);

  const handleSelectSlot = (slotIdx: number, team: string) => {
    setErrorMsg(null);
    setPicks((prev) => {
      const next = [...prev];
      // Enforce single selection: clear any other slot if somehow chosen
      if (team) {
        const existingIdx = next.indexOf(team);
        if (existingIdx !== -1 && existingIdx !== slotIdx) {
          next[existingIdx] = '';
        }
      }
      next[slotIdx] = team;
      return next;
    });
  };

  const handleQuickAssign = (team: string) => {
    setErrorMsg(null);
    setPicks((prev) => {
      if (prev.includes(team)) return prev;
      const firstEmpty = prev.findIndex((t) => !t);
      if (firstEmpty === -1) return prev;
      const next = [...prev];
      next[firstEmpty] = team;
      return next;
    });
  };

  const handleSwap = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= 20) return;
    setErrorMsg(null);
    setPicks((prev) => {
      const next = [...prev];
      const temp = next[fromIdx];
      next[fromIdx] = next[toIdx];
      next[toIdx] = temp;
      return next;
    });
  };

  const handleSave = async () => {
    setErrorMsg(null);

    if (isLockedForUser) {
      setErrorMsg('Predictions are locked by the admin. No edits can be made.');
      return;
    }

    const uid = auth.currentUser?.uid;
    if (!uid || !auth.currentUser?.emailVerified) {
      setErrorMsg('Please sign in with Google first to submit your predictions.');
      return;
    }

    if (!participant || !predictionSeason.participants.includes(participant)) {
      setErrorMsg('Select a valid participant name.');
      return;
    }

    if (!isComplete) {
      setErrorMsg(
        `Please place all 20 Premier League clubs (${20 - filledCount} remaining). Each club can only be picked once.`
      );
      return;
    }

    const entryId = makePredictionEntryId(predictionSeason.seasonId, participant);
    const docPath = `predictionEntries/${entryId}`;
    const ref = doc(db, 'predictionEntries', entryId);

    setSaving(true);
    let opType: OperationType = OperationType.CREATE;
    try {
      const existingSnap = await getDoc(ref);
      const existsInCloud = existingSnap.exists();
      opType = existsInCloud ? OperationType.UPDATE : OperationType.CREATE;

      if (existsInCloud) {
        await updateDoc(ref, {
          picks,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          seasonId: predictionSeason.seasonId,
          participantName: participant,
          picks,
          visibility: 'public',
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      onSaved(
        participant,
        `${participant}'s ${predictionSeason.shortLabel} predictions saved!`
      );
      onClose();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, opType, docPath);
        setErrorMsg(
          predictionSeason.locked
            ? 'Predictions are locked by the admin.'
            : 'Could not save — make sure predictions are unlocked and you are signed in.'
        );
      } else {
        setErrorMsg(msg || 'Could not save predictions. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm animate-fade-in"
      onClick={() => !saving && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Enter ${predictionSeason.shortLabel} Predictions`}
    >
      <div
        className="w-full md:max-w-2xl max-h-[92dvh] flex flex-col bg-white dark:bg-[#11192B] border-t md:border border-slate-200 dark:border-slate-800 rounded-t-3xl md:rounded-2xl shadow-2xl animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
              {predictionSeason.shortLabel} Table Predictions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Place all 20 Premier League clubs from 1st to 20th · Each club can only be picked once
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close prediction entry"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Participant Selector & Progress Bar */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <label
              htmlFor="pred-participant-select"
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
            >
              Entering for:
            </label>
            <select
              id="pred-participant-select"
              value={participant}
              onChange={(e) => setParticipant(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {predictionSeason.participants.map((p) => {
                const done = Boolean(predictionSeason.submittedByParticipant[p]);
                return (
                  <option key={p} value={p}>
                    {p} {done ? '(Submitted)' : '(Pending)'}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`font-mono-num text-xs font-bold ${
                isComplete
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {filledCount} / 20 placed
            </span>
            {filledCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPicks(Array(20).fill(''));
                  setErrorMsg(null);
                }}
                className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Quick-tap remaining clubs strip */}
          {remainingTeams.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1627] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Quick-fill next empty spot ({remainingTeams.length} clubs left)
                </span>
                <span className="font-mono-num text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                  Next: {ordinal(picks.findIndex((t) => !t) + 1)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {remainingTeams.map((club) => (
                  <button
                    key={club}
                    type="button"
                    onClick={() => handleQuickAssign(club)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#152036] border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                  >
                    + {club}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 20 Numbered Position Dropdowns */}
          <div className="space-y-1.5">
            {picks.map((selectedTeam, idx) => {
              const pos = idx + 1;
              // Dropdown strictly shows ONLY clubs from this season's PL that aren't already picked elsewhere
              const availableOptions = sortedTeams.filter(
                (t) => t === selectedTeam || !pickedSet.has(t)
              );

              return (
                <div
                  key={pos}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50/80 dark:bg-[#152036]/70 border border-slate-200/80 dark:border-slate-800"
                >
                  <span
                    className={`font-mono-num text-[11px] font-bold w-9 h-8 rounded-lg border flex items-center justify-center shrink-0 ${getPosBadgeClass(
                      pos
                    )}`}
                  >
                    {ordinal(pos)}
                  </span>

                  <select
                    aria-label={`Predicted ${ordinal(pos)} place`}
                    value={selectedTeam}
                    onChange={(e) => handleSelectSlot(idx, e.target.value)}
                    className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <option value="">— Select Premier League club —</option>
                    {availableOptions.map((club) => (
                      <option key={club} value={club}>
                        {club}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleSwap(idx, idx - 1)}
                      aria-label={`Move ${ordinal(pos)} up`}
                      className="w-7 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-25 transition-colors"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === 19}
                      onClick={() => handleSwap(idx, idx + 1)}
                      aria-label={`Move ${ordinal(pos)} down`}
                      className="w-7 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-25 transition-colors"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Error Banner */}
        {errorMsg && (
          <div className="px-5 py-2.5 bg-rose-50 dark:bg-rose-950/60 border-t border-rose-300 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Footer Action Bar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0E1627] border-t border-slate-200 dark:border-slate-800/80 pb-safe flex items-center justify-between gap-2.5">
          {!isSignedInVerified ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              className="flex-1 min-h-[46px] px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            >
              <LogIn className="w-4 h-4" />
              <span>
                {authBusy
                  ? 'Signing in...'
                  : 'Sign in with Google to Save Predictions'}
              </span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="min-h-[46px] px-4 rounded-xl bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !isComplete || isLockedForUser}
                className="flex-1 min-h-[46px] px-5 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.99] transition-all"
              >
                <Check className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Saving...'
                    : `Save ${participant}'s Predictions`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
