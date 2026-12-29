import { useEffect, useMemo, useState } from 'react';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { AlertCircle, Check, Lock, Plus, RefreshCw, Shield, Unlock, UserPlus, Users, X } from 'lucide-react';
import { PREDICTION_SEASONS } from '../data/predictionsData';
import { SeasonConfig } from '../data/seasonsData';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { ComputedSeason } from '../utils/calculations';
import {
  CloudPredictionSeasonConfig,
  fetchLivePremierLeagueTable,
} from '../utils/predictions';

interface PredictionSetupSheetProps {
  open: boolean;
  season: ComputedSeason;
  existingConfig?: CloudPredictionSeasonConfig | null;
  allHistoricalParticipants: string[];
  onSaved: (message: string) => void;
  onClose: () => void;
}

const DEFAULT_2627_PL_TEAMS = PREDICTION_SEASONS['2627'].fallbackActual;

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

export function PredictionSetupSheet({
  open,
  season,
  existingConfig = null,
  allHistoricalParticipants,
  onSaved,
  onClose,
}: PredictionSetupSheetProps) {
  const cfg: SeasonConfig = season.config;
  const staticSeason = PREDICTION_SEASONS[season.id];

  const [participants, setParticipants] = useState<string[]>([]);
  const [newParticipant, setNewParticipant] = useState('');
  const [teams, setTeams] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);

  const [fetchingPl, setFetchingPl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    if (existingConfig) {
      setParticipants([...existingConfig.participants]);
      setTeams([...existingConfig.teams]);
      setLocked(existingConfig.locked);
    } else if (staticSeason) {
      setParticipants(staticSeason.managers.map((m) => m.name));
      setTeams([...staticSeason.fallbackActual]);
      setLocked(true);
    } else {
      // New season default: pre-fill with this season's league managers & the 20 clubs from 26/27 ready to tweak
      setParticipants(season.managers.map((m) => m.name));
      setTeams([...DEFAULT_2627_PL_TEAMS].sort((a, b) => a.localeCompare(b)));
      setLocked(false);
    }

    setNewParticipant('');
    setErrorMsg(null);
    setAddError(null);
  }, [open, existingConfig, staticSeason, season.managers]);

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

  const participantsLower = useMemo(
    () => new Set(participants.map((p) => p.trim().toLowerCase())),
    [participants]
  );

  const suggestedPlayers = useMemo(() => {
    const combined: string[] = [];
    const seen = new Set<string>();
    const add = (n: string) => {
      const clean = n.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      combined.push(clean);
    };
    season.managers.forEach((m) => add(m.name));
    allHistoricalParticipants.forEach(add);
    return combined;
  }, [season.managers, allHistoricalParticipants]);

  // Duplicate / empty check for the 20 PL clubs
  const teamValidation = useMemo(() => {
    const trimmed = teams.map((t) => t.trim());
    const counts = new Map<string, number>();
    trimmed.forEach((t) => {
      if (t) counts.set(t.toLowerCase(), (counts.get(t.toLowerCase()) ?? 0) + 1);
    });
    const duplicateKeys = new Set(
      Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([k]) => k)
    );
    const emptyCount = trimmed.filter((t) => !t).length;
    return {
      trimmed,
      duplicateKeys,
      emptyCount,
      isValid: trimmed.length === 20 && emptyCount === 0 && duplicateKeys.size === 0,
    };
  }, [teams]);

  if (!open) return null;

  const toggleParticipant = (name: string) => {
    setErrorMsg(null);
    setAddError(null);
    const key = name.trim().toLowerCase();
    if (participantsLower.has(key)) {
      setParticipants((prev) => prev.filter((p) => p.trim().toLowerCase() !== key));
    } else {
      if (participants.length >= 20) {
        setAddError('Maximum 20 participants per season.');
        return;
      }
      setParticipants((prev) => [...prev, name.trim()]);
    }
  };

  const handleAddParticipant = () => {
    setAddError(null);
    setErrorMsg(null);
    const clean = newParticipant.trim();
    if (!clean) {
      setAddError('Enter a name to add.');
      return;
    }
    if (clean.length > 40) {
      setAddError('Name must be 40 characters or fewer.');
      return;
    }
    if (participantsLower.has(clean.toLowerCase())) {
      setAddError(`${clean} is already in the list.`);
      return;
    }
    if (participants.length >= 20) {
      setAddError('Maximum 20 participants per season.');
      return;
    }
    setParticipants((prev) => [...prev, clean]);
    setNewParticipant('');
  };

  const handleTeamChange = (idx: number, val: string) => {
    setTeams((prev) => prev.map((t, i) => (i === idx ? val : t)));
    setErrorMsg(null);
  };

  const handleLoadLivePlTeams = async () => {
    setFetchingPl(true);
    setErrorMsg(null);
    try {
      const snap = await fetchLivePremierLeagueTable(DEFAULT_2627_PL_TEAMS);
      const sorted = snap.rows.map((r) => r.team).sort((a, b) => a.localeCompare(b));
      setTeams(sorted);
    } catch {
      // Fallback: try raw ESPN names even if season has changed to 27/28!
      try {
        const res = await fetch(
          'https://site.api.espn.com/apis/v2/sports/soccer/eng.1/standings',
          { cache: 'no-store' }
        );
        const json = await res.json();
        const entries = json?.children?.[0]?.standings?.entries;
        if (Array.isArray(entries) && entries.length === 20) {
          const names: string[] = entries
            .map((e: { team?: { shortDisplayName?: string; displayName?: string } }) =>
              (e.team?.shortDisplayName || e.team?.displayName || '').trim()
            )
            .filter(Boolean)
            .sort((a: string, b: string) => a.localeCompare(b));
          if (names.length === 20) {
            setTeams(names);
            return;
          }
        }
        setErrorMsg('Could not load live Premier League clubs right now. You can edit the 20 clubs below directly.');
      } catch {
        setErrorMsg('Could not load live Premier League clubs right now. You can edit the 20 clubs below directly.');
      }
    } finally {
      setFetchingPl(false);
    }
  };

  const handleSave = async () => {
    setErrorMsg(null);
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setErrorMsg('You must be signed in as admin to save predictions setup.');
      return;
    }

    const cleanParticipants = participants.map((p) => p.trim()).filter(Boolean);
    if (cleanParticipants.length < 1 || cleanParticipants.length > 20) {
      setErrorMsg('Add between 1 and 20 participants.');
      return;
    }
    if (!teamValidation.isValid) {
      if (teamValidation.emptyCount > 0) {
        setErrorMsg(`Fill in all 20 Premier League club names (${teamValidation.emptyCount} blank).`);
      } else if (teamValidation.duplicateKeys.size > 0) {
        setErrorMsg('Each of the 20 Premier League clubs must be unique (duplicate club found).');
      } else {
        setErrorMsg('Exactly 20 Premier League clubs are required.');
      }
      return;
    }

    const docPath = `predictionSeasons/${season.id}`;
    const ref = doc(db, 'predictionSeasons', season.id);
    const title = `${cfg.shortLabel} Premier League Predictions`;

    setSaving(true);
    let opType: OperationType = OperationType.CREATE;
    try {
      const existingSnap = await getDoc(ref);
      const existsInCloud = existingSnap.exists();
      opType = existsInCloud ? OperationType.UPDATE : OperationType.CREATE;

      if (existsInCloud) {
        await updateDoc(ref, {
          shortLabel: cfg.shortLabel,
          title,
          participants: cleanParticipants,
          teams: teamValidation.trimmed,
          locked,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          seasonId: season.id,
          shortLabel: cfg.shortLabel,
          title,
          participants: cleanParticipants,
          teams: teamValidation.trimmed,
          locked,
          visibility: 'public',
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      onSaved(
        existsInCloud
          ? `${cfg.shortLabel} predictions setup updated.`
          : `${cfg.shortLabel} predictions ${locked ? 'created (locked)' : 'opened for player entries'}.`
      );
      onClose();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, opType, docPath);
      }
      setErrorMsg(msg || 'Could not save predictions setup.');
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
      aria-label={`Set Up ${cfg.shortLabel} Predictions`}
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
              {existingConfig ? `Edit ${cfg.shortLabel} Predictions Setup` : `Set Up ${cfg.shortLabel} Predictions`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Choose who&apos;s taking part and confirm the 20 Premier League clubs
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close predictions setup"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Submission Lock Toggle */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1627] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Player Submissions: {locked ? 'Locked' : 'Unlocked (Open)'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {locked
                  ? 'Players can view predictions but cannot make changes.'
                  : 'Players can enter and edit their 1–20 table predictions.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLocked((v) => !v)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                locked
                  ? 'bg-slate-900 dark:bg-slate-700 text-white'
                  : 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950'
              }`}
            >
              {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{locked ? 'Locked' : 'Unlocked'}</span>
            </button>
          </div>

          {/* Section 1: Participants */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Participants ({participants.length})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Tap to toggle or add anyone below
              </span>
            </div>

            {/* Suggested player chips */}
            <div className="flex flex-wrap gap-1.5">
              {suggestedPlayers.map((name) => {
                const selected = participantsLower.has(name.toLowerCase());
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleParticipant(name)}
                    className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      selected
                        ? 'bg-emerald-600 dark:bg-emerald-500/20 border-emerald-600 dark:border-emerald-400 text-white dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-[#152036] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span>{name}</span>
                    {selected ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 opacity-60" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Custom participant input */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <UserPlus className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={newParticipant}
                  maxLength={40}
                  placeholder="Add another person's name..."
                  onChange={(e) => {
                    setNewParticipant(e.target.value);
                    setAddError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddParticipant();
                    }
                  }}
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
              <button
                type="button"
                onClick={handleAddParticipant}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {addError && <p className="text-xs text-rose-600 dark:text-rose-400">{addError}</p>}

            {/* Active participants pill list with remove */}
            {participants.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {participants.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-slate-100 dark:bg-[#152036] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <span>{p}</span>
                    <button
                      type="button"
                      onClick={() => toggleParticipant(p)}
                      aria-label={`Remove ${p}`}
                      className="p-0.5 rounded hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: 20 Premier League Clubs */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {cfg.shortLabel} Premier League Clubs (20 Required)
                </h3>
              </div>
              <button
                type="button"
                disabled={fetchingPl}
                onClick={() => void handleLoadLivePlTeams()}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetchingPl ? 'animate-spin' : ''}`} />
                <span>{fetchingPl ? 'Loading...' : 'Pull Current PL Clubs'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Swap the 3 relegated clubs for the 3 promoted clubs below. Players can only select from this exact list.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {teams.map((club, idx) => {
                const clean = club.trim();
                const isDup = Boolean(clean && teamValidation.duplicateKeys.has(clean.toLowerCase()));
                const isEmpty = !clean;
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="font-mono-num text-[11px] text-slate-400 dark:text-slate-500 w-5 text-right shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={club}
                      maxLength={40}
                      aria-label={`Premier League club ${idx + 1}`}
                      placeholder={`Club ${idx + 1}`}
                      onChange={(e) => handleTeamChange(idx, e.target.value)}
                      className={`flex-1 min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#0B111E] border text-xs font-medium text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                        isDup || isEmpty
                          ? 'border-rose-400 dark:border-rose-500/70'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Error Banner */}
        {errorMsg && (
          <div className="px-5 py-2.5 bg-rose-50 dark:bg-rose-950/60 border-t border-rose-300 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Footer Save Bar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0E1627] border-t border-slate-200 dark:border-slate-800/80 pb-safe flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || participants.length === 0 || !teamValidation.isValid}
            className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-semibold text-sm hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-40 disabled:pointer-events-none transition-all"
          >
            {saving
              ? 'Saving...'
              : existingConfig
              ? 'Save Predictions Setup'
              : `Open ${cfg.shortLabel} Predictions`}
          </button>
        </div>
      </div>
    </div>
  );
}
