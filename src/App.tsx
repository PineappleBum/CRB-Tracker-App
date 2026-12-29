import { useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { CupBracketEditorSheet } from './components/CupBracketEditorSheet';
import { CupView } from './components/CupView';
import { GameweeksView } from './components/GameweeksView';
import { ManagerDetailSheet } from './components/ManagerDetailSheet';
import { MainTab, NavigationShell } from './components/NavigationShell';
import { RecordsView } from './components/RecordsView';
import { ScoreEntrySheet } from './components/ScoreEntrySheet';
import { SeasonPickerSheet } from './components/SeasonPickerSheet';
import { StandingsView } from './components/StandingsView';
import { SeasonId } from './data/seasonsData';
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
  ManagerSeasonStats,
  computeSeasonWithOverrides,
} from './utils/calculations';
import {
  CupBracketRecord,
  EditableCupKey,
  resolveSeasonCups,
} from './utils/cupBrackets';

const PINNED_STORAGE_KEY = 'crb_draft_pinned_manager';
const THEME_STORAGE_KEY = 'crb_draft_theme';

export type ThemeMode = 'dark' | 'light';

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

  // Firebase Auth state (public read-only by default; verified admin unlocks score & cup editing)
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Live 26/27 gameweeks & cup brackets synced from Firestore
  const [cloudGameweeks, setCloudGameweeks] = useState<Record<number, number[]>>({});
  const [cloudCups, setCloudCups] = useState<Partial<Record<EditableCupKey, CupBracketRecord>>>({});

  // Admin Score Entry Sheet state
  const [scoreSheetOpen, setScoreSheetOpen] = useState(false);
  const [scoreSheetGw, setScoreSheetGw] = useState<number | null>(null);

  // Admin Cup Bracket Editor Sheet state
  const [cupEditorKey, setCupEditorKey] = useState<EditableCupKey | null>(null);
  const [cupNotice, setCupNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!cupNotice) return;
    const timer = window.setTimeout(() => setCupNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [cupNotice]);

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

  // Subscribe to public 26/27 live gameweeks once auth listener initializes
  useEffect(() => {
    if (!authReady) return;
    const collectionPath = 'gameweeks';
    const liveQuery = query(
      collection(db, collectionPath),
      where('seasonId', '==', '2627'),
      where('visibility', '==', 'public'),
      limit(38)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const next: Record<number, number[]> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (
            typeof data.gw === 'number' &&
            Number.isInteger(data.gw) &&
            data.gw >= 1 &&
            data.gw <= 38 &&
            Array.isArray(data.scores) &&
            data.scores.length === 8
          ) {
            next[data.gw] = data.scores.map((n: unknown) => Number(n));
          }
        });
        setCloudGameweeks(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return unsubscribe;
  }, [authReady]);

  // Subscribe to public 26/27 live cup brackets
  useEffect(() => {
    if (!authReady) return;
    const collectionPath = 'cups';
    const cupsQuery = query(
      collection(db, collectionPath),
      where('seasonId', '==', '2627'),
      where('visibility', '==', 'public'),
      limit(10)
    );

    const unsubscribe = onSnapshot(
      cupsQuery,
      (snapshot) => {
        const next: Partial<Record<EditableCupKey, CupBracketRecord>> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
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
            next[data.cupKey as EditableCupKey] = {
              seasonId: '2627',
              cupKey: data.cupKey,
              legsPerRound: data.legsPerRound,
              qfTeams: data.qfTeams.map((t: unknown) => String(t ?? '')),
              scores: parsedScores,
              tieBreakers: parsedTieBreakers,
            };
          }
        });
        setCloudCups(next);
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

  const liveSeason2627 = useMemo(
    () => computeSeasonWithOverrides('2627', cloudGameweeks),
    [cloudGameweeks]
  );

  const season = selectedSeason === '2627' ? liveSeason2627 : COMPUTED_SEASONS[selectedSeason];

  const resolvedSeasonCups = useMemo(
    () => resolveSeasonCups(selectedSeason, cloudCups),
    [selectedSeason, cloudCups]
  );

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

  return (
    <NavigationShell
      activeTab={activeTab}
      onTabChange={(tab) => {
        setActiveTab(tab);
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }}
      selectedSeason={selectedSeason}
      onSeasonSelect={handleSeasonSelect}
      onOpenSeasonPicker={() => setSeasonPickerOpen(true)}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      user={user}
      isAdmin={isAdmin}
      authBusy={authBusy}
      authError={authError}
      onSignIn={handleSignIn}
      onSignOut={handleSignOut}
    >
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
          selectedSeason={selectedSeason}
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

      {activeTab === 'records' && <RecordsView pinnedManager={pinnedManager} />}

      <SeasonPickerSheet
        open={seasonPickerOpen}
        selectedSeason={selectedSeason}
        liveSeason2627={liveSeason2627}
        user={user}
        isAdmin={isAdmin}
        authBusy={authBusy}
        onSelect={handleSeasonSelect}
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
          season2627={liveSeason2627}
          cloudGameweeks={cloudGameweeks}
          initialGw={scoreSheetGw}
          onClose={() => setScoreSheetOpen(false)}
        />
      )}

      {isAdmin && (
        <CupBracketEditorSheet
          open={cupEditorKey !== null}
          cupKey={cupEditorKey}
          cloudCups={cloudCups}
          onSaved={(msg) => setCupNotice(msg)}
          onClose={() => setCupEditorKey(null)}
        />
      )}
    </NavigationShell>
  );
}
