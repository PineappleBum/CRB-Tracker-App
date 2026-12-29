import { useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { CupBracketEditorSheet } from './components/CupBracketEditorSheet';
import { CupView } from './components/CupView';
import { GameweeksView } from './components/GameweeksView';
import { ManagerDetailSheet } from './components/ManagerDetailSheet';
import { MainTab, NavigationShell } from './components/NavigationShell';
import { NewSeasonSheet } from './components/NewSeasonSheet';
import { RecordsView } from './components/RecordsView';
import { ScoreEntrySheet } from './components/ScoreEntrySheet';
import { SeasonPickerSheet } from './components/SeasonPickerSheet';
import { StandingsView } from './components/StandingsView';
import {
  CupCompetition,
  SEASON_CONFIGS,
  SEASON_ORDER,
  SeasonConfig,
  SeasonId,
  SeasonRosterEntry,
} from './data/seasonsData';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isVerifiedAdmin,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  COMPUTED_SEASONS,
  ComputedSeason,
  ManagerSeasonStats,
  computeSeasonFromConfig,
} from './utils/calculations';
import {
  CupBracketRecord,
  EditableCupKey,
  resolveSeasonCups,
} from './utils/cupBrackets';

const PINNED_STORAGE_KEY = 'crb_draft_pinned_manager';
const THEME_STORAGE_KEY = 'crb_draft_theme';

export type ThemeMode = 'dark' | 'light';

