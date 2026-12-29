import { useEffect, useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Check, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { ComputedSeason } from '../utils/calculations';

interface ScoreEntrySheetProps {
  open: boolean;
  season: ComputedSeason;
  cloudGameweeks: Record<number, number[]>;
  initialGw?: number | null;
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

export function ScoreEntrySheet({
  open,
  season,
  cloudGameweeks,
  initialGw,
  onClose,
}: ScoreEntrySheetProps) {
  const cfg = season.config;
  const managersCount = season.managers.length;

  const managers = useMemo(
    () =>
      season.managers.map((m) => ({
        idx: m.colIndex,
        rawName: m.teamName || m.rawName,
        name: m.name,
      })),
    [season.managers]
  );

  const defaultNextGw = Math.min(38, Math.max(1, season.playedGws + 1));
  const [selectedGw, setSelectedGw] = useState<number>(initialGw ?? defaultNextGw);
  const [inputs, setInputs] = useState<string[]>(() => Array(managersCount).fill(''));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const target = initialGw ?? Math.min(38, Math.max(1, season.playedGws + 1));
    setSelectedGw(target);
    setConfirmDelete(false);
    setValidationError(null);
    setSavedNotice(null);
  }, [open, initialGw, season.id, season.playedGws]);

  useEffect(() => {
    if (!open) return;
    const existingCloud = cloudGameweeks[selectedGw];
    const baseline = cfg.prefill?.[selectedGw - 1];
    const source = existingCloud ?? baseline;
    if (source && source.length === managersCount) {
      setInputs(source.map((n) => String(n)));
    } else {
      setInputs(Array(managersCount).fill(''));
    }
    setConfirmDelete(false);
    setValidationError(null);
    setSavedNotice(null);
  }, [open, selectedGw, cloudGameweeks, cfg.prefill, managersCount]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !deleting) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, saving, deleting, onClose]);

  const parsedPreview = useMemo(() => {
    const nums = inputs.map((v) => {
      const trimmed = v.trim();
      if (trimmed === '' || !/^\d+$/.test(trimmed)) return null;
      const n = Number(trimmed);
      return Number.isInteger(n) && n >= 0 && n <= 300 ? n : null;
    });
    const valid = nums.filter((n): n is number => n !== null);
    return {
      nums,
      allValid: valid.length === managersCount,
      max: valid.length ? Math.max(...valid) : null,
      min: valid.length > 1 ? Math.min(...valid) : null,
    };
  }, [inputs, managersCount]);

  if (!open) return null;

  const isInCloud = Boolean(cloudGameweeks[selectedGw]);
  const isBaseline = Boolean(cfg.prefill?.[selectedGw - 1] && !cfg.isCustom);
  const statusText = isInCloud
    ? 'Saved in live database'
    : isBaseline
    ? 'Baseline score (saving overrides)'
    : 'New gameweek';

  const handleSave = async () => {
    setValidationError(null);
    setSavedNotice(null);

    const uid = auth.currentUser?.uid;
    if (!uid) {
      setValidationError('You must be signed in as admin to save scores.');
      return;
    }

    if (!Number.isInteger(selectedGw) || selectedGw < 1 || selectedGw > 38) {
      setValidationError('Gameweek must be between 1 and 38.');
      return;
    }

    if (!parsedPreview.allValid) {
      setValidationError(
        `Enter a whole number between 0 and 300 for all ${managersCount} managers.`
      );
      return;
    }

    const cleanScores = parsedPreview.nums as number[];
    const docId = `${season.id}_gw_${selectedGw}`;
    const docPath = `gameweeks/${docId}`;
    const ref = doc(db, 'gameweeks', docId);

    setSaving(true);
    let opType: OperationType = isInCloud ? OperationType.UPDATE : OperationType.CREATE;
    try {
      const existingSnap = await getDoc(ref);
      const existsInCloud = existingSnap.exists();
      opType = existsInCloud ? OperationType.UPDATE : OperationType.CREATE;

      if (existsInCloud) {
        const existingData = existingSnap.data();
        const usesLegacyArray =
          Array.isArray(existingData?.scores) && cleanScores.length === 8;
        if (usesLegacyArray) {
          await updateDoc(ref, {
            scores: cleanScores,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            scoresCsv: cleanScores.join(','),
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        const useLegacyArray = season.id === '2627' && cleanScores.length === 8;
        await setDoc(ref, {
          seasonId: season.id,
          gw: selectedGw,
          ...(useLegacyArray
            ? { scores: cleanScores }
            : { scoresCsv: cleanScores.join(',') }),
          visibility: 'public',
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setSavedNotice(`GW ${selectedGw} saved — standings, MoTM & form updated.`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, opType, docPath);
      }
      setValidationError(msg || 'Could not save scores. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCloudEntry = async () => {
    if (!isInCloud) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const docId = `${season.id}_gw_${selectedGw}`;
    const docPath = `gameweeks/${docId}`;
    setDeleting(true);
    setValidationError(null);
    setSavedNotice(null);
    try {
      await deleteDoc(doc(db, 'gameweeks', docId));
      setConfirmDelete(false);
      setSavedNotice(
        isBaseline
          ? `GW ${selectedGw} reverted to baseline scores.`
          : `GW ${selectedGw} removed from ${cfg.shortLabel}.`
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, OperationType.DELETE, docPath);
      }
      setValidationError(msg || 'Could not remove gameweek.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm animate-fade-in"
      onClick={() => !saving && !deleting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Enter Gameweek Scores"
    >
      <div
        className="w-full md:max-w-lg max-h-[90dvh] flex flex-col bg-white dark:bg-[#11192B] border-t md:border border-slate-200 dark:border-slate-800 rounded-t-3xl md:rounded-2xl shadow-2xl animate-sheet-up overflow-hidden"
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
              Enter {cfg.shortLabel} Scores
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{statusText}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || deleting}
            aria-label="Close score entry"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Gameweek Selector Bar */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800/70 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={selectedGw <= 1 || saving}
            onClick={() => setSelectedGw((g) => Math.max(1, g - 1))}
            aria-label="Previous gameweek"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="gw-select" className="text-xs text-slate-600 dark:text-slate-400 font-medium">
              Gameweek
            </label>
            <select
              id="gw-select"
              value={selectedGw}
              onChange={(e) => setSelectedGw(Number(e.target.value))}
              className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 font-mono-num text-sm font-bold text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {Array.from({ length: 38 }, (_, i) => i + 1).map((gw) => {
                const tag = cloudGameweeks[gw]
                  ? ' (Saved)'
                  : cfg.prefill?.[gw - 1] && !cfg.isCustom
                  ? ''
                  : ' (New)';
                return (
                  <option key={gw} value={gw}>
                    GW {gw}
                    {tag}
                  </option>
                );
              })}
            </select>
          </div>

          <button
            type="button"
            disabled={selectedGw >= 38 || saving}
            onClick={() => setSelectedGw((g) => Math.min(38, g + 1))}
            aria-label="Next gameweek"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Manager Input List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
          {managers.map((m) => {
            const val = inputs[m.idx] ?? '';
            const num = parsedPreview.nums[m.idx];
            const isMax = num !== null && parsedPreview.max === num && parsedPreview.allValid;
            const isMin =
              num !== null &&
              parsedPreview.min === num &&
              parsedPreview.max !== parsedPreview.min &&
              parsedPreview.allValid;

            return (
              <div
                key={m.idx}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#152036] border border-slate-200 dark:border-slate-800/90"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {m.name}
                    </span>
                    {isMax && (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        ▲ High
                      </span>
                    )}
                    {isMin && (
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        ▼ Low
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {m.rawName}
                  </div>
                </div>

                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={3}
                  placeholder="0"
                  aria-label={`${m.name} score for GW ${selectedGw}`}
                  value={val}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
                    setInputs((prev) => {
                      const next = [...prev];
                      next[m.idx] = digitsOnly;
                      return next;
                    });
                    setValidationError(null);
                    setSavedNotice(null);
                  }}
                  className="w-20 min-h-[44px] px-3 rounded-lg bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 font-mono-num text-base font-bold text-center text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:border-emerald-500"
                />
              </div>
            );
          })}

          {validationError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-700 dark:text-rose-300">
              {validationError}
            </div>
          )}

          {savedNotice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0E1627] border-t border-slate-200 dark:border-slate-800/80 pb-safe flex items-center gap-2.5">
          {isInCloud && (
            <button
              type="button"
              onClick={handleDeleteCloudEntry}
              disabled={saving || deleting}
              className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                confirmDelete
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white dark:bg-[#152036] text-rose-600 dark:text-rose-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? 'Removing...' : confirmDelete ? 'Tap to confirm' : 'Remove'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || deleting || !parsedPreview.allValid}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {saving ? 'Saving...' : `Save GW ${selectedGw} Scores`}
          </button>
        </div>
      </div>
    </div>
  );
}
