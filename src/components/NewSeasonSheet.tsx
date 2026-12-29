import { useEffect, useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { AlertCircle, Check, Plus, Trash2, UserPlus, Users, X } from 'lucide-react';
import {
  SEASON_CONFIGS,
  SEASON_ORDER,
  SeasonConfig,
  SeasonId,
  SeasonRosterEntry,
  getHistoricalPlayerDirectory,
  normalizeName,
} from '../data/seasonsData';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';

interface NewSeasonSheetProps {
  open: boolean;
  existingSeasonIds: SeasonId[];
  customSeasonConfigs: SeasonConfig[];
  editingConfig?: SeasonConfig | null;
  onSaved: (seasonId: SeasonId, message: string) => void;
  onDeleted?: (seasonId: SeasonId) => void;
  onClose: () => void;
}

const DEFAULT_BOUNDARIES = '3,6,9,13,18,23,27,30,34,38';
const BOUNDARIES_REGEX = /^([1-9]|[12][0-9]|3[0-8])(,([1-9]|[12][0-9]|3[0-8])){0,11}$/;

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

function suggestNextSeason(existingIds: SeasonId[]): {
  shortLabel: string;
  seasonId: string;
  title: string;
} {
  let maxStart = 26;
  for (const id of existingIds) {
    if (/^\d{4}$/.test(id)) {
      const start = Number(id.slice(0, 2));
      if (start >= maxStart) {
        maxStart = start;
      }
    }
  }
  const nextStart = Math.min(98, maxStart + 1);
  const nextEnd = (nextStart + 1) % 100;
  const s = String(nextStart).padStart(2, '0');
  const e = String(nextEnd).padStart(2, '0');
  return {
    shortLabel: `${s}/${e}`,
    seasonId: `${s}${e}`,
    title: `CRB Draft ${s}/${e}`,
  };
}

function deriveSeasonIdFromLabel(label: string): string {
  const digits = label.replace(/[^\d]/g, '');
  return digits.slice(0, 4);
}

export function NewSeasonSheet({
  open,
  existingSeasonIds,
  customSeasonConfigs,
  editingConfig = null,
  onSaved,
  onDeleted,
  onClose,
}: NewSeasonSheetProps) {
  const isEditMode = Boolean(editingConfig);

  const playerDirectory = useMemo(
    () => getHistoricalPlayerDirectory(customSeasonConfigs),
    [customSeasonConfigs]
  );

  const [shortLabel, setShortLabel] = useState('');
  const [title, setTitle] = useState('');
  const [boundariesCsv, setBoundariesCsv] = useState(DEFAULT_BOUNDARIES);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [roster, setRoster] = useState<SeasonRosterEntry[]>([]);

  // New manager inline form
  const [newMgrName, setNewMgrName] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingConfig) {
      setShortLabel(editingConfig.shortLabel);
      setTitle(editingConfig.title);
      setBoundariesCsv(
        editingConfig.boundaries?.length
          ? editingConfig.boundaries.join(',')
          : DEFAULT_BOUNDARIES
      );
      setRoster(
        editingConfig.roster
          ? editingConfig.roster.map((r) => ({ manager: r.manager, team: r.team }))
          : editingConfig.managers.map((m) => ({
              manager: normalizeName(m),
              team: m,
            }))
      );
    } else {
      const suggestion = suggestNextSeason(existingSeasonIds);
      setShortLabel(suggestion.shortLabel);
      setTitle(suggestion.title);
      setBoundariesCsv(DEFAULT_BOUNDARIES);
      setRoster([]);
    }
    setNewMgrName('');
    setNewTeamName('');
    setAddError(null);
    setErrorMsg(null);
    setShowAdvanced(false);
    setConfirmDelete(false);
  }, [open, editingConfig, existingSeasonIds]);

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

  const selectedManagersLower = useMemo(
    () => new Set(roster.map((r) => r.manager.trim().toLowerCase())),
    [roster]
  );

  if (!open) return null;

  const derivedSeasonId = editingConfig
    ? editingConfig.id
    : deriveSeasonIdFromLabel(shortLabel);

  const toggleReturningPlayer = (manager: string, lastTeamName: string) => {
    setErrorMsg(null);
    setAddError(null);
    const key = manager.trim().toLowerCase();
    if (selectedManagersLower.has(key)) {
      setRoster((prev) => prev.filter((r) => r.manager.trim().toLowerCase() !== key));
    } else {
      if (roster.length >= 16) {
        setErrorMsg('A season can have at most 16 managers.');
        return;
      }
      setRoster((prev) => [
        ...prev,
        {
          manager: manager.trim(),
          team: lastTeamName.trim() || manager.trim(),
        },
      ]);
    }
  };

  const handleLoadLatestRoster = () => {
    setErrorMsg(null);
    const latestId = existingSeasonIds[0] ?? '2627';
    const latestCfg =
      customSeasonConfigs.find((c) => c.id === latestId) ?? SEASON_CONFIGS['2627'];
    if (!latestCfg) return;
    const entries: SeasonRosterEntry[] = latestCfg.roster
      ? latestCfg.roster.map((r) => ({ manager: r.manager, team: r.team }))
      : latestCfg.managers.map((raw) => ({
          manager: normalizeName(raw),
          team: raw.replace(/[\u2018\u2019]/g, "'").trim(),
        }));
    setRoster(entries.slice(0, 16));
  };

  const handleAddNewManager = () => {
    setAddError(null);
    setErrorMsg(null);
    const cleanMgr = newMgrName.trim();
    const cleanTeam = newTeamName.trim() || cleanMgr;

    if (!cleanMgr) {
      setAddError('Enter a manager name.');
      return;
    }
    if (cleanMgr.length > 30) {
      setAddError('Manager name must be 30 characters or fewer.');
      return;
    }
    if (cleanTeam.length > 50) {
      setAddError('Team name must be 50 characters or fewer.');
      return;
    }
    if (selectedManagersLower.has(cleanMgr.toLowerCase())) {
      setAddError(`${cleanMgr} is already in this season's roster.`);
      return;
    }
    if (roster.length >= 16) {
      setAddError('A season can have at most 16 managers.');
      return;
    }

    setRoster((prev) => [...prev, { manager: cleanMgr, team: cleanTeam }]);
    setNewMgrName('');
    setNewTeamName('');
  };

  const handleUpdateTeamName = (index: number, nextTeam: string) => {
    setRoster((prev) =>
      prev.map((entry, i) => (i === index ? { ...entry, team: nextTeam } : entry))
    );
    setErrorMsg(null);
  };

  const handleRemoveRosterEntry = (index: number) => {
    setRoster((prev) => prev.filter((_, i) => i !== index));
    setErrorMsg(null);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setErrorMsg('You must be signed in as admin to save a season.');
      return;
    }

    const cleanLabel = shortLabel.trim();
    const cleanTitle = title.trim();
    const cleanBoundaries = boundariesCsv.replace(/\s+/g, '');

    if (!/^[0-9]{4}$/.test(derivedSeasonId)) {
      setErrorMsg('Season label must include 4 digits (e.g. 27/28).');
      return;
    }
    if (!isEditMode && SEASON_ORDER.includes(derivedSeasonId)) {
      setErrorMsg(`Season ${cleanLabel} is a built-in historical season. Choose a new season year (e.g. 27/28).`);
      return;
    }
    if (!isEditMode && existingSeasonIds.includes(derivedSeasonId)) {
      setErrorMsg(`Season ${cleanLabel} already exists. Edit it from the Season Picker instead.`);
      return;
    }
    if (cleanLabel.length < 3 || cleanLabel.length > 10) {
      setErrorMsg('Season label must be between 3 and 10 characters (e.g. 27/28).');
      return;
    }
    if (cleanTitle.length < 1 || cleanTitle.length > 80) {
      setErrorMsg('Season title must be between 1 and 80 characters.');
      return;
    }
    if (!BOUNDARIES_REGEX.test(cleanBoundaries)) {
      setErrorMsg('MoTM boundaries must be comma-separated GW numbers between 1 and 38 (e.g. 3,6,9,13,18,23,27,30,34,38).');
      return;
    }

    const boundaryNums = cleanBoundaries.split(',').map(Number);
    for (let i = 1; i < boundaryNums.length; i++) {
      if (boundaryNums[i] <= boundaryNums[i - 1]) {
        setErrorMsg('MoTM boundary gameweeks must be in strictly ascending order.');
        return;
      }
    }

    if (roster.length < 4 || roster.length > 16) {
      setErrorMsg('Add between 4 and 16 managers to create a season.');
      return;
    }

    const cleanedRoster: SeasonRosterEntry[] = roster.map((entry) => {
      const manager = entry.manager.trim();
      const team = entry.team.trim() || manager;
      return { manager, team };
    });

    if (cleanedRoster.some((r) => !r.manager)) {
      setErrorMsg('Every roster entry needs a manager name.');
      return;
    }

    const rosterJson = JSON.stringify(cleanedRoster);
    if (rosterJson.length > 2000) {
      setErrorMsg('Roster data is too long. Please shorten some team names.');
      return;
    }

    const docPath = `seasons/${derivedSeasonId}`;
    const ref = doc(db, 'seasons', derivedSeasonId);

    setSaving(true);
    let opType: OperationType = OperationType.CREATE;
    try {
      const existingSnap = await getDoc(ref);
      const existsInCloud = existingSnap.exists();
      opType = existsInCloud ? OperationType.UPDATE : OperationType.CREATE;

      if (existsInCloud) {
        await updateDoc(ref, {
          shortLabel: cleanLabel,
          title: cleanTitle,
          rosterJson,
          boundariesCsv: cleanBoundaries,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          seasonId: derivedSeasonId,
          shortLabel: cleanLabel,
          title: cleanTitle,
          rosterJson,
          boundariesCsv: cleanBoundaries,
          visibility: 'public',
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      onSaved(
        derivedSeasonId,
        existsInCloud
          ? `${cleanTitle} settings updated.`
          : `${cleanTitle} created — ready for GW 1 scores.`
      );
      onClose();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, opType, docPath);
      }
      setErrorMsg(msg || 'Could not save season. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingConfig) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const docPath = `seasons/${editingConfig.id}`;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'seasons', editingConfig.id));
      onDeleted?.(editingConfig.id);
      onClose();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        logFirestorePermissionError(error, OperationType.DELETE, docPath);
      }
      setErrorMsg(msg || 'Could not delete season.');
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
      aria-label={isEditMode ? 'Edit Season Setup' : 'New Season Setup'}
    >
      <div
        className="w-full md:max-w-2xl max-h-[92dvh] flex flex-col bg-white dark:bg-[#11192B] border-t md:border border-slate-200 dark:border-slate-800 rounded-t-3xl md:rounded-2xl shadow-2xl animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
              {isEditMode ? `Edit ${editingConfig?.shortLabel} Season` : 'New Season Setup'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Pick returning managers from any past season or add new players
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || deleting}
            aria-label="Close season setup"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Season Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="new-season-label"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
              >
                Season Year
              </label>
              <input
                id="new-season-label"
                type="text"
                value={shortLabel}
                disabled={isEditMode}
                maxLength={10}
                placeholder="27/28"
                onChange={(e) => {
                  setShortLabel(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 font-mono-num text-sm font-bold text-slate-900 dark:text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-season-title"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
              >
                League Title
              </label>
              <input
                id="new-season-title"
                type="text"
                value={title}
                maxLength={80}
                placeholder="CRB Draft 27/28"
                onChange={(e) => {
                  setTitle(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>
          </div>

          {/* Returning Players Directory */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Returning Players (Any Previous Season)
                </h3>
              </div>
              {roster.length === 0 && !isEditMode && (
                <button
                  type="button"
                  onClick={handleLoadLatestRoster}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Quick-fill latest roster
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tap a player to include them — their last-used team name is pre-filled below and can be edited.
            </p>

            <div className="flex flex-wrap gap-2">
              {playerDirectory.map((player) => {
                const selected = selectedManagersLower.has(player.manager.toLowerCase());
                return (
                  <button
                    key={player.manager}
                    type="button"
                    onClick={() => toggleReturningPlayer(player.manager, player.lastTeamName)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-left transition-all flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      selected
                        ? 'bg-emerald-600 dark:bg-emerald-500/20 border-emerald-600 dark:border-emerald-400 text-white dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-[#152036] border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-semibold">{player.manager}</span>
                    {player.lastTeamName !== player.manager && (
                      <span
                        className={`text-[10px] truncate max-w-[120px] ${
                          selected
                            ? 'text-emerald-100 dark:text-emerald-300/80'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        · {player.lastTeamName}
                      </span>
                    )}
                    {selected ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add Brand New Manager */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1627] border border-slate-200 dark:border-slate-800/80 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Add New Manager
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
              <input
                type="text"
                value={newMgrName}
                maxLength={30}
                placeholder="Manager name (e.g. Sam)"
                onChange={(e) => {
                  setNewMgrName(e.target.value);
                  setAddError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddNewManager();
                  }
                }}
                className="min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              <input
                type="text"
                value={newTeamName}
                maxLength={50}
                placeholder="Team name (optional)"
                onChange={(e) => {
                  setNewTeamName(e.target.value);
                  setAddError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddNewManager();
                  }
                }}
                className="min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              <button
                type="button"
                onClick={handleAddNewManager}
                className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {addError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{addError}</p>
            )}
          </div>

          {/* Selected Roster & Editable Team Names */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Season Roster ({roster.length} / 16)
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Min 4 managers · Edit team names anytime
              </span>
            </div>

            {roster.length === 0 ? (
              <div className="px-4 py-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                Select returning players above or add a new manager to build this season&apos;s roster.
              </div>
            ) : (
              <div className="space-y-2">
                {roster.map((entry, idx) => (
                  <div
                    key={`${entry.manager}-${idx}`}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#152036] border border-slate-200 dark:border-slate-800"
                  >
                    <span className="font-mono-num text-xs text-slate-400 dark:text-slate-500 w-5 text-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="w-24 sm:w-28 shrink-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {entry.manager}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Manager
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <input
                        type="text"
                        value={entry.team}
                        maxLength={50}
                        aria-label={`Team name for ${entry.manager}`}
                        placeholder="Team name"
                        onChange={(e) => handleUpdateTeamName(idx, e.target.value)}
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveRosterEntry(idx)}
                      aria-label={`Remove ${entry.manager}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Advanced: MoTM Month Boundaries */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline underline-offset-2"
            >
              {showAdvanced ? 'Hide' : 'Customise'} MoTM month GW boundaries
            </button>
            {showAdvanced && (
              <div className="mt-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#0E1627] border border-slate-200 dark:border-slate-800 space-y-1.5">
                <label
                  htmlFor="new-season-boundaries"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Final GW of each month (Aug → May, comma-separated)
                </label>
                <input
                  id="new-season-boundaries"
                  type="text"
                  value={boundariesCsv}
                  maxLength={40}
                  onChange={(e) => {
                    setBoundariesCsv(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 font-mono-num text-xs text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Default: {DEFAULT_BOUNDARIES} (can be edited anytime later).
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Error Banner */}
        {errorMsg && (
          <div className="px-5 py-2.5 bg-rose-50 dark:bg-rose-950/60 border-t border-rose-300 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Sticky Bottom Action Bar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0E1627] border-t border-slate-200 dark:border-slate-800/80 pb-safe flex items-center gap-2.5">
          {isEditMode && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving || deleting}
              className={`min-h-[46px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                confirmDelete
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white dark:bg-[#152036] text-rose-600 dark:text-rose-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? 'Deleting...' : confirmDelete ? 'Tap to confirm' : 'Delete'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || deleting || roster.length < 4}
            className="flex-1 min-h-[46px] px-5 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {saving
              ? 'Saving...'
              : isEditMode
              ? 'Save Season Changes'
              : `Create ${shortLabel.trim() || 'New'} Season`}
          </button>
        </div>
      </div>
    </div>
  );
}