function parseCloudSeasonConfig(data: Record<string, unknown>): SeasonConfig | null {
  if (
    typeof data.seasonId !== 'string' ||
    !/^[0-9]{4}$/.test(data.seasonId) ||
    typeof data.shortLabel !== 'string' ||
    typeof data.title !== 'string' ||
    typeof data.rosterJson !== 'string' ||
    typeof data.boundariesCsv !== 'string'
  ) {
    return null;
  }

  let parsedRoster: SeasonRosterEntry[];
  try {
    const raw = JSON.parse(data.rosterJson);
    if (!Array.isArray(raw) || raw.length < 4 || raw.length > 16) return null;
    parsedRoster = raw
      .map((item: unknown) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as { manager?: unknown; team?: unknown };
        const manager = typeof rec.manager === 'string' ? rec.manager.trim() : '';
        const team = typeof rec.team === 'string' && rec.team.trim() ? rec.team.trim() : manager;
        if (!manager) return null;
        return { manager, team };
      })
      .filter((x): x is SeasonRosterEntry => x !== null);
    if (parsedRoster.length < 4) return null;
  } catch {
    return null;
  }

  const boundaries = data.boundariesCsv
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 38);

  return {
    id: data.seasonId,
    shortLabel: data.shortLabel.trim(),
    title: data.title.trim(),
    managers: parsedRoster.map((r) => r.team),
    roster: parsedRoster,
    type: 'full',
    boundaries: boundaries.length ? boundaries : [3, 6, 9, 13, 18, 23, 27, 30, 34, 38],
    prefill: [],
    includeInRecords: true,
    isCustom: true,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('standings');
  const [selectedSeason, setSelectedSeason] = useState<SeasonId>('2627');
  const [seasonPickerOpen, setSeasonPickerOpen] = useState(false);
  const [selectedManagerCol, setSelectedManagerCol] = useState<number | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  // Firebase Auth state (public read-only by default; verified admin unlocks editing)
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Cloud-synced custom seasons, multi-season gameweeks, and multi-season cup brackets
  const [cloudSeasonConfigs, setCloudSeasonConfigs] = useState<SeasonConfig[]>([]);
  const [cloudGameweeksBySeason, setCloudGameweeksBySeason] = useState<
    Record<string, Record<number, number[]>>
  >({});
  const [cloudCupsBySeason, setCloudCupsBySeason] = useState<
    Record<string, Partial<Record<EditableCupKey, CupBracketRecord>>>
  >({});

  // Admin Score Entry Sheet state
  const [scoreSheetOpen, setScoreSheetOpen] = useState(false);
  const [scoreSheetGw, setScoreSheetGw] = useState<number | null>(null);

  // Admin Cup Bracket Editor Sheet state
  const [cupEditorKey, setCupEditorKey] = useState<EditableCupKey | null>(null);
  const [cupNotice, setCupNotice] = useState<string | null>(null);

  // Admin New / Edit Season Sheet state
  const [newSeasonOpen, setNewSeasonOpen] = useState(false);
  const [editingSeasonConfig, setEditingSeasonConfig] = useState<SeasonConfig | null>(null);
  const [seasonNotice, setSeasonNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!cupNotice) return;
    const timer = window.setTimeout(() => setCupNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [cupNotice]);

  useEffect(() => {
    if (!seasonNotice) return;
    const timer = window.setTimeout(() => setSeasonNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [seasonNotice]);

  const [pinnedManager, setPinnedManager] = useState<string | null>(() => {
    try {
      return localStorage.getItem(PINNED_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  // Sync theme class on <html>, localStorage, and browser theme-color
  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0B111E' : '#F8FAFC');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Subscribe to cloud-created seasons
  useEffect(() => {
    if (!authReady) return;
    const collectionPath = 'seasons';
    const seasonsQuery = query(
      collection(db, collectionPath),
      where('visibility', '==', 'public'),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      seasonsQuery,
      (snapshot) => {
        const next: SeasonConfig[] = [];
        snapshot.forEach((docSnap) => {
          const parsed = parseCloudSeasonConfig(docSnap.data());
          if (parsed && !SEASON_ORDER.includes(parsed.id)) {
            next.push(parsed);
          }
        });
        next.sort((a, b) => Number(b.id) - Number(a.id));
        setCloudSeasonConfigs(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return unsubscribe;
  }, [authReady]);

  // Subscribe to public gameweeks across all live/custom seasons (supports legacy array & scoresCsv)
  useEffect(() => {
    if (!authReady) return;
    const collectionPath = 'gameweeks';
    const liveQuery = query(
      collection(db, collectionPath),
      where('visibility', '==', 'public'),
      limit(300)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const next: Record<string, Record<number, number[]>> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const seasonId = typeof data.seasonId === 'string' ? data.seasonId : '';
          const parsedScores: number[] | null = Array.isArray(data.scores)
            ? data.scores.map((n: unknown) => Number(n))
            : typeof data.scoresCsv === 'string'
            ? data.scoresCsv.split(',').map((s: string) => Number(s))
            : null;

          if (
            /^[0-9]{4}$/.test(seasonId) &&
            typeof data.gw === 'number' &&
            Number.isInteger(data.gw) &&
            data.gw >= 1 &&
            data.gw <= 38 &&
            parsedScores &&
            parsedScores.length >= 4 &&
            parsedScores.length <= 16 &&
            parsedScores.every((n) => Number.isInteger(n) && n >= 0 && n <= 300)
          ) {
            if (!next[seasonId]) next[seasonId] = {};
            next[seasonId][data.gw] = parsedScores;
          }
        });
        setCloudGameweeksBySeason(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return unsubscribe;
  }, [authReady]);

  // Subscribe to public cup brackets across all live/custom seasons
  useEffect(() => {
    if (!authReady) return;
    const collectionPath = 'cups';
    const cupsQuery = query(
      collection(db, collectionPath),
      where('visibility', '==', 'public'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      cupsQuery,
      (snapshot) => {
        const next: Record<string, Partial<Record<EditableCupKey, CupBracketRecord>>> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const seasonId = typeof data.seasonId === 'string' ? data.seasonId : '';
          const parsedScores: number[] | null =
            typeof data.scoresCsv === 'string'
              ? data.scoresCsv.split(',').map((s: string) => Number(s))
              : Array.isArray(data.scores)
              ? data.scores.map((n: unknown) => Number(n))
              : null;
          const parsedTieBreakers: number[] | null =
            typeof data.tieBreakersCsv === 'string'
              ? data.tieBreakersCsv.split(',').map((s: string) => Number(s))
              : Array.isArray(data.tieBreakers)
              ? data.tieBreakers.map((n: unknown) => Number(n))
              : null;

          if (
            /^[0-9]{4}$/.test(seasonId) &&
            (data.cupKey === 'league_cup' || data.cupKey === 'fa_cup') &&
            (data.legsPerRound === 1 || data.legsPerRound === 2) &&
            Array.isArray(data.qfTeams) &&
            data.qfTeams.length === 8 &&
            parsedScores &&
            parsedScores.length === 28 &&
            parsedScores.every((n) => Number.isInteger(n)) &&
            parsedTieBreakers &&
            parsedTieBreakers.length === 7 &&
            parsedTieBreakers.every((n) => Number.isInteger(n))
          ) {
            if (!next[seasonId]) next[seasonId] = {};
            next[seasonId][data.cupKey as EditableCupKey] = {
              seasonId,
              cupKey: data.cupKey,
              legsPerRound: data.legsPerRound,
              qfTeams: data.qfTeams.map((t: unknown) => String(t ?? '')),
              scores: parsedScores,
              tieBreakers: parsedTieBreakers,
            };
          }
        });
        setCloudCupsBySeason(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return unsubscribe;
  }, [authReady]);

  useEffect(() => {
    try {
      if (pinnedManager) {
        localStorage.setItem(PINNED_STORAGE_KEY, pinnedManager);
      } else {
        localStorage.removeItem(PINNED_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, [pinnedManager]);

  const isAdmin = isVerifiedAdmin(user);

  const allSeasonOrder = useMemo<SeasonId[]>(() => {
    const customIds = cloudSeasonConfigs.map((c) => c.id);
    return [...customIds, ...SEASON_ORDER];
  }, [cloudSeasonConfigs]);

  const seasonsById = useMemo<Record<string, ComputedSeason>>(() => {
    const map: Record<string, ComputedSeason> = {};
    for (const cfg of cloudSeasonConfigs) {
      map[cfg.id] = computeSeasonFromConfig(cfg, cloudGameweeksBySeason[cfg.id] ?? {});
    }
    for (const id of SEASON_ORDER) {
      if (id === '2627') {
        map[id] = computeSeasonFromConfig(
          SEASON_CONFIGS['2627'],
          cloudGameweeksBySeason['2627'] ?? {}
        );
      } else {
        map[id] = COMPUTED_SEASONS[id];
      }
    }
    return map;
  }, [cloudSeasonConfigs, cloudGameweeksBySeason]);

  const allSeasons = useMemo<ComputedSeason[]>(
    () => allSeasonOrder.map((id) => seasonsById[id]).filter(Boolean),
    [allSeasonOrder, seasonsById]
  );

  const resolvedCupsBySeason = useMemo<Record<string, Record<string, CupCompetition>>>(() => {
    const map: Record<string, Record<string, CupCompetition>> = {};
    for (const s of allSeasons) {
      const resolved = resolveSeasonCups(s, cloudCupsBySeason[s.id] ?? {});
      if (resolved) {
        map[s.id] = resolved;
      }
    }
    return map;
  }, [allSeasons, cloudCupsBySeason]);

  const hasCupsBySeason = useMemo<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const id of allSeasonOrder) {
      map[id] = Boolean(resolvedCupsBySeason[id]);
    }
    return map;
  }, [allSeasonOrder, resolvedCupsBySeason]);

  // Fallback safely if a custom season was deleted while selected
  const effectiveSeasonId = seasonsById[selectedSeason] ? selectedSeason : '2627';
  const season = seasonsById[effectiveSeasonId];
  const activeCloudGameweeks = cloudGameweeksBySeason[effectiveSeasonId] ?? {};
  const activeCloudCups = cloudCupsBySeason[effectiveSeasonId] ?? {};
  const resolvedSeasonCups = resolvedCupsBySeason[effectiveSeasonId];

  const activeManager: ManagerSeasonStats | null =
    selectedManagerCol !== null ? season.managers[selectedManagerCol] ?? null : null;

  const handleSeasonSelect = (id: SeasonId) => {
    setSelectedSeason(id);
    setSelectedManagerCol(null);
  };

  const handleTogglePin = (name: string) => {
    setPinnedManager((prev) => (prev === name ? null : name));
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthError('Sign-in failed. Please allow popups and try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutUser();
      setScoreSheetOpen(false);
      setCupEditorKey(null);
      setNewSeasonOpen(false);
      setEditingSeasonConfig(null);
    } catch {
      setAuthError('Could not sign out. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const openScoreEntry = (gw?: number) => {
    if (!isAdmin) return;
    setScoreSheetGw(gw ?? null);
    setScoreSheetOpen(true);
  };

  const openCupEditor = (cupKey: EditableCupKey) => {
    if (!isAdmin) return;
    setCupEditorKey(cupKey);
  };

  const openNewSeason = () => {
    if (!isAdmin) return;
    setEditingSeasonConfig(null);
    setNewSeasonOpen(true);
  };

  const openEditCustomSeason = (cfg: SeasonConfig) => {
    if (!isAdmin) return;
    setEditingSeasonConfig(cfg);
    setNewSeasonOpen(true);
  };

  return (
    <NavigationShell
      activeTab={activeTab}
      onTabChange={(tab) => {
        setActiveTab(tab);
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }}
      selectedSeason={effectiveSeasonId}
      allSeasonOrder={allSeasonOrder}
      seasonsById={seasonsById}
      onSeasonSelect={handleSeasonSelect}
      onOpenSeasonPicker={() => setSeasonPickerOpen(true)}
      onOpenNewSeason={openNewSeason}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      user={user}
      isAdmin={isAdmin}
      authBusy={authBusy}
      authError={authError}
      onSignIn={handleSignIn}
      onSignOut={handleSignOut}
    >
      {seasonNotice && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {seasonNotice}
        </div>
      )}

      {activeTab === 'standings' && (
        <StandingsView
          season={season}
          seasonCups={resolvedSeasonCups}
          pinnedManager={pinnedManager}
          isAdmin={isAdmin}
          onSelectManager={(mgr) => setSelectedManagerCol(mgr.colIndex)}
          onGoToGameweeks={() => setActiveTab('gameweeks')}
          onGoToCups={() => setActiveTab('cups')}
          onOpenScoreEntry={() => openScoreEntry()}
          hasCups={Boolean(resolvedSeasonCups)}
        />
      )}

      {activeTab === 'gameweeks' && (
        <GameweeksView
          season={season}
          pinnedManager={pinnedManager}
          isAdmin={isAdmin}
          onSelectManager={(mgr) => setSelectedManagerCol(mgr.colIndex)}
          onEditGw={(gw) => openScoreEntry(gw)}
        />
      )}

      {activeTab === 'cups' && (
        <CupView
          season={season}
          seasonCups={resolvedSeasonCups}
          isAdmin={isAdmin}
          notice={cupNotice}
          onJumpToSeason={(id) => {
            setSelectedSeason(id);
            setActiveTab('cups');
          }}
          onEditCup={openCupEditor}
        />
      )}

      {activeTab === 'records' && (
        <RecordsView
          pinnedManager={pinnedManager}
          allSeasons={allSeasons}
          resolvedCupsBySeason={resolvedCupsBySeason}
        />
      )}

      <SeasonPickerSheet
        open={seasonPickerOpen}
        selectedSeason={effectiveSeasonId}
        allSeasonOrder={allSeasonOrder}
        seasonsById={seasonsById}
        hasCupsBySeason={hasCupsBySeason}
        user={user}
        isAdmin={isAdmin}
        authBusy={authBusy}
        onSelect={handleSeasonSelect}
        onOpenNewSeason={openNewSeason}
        onEditCustomSeason={openEditCustomSeason}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onClose={() => setSeasonPickerOpen(false)}
      />

      <ManagerDetailSheet
        season={season}
        manager={activeManager}
        isPinned={activeManager !== null && pinnedManager === activeManager.name}
        onTogglePin={handleTogglePin}
        onClose={() => setSelectedManagerCol(null)}
      />

      {isAdmin && (
        <ScoreEntrySheet
          open={scoreSheetOpen}
          season={season}
          cloudGameweeks={activeCloudGameweeks}
          initialGw={scoreSheetGw}
          onClose={() => setScoreSheetOpen(false)}
        />
      )}

      {isAdmin && (
        <CupBracketEditorSheet
          open={cupEditorKey !== null}
          season={season}
          cupKey={cupEditorKey}
          cloudCups={activeCloudCups}
          onSaved={(msg) => setCupNotice(msg)}
          onClose={() => setCupEditorKey(null)}
        />
      )}

      {isAdmin && (
        <NewSeasonSheet
          open={newSeasonOpen}
          existingSeasonIds={allSeasonOrder}
          customSeasonConfigs={cloudSeasonConfigs}
          editingConfig={editingSeasonConfig}
          onSaved={(newId, msg) => {
            setSelectedSeason(newId);
            setSelectedManagerCol(null);
            setActiveTab('standings');
            setSeasonNotice(msg);
          }}
          onDeleted={(deletedId) => {
            if (selectedSeason === deletedId) {
              setSelectedSeason('2627');
            }
            setSeasonNotice('Season removed.');
          }}
          onClose={() => {
            setNewSeasonOpen(false);
            setEditingSeasonConfig(null);
          }}
        />
      )}
    </NavigationShell>
  );
}
