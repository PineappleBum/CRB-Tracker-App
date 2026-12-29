import { useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { CupView } from './components/CupView';
import { GameweeksView } from './components/GameweeksView';
import { ManagerDetailSheet } from './components/ManagerDetailSheet';
import { MainTab, NavigationShell } from './components/NavigationShell';
import { RecordsView } from './components/RecordsView';
import { ScoreEntrySheet } from './components/ScoreEntrySheet';
import { SeasonPickerSheet } from './components/SeasonPickerSheet';
import { StandingsView } from './components/StandingsView';
import { CUP_SEASONS, SeasonId } from './data/seasonsData';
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

  // Firebase Auth state (public read-only by default; verified admin unlocks score entry)
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Live 26/27 gameweeks synced from Firestore
  const [cloudGameweeks, setCloudGameweeks] = useState<Record<number, number[]>>({});

  // Admin Score Entry Sheet state
  const [scoreSheetOpen, setScoreSheetOpen] = useState(false);
  const [scoreSheetGw, setScoreSheetGw] = useState<number | null>(null);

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
          pinnedManager={pinnedManager}
          isAdmin={isAdmin}
          onSelectManager={(mgr) => setSelectedManagerCol(mgr.colIndex)}
          onGoToGameweeks={() => setActiveTab('gameweeks')}
          onGoToCups={() => setActiveTab('cups')}
          onOpenScoreEntry={() => openScoreEntry()}
          hasCups={Boolean(CUP_SEASONS[selectedSeason])}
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
          onJumpToSeason={(id) => {
            setSelectedSeason(id);
            setActiveTab('cups');
          }}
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
    </NavigationShell>
  );
}
