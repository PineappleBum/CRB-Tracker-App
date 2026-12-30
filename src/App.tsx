import { useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { CupBracketEditorSheet } from './components/CupBracketEditorSheet';
import { CupView } from './components/CupView';
import { GameweeksView } from './components/GameweeksView';
import { ManagerDetailSheet } from './components/ManagerDetailSheet';
import { MainTab, NavigationShell } from './components/NavigationShell';
import { NewSeasonSheet } from './components/NewSeasonSheet';
import { PredictionEntrySheet } from './components/PredictionEntrySheet';
import { PredictionSetupSheet } from './components/PredictionSetupSheet';
import { PredictionsView } from './components/PredictionsView';
import { RecordsView } from './components/RecordsView';
import { ScoreEntrySheet } from './components/ScoreEntrySheet';
import { SeasonPickerSheet } from './components/SeasonPickerSheet';
import { StandingsView } from './components/StandingsView';
import { PREDICTION_SEASONS, PREDICTION_SEASON_IDS } from './data/predictionsData';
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
import { ChampionsLeagueRecord } from './utils/championsLeague';
import {
  CloudPredictionEntry,
  CloudPredictionSeasonConfig,
  resolvePredictionSeason,
} from './utils/predictions';
import {
  DraftBoardPick,
  DraftPlayerInfo,
  DraftTransactionItem,
  ManagerDraftInsight,
  ManagerGwLineup,
  SyncedFplDraftData,
} from './types/draftAnalytics';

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
  const [cloudGwTimestampsBySeason, setCloudGwTimestampsBySeason] = useState<
    Record<string, Record<number, number>>
  >({});
  const [autoSynced2627, setAutoSynced2627] = useState<SyncedFplDraftData | null>(null);
  const [cloudCupsBySeason, setCloudCupsBySeason] = useState<
    Record<string, Partial<Record<EditableCupKey, CupBracketRecord>>>
  >({});
  const [cloudChampionsLeaguesBySeason, setCloudChampionsLeaguesBySeason] = useState<
    Record<string, ChampionsLeagueRecord>
  >({});
  const [cloudPredictionConfigs, setCloudPredictionConfigs] = useState<
    Record<string, CloudPredictionSeasonConfig>
  >({});
  const [cloudPredictionEntriesBySeason, setCloudPredictionEntriesBySeason] = useState<
    Record<string, CloudPredictionEntry[]>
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

  // Predictions Setup (admin) & Entry (player/admin) Sheet state
  const [predictionSetupOpen, setPredictionSetupOpen] = useState(false);
  const [predictionEntryOpen, setPredictionEntryOpen] = useState(false);
  const [predictionEntryParticipant, setPredictionEntryParticipant] = useState<string | null>(null);
  const [predictionNotice, setPredictionNotice] = useState<string | null>(null);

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

  useEffect(() => {
    if (!predictionNotice) return;
    const timer = window.setTimeout(() => setPredictionNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [predictionNotice]);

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

  // Load scheduled GitHub Actions auto-synced FPL Draft scores for 26/27
  useEffect(() => {
    let cancelled = false;
    async function loadAutoSyncedDraft() {
      try {
        const res = await fetch('./data/fpl-draft-2627.json', { cache: 'no-cache' });
        if (!res.ok) return;
        const json = await res.json();
        const updatedAtMs =
          typeof json?.updatedAt === 'string' ? Date.parse(json.updatedAt) : NaN;
        const rawGws = json?.gameweeks;
        if (!rawGws || typeof rawGws !== 'object') return;

        const parsed: Record<number, number[]> = {};
        for (const [gwStr, arr] of Object.entries(rawGws)) {
          const gw = Number(gwStr);
          if (
            Number.isInteger(gw) &&
            gw >= 1 &&
            gw <= 38 &&
            Array.isArray(arr) &&
            arr.length === 8 &&
            arr.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 300)
          ) {
            parsed[gw] = arr as number[];
          }
        }

        const parsedTransactions =
          Array.isArray(json?.transactions) &&
          json.transactions.length === 8 &&
          json.transactions.every(
            (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0
          )
            ? (json.transactions as number[])
            : null;

        const parsedGwBreakdowns: Record<number, ManagerGwLineup[]> = {};
        if (json?.gwBreakdowns && typeof json.gwBreakdowns === 'object') {
          for (const [gwStr, list] of Object.entries(json.gwBreakdowns)) {
            const gw = Number(gwStr);
            if (Number.isInteger(gw) && Array.isArray(list) && list.length === 8) {
              parsedGwBreakdowns[gw] = list as ManagerGwLineup[];
            }
          }
        }

        const parsedPlayers =
          json?.players && typeof json.players === 'object'
            ? (json.players as Record<string, DraftPlayerInfo>)
            : {};
        const parsedInsights = Array.isArray(json?.managerInsights)
          ? (json.managerInsights as ManagerDraftInsight[])
          : [];
        const parsedDraftPicks = Array.isArray(json?.draftPicks)
          ? (json.draftPicks as DraftBoardPick[])
          : [];
        const parsedTxLog = Array.isArray(json?.transactionLog)
          ? (json.transactionLog as DraftTransactionItem[])
          : [];

        if (!cancelled && Object.keys(parsed).length > 0) {
          setAutoSynced2627({
            seasonId: typeof json?.seasonId === 'string' ? json.seasonId : '2627',
            leagueId: typeof json?.leagueId === 'number' ? json.leagueId : 25486,
            leagueName: typeof json?.leagueName === 'string' ? json.leagueName : "No Ali's Club",
            teamId: typeof json?.teamId === 'number' ? json.teamId : 135573,
            updatedAt: typeof json?.updatedAt === 'string' ? json.updatedAt : '',
            updatedAtMs: Number.isFinite(updatedAtMs) ? updatedAtMs : Date.now(),
            currentEvent: typeof json?.currentEvent === 'number' ? json.currentEvent : 0,
            currentEventFinished: Boolean(json?.currentEventFinished),
            latestSyncedGw:
              typeof json?.latestSyncedGw === 'number'
                ? json.latestSyncedGw
                : Math.max(...Object.keys(parsed).map(Number)),
            managers: Array.isArray(json?.managers) ? (json.managers as string[]) : [],
            transactions: parsedTransactions,
            gameweeks: parsed,
            players: parsedPlayers,
            managerInsights: parsedInsights,
            gwBreakdowns: parsedGwBreakdowns,
            draftPicks: parsedDraftPicks,
            transactionLog: parsedTxLog,
          });
        }
      } catch {
        // Ignore if auto-sync file isn't available yet
      }
    }
    void loadAutoSyncedDraft();
    return () => {
      cancelled = true;
    };
  }, []);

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
        const nextTimestamps: Record<string, Record<number, number>> = {};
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

            const rawTs = data.updatedAt as
              | { toMillis?: () => number; seconds?: number }
              | undefined;
            const tsMs =
              typeof rawTs?.toMillis === 'function'
                ? rawTs.toMillis()
                : typeof rawTs?.seconds === 'number'
                ? rawTs.seconds * 1000
                : 0;
            if (tsMs > 0) {
              if (!nextTimestamps[seasonId]) nextTimestamps[seasonId] = {};
              nextTimestamps[seasonId][data.gw] = tsMs;
            }
          }
        });
        setCloudGameweeksBySeason(next);
        setCloudGwTimestampsBySeason(nextTimestamps);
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
            const rawStartGw = data.startGw;
            const parsedStartGw =
              typeof rawStartGw === 'number' &&
              Number.isInteger(rawStartGw) &&
              rawStartGw >= 1 &&
              rawStartGw <= 36
                ? rawStartGw
                : undefined;

            if (!next[seasonId]) next[seasonId] = {};
            next[seasonId][data.cupKey as EditableCupKey] = {
              seasonId,
              cupKey: data.cupKey,
              legsPerRound: data.legsPerRound,
              ...(parsedStartGw !== undefined ? { startGw: parsedStartGw } : {}),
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

  // Subscribe to public Champions League draws across live/custom seasons
  useEffect(() => {
    if (!authReady) return;
    const collectionPath = 'championsLeagues';
    const clQuery = query(
      collection(db, collectionPath),
      where('visibility', '==', 'public'),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      clQuery,
      (snapshot) => {
        const next: Record<string, ChampionsLeagueRecord> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const seasonId = typeof data.seasonId === 'string' ? data.seasonId : '';
          const groupGws = Array.isArray(data.groupGws)
            ? data.groupGws.map((n: unknown) => Number(n))
            : [];
          const sfGws = Array.isArray(data.sfGws)
            ? data.sfGws.map((n: unknown) => Number(n))
            : [];
          const teams = Array.isArray(data.teams)
            ? data.teams.map((t: unknown) => String(t ?? '').trim())
            : [];
          const koTieBreakers = Array.isArray(data.koTieBreakers)
            ? data.koTieBreakers.map((n: unknown) => Number(n))
            : [0, 0, 0];
          const elKoTieBreakersRaw = Array.isArray(data.elKoTieBreakers)
            ? data.elKoTieBreakers.map((n: unknown) => Number(n))
            : null;
          const elKoTieBreakers: [number, number, number] =
            elKoTieBreakersRaw &&
            elKoTieBreakersRaw.length === 3 &&
            elKoTieBreakersRaw.every((n) => Number.isInteger(n) && n >= 0 && n <= 2)
              ? [elKoTieBreakersRaw[0], elKoTieBreakersRaw[1], elKoTieBreakersRaw[2]]
              : [0, 0, 0];

          if (
            /^[0-9]{4}$/.test(seasonId) &&
            typeof data.startGw === 'number' &&
            groupGws.length === 7 &&
            groupGws.every((g) => Number.isInteger(g) && g >= 1 && g <= 38) &&
            sfGws.length === 2 &&
            sfGws.every((g) => Number.isInteger(g) && g >= 1 && g <= 38) &&
            typeof data.finalGw === 'number' &&
            Number.isInteger(data.finalGw) &&
            data.finalGw >= 1 &&
            data.finalGw <= 38 &&
            teams.length === 8 &&
            teams.every((t) => t.length > 0) &&
            typeof data.fixturesCsv === 'string' &&
            data.fixturesCsv.length === 111 &&
            koTieBreakers.length === 3
          ) {
            next[seasonId] = {
              seasonId,
              startGw: data.startGw,
              groupGws,
              sfGws: [sfGws[0], sfGws[1]],
              finalGw: data.finalGw,
              teams,
              fixturesCsv: data.fixturesCsv,
              koTieBreakers: [koTieBreakers[0], koTieBreakers[1], koTieBreakers[2]],
              elKoTieBreakers,
            };
          }
        });
        setCloudChampionsLeaguesBySeason(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return unsubscribe;
  }, [authReady]);

  // Subscribe to public Premier League prediction season configs
  useEffect(() => {
    if (!authReady) return;
    const collectionPath = 'predictionSeasons';
    const predSeasonsQuery = query(
      collection(db, collectionPath),
      where('visibility', '==', 'public'),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      predSeasonsQuery,
      (snapshot) => {
        const next: Record<string, CloudPredictionSeasonConfig> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const seasonId = typeof data.seasonId === 'string' ? data.seasonId : '';
          const participants = Array.isArray(data.participants)
            ? data.participants
                .map((p: unknown) => (typeof p === 'string' ? p.trim() : ''))
                .filter(Boolean)
            : [];
          const teams = Array.isArray(data.teams)
            ? data.teams
                .map((t: unknown) => (typeof t === 'string' ? t.trim() : ''))
                .filter(Boolean)
            : [];

          if (
            /^[0-9]{4}$/.test(seasonId) &&
            typeof data.shortLabel === 'string' &&
            typeof data.title === 'string' &&
            participants.length >= 1 &&
            participants.length <= 24 &&
            teams.length === 20 &&
            typeof data.locked === 'boolean'
          ) {
            next[seasonId] = {
              seasonId,
              shortLabel: data.shortLabel.trim(),
              title: data.title.trim(),
              participants,
              teams,
              locked: data.locked,
            };
          }
        });
        setCloudPredictionConfigs(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return unsubscribe;
  }, [authReady]);

  // Subscribe to public Premier League prediction entries
  useEffect(() => {
    if (!authReady) return;
    const collectionPath = 'predictionEntries';
    const predEntriesQuery = query(
      collection(db, collectionPath),
      where('visibility', '==', 'public'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      predEntriesQuery,
      (snapshot) => {
        const next: Record<string, CloudPredictionEntry[]> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const seasonId = typeof data.seasonId === 'string' ? data.seasonId : '';
          const participantName =
            typeof data.participantName === 'string' ? data.participantName.trim() : '';
          const picks = Array.isArray(data.picks)
            ? data.picks
                .map((t: unknown) => (typeof t === 'string' ? t.trim() : ''))
                .filter(Boolean)
            : [];

          if (/^[0-9]{4}$/.test(seasonId) && participantName && picks.length === 20) {
            if (!next[seasonId]) next[seasonId] = [];
            next[seasonId].push({
              entryId: docSnap.id,
              seasonId,
              participantName,
              picks,
            });
          }
        });
        setCloudPredictionEntriesBySeason(next);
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

  const merged2627Gameweeks = useMemo<Record<number, number[]>>(() => {
    const merged: Record<number, number[]> = {
      ...(autoSynced2627?.gameweeks ?? {}),
    };
    const autoTs = autoSynced2627?.updatedAtMs ?? 0;
    const cloud2627 = cloudGameweeksBySeason['2627'] ?? {};
    const cloudTsMap = cloudGwTimestampsBySeason['2627'] ?? {};

    for (const [gwStr, scores] of Object.entries(cloud2627)) {
      const gw = Number(gwStr);
      const docTs = cloudTsMap[gw] ?? 0;
      // Keep manual Firestore entry if it's newer than the auto-sync snapshot or if auto-sync doesn't have this GW
      if (!(gw in merged) || docTs > autoTs) {
        merged[gw] = scores;
      }
    }
    return merged;
  }, [autoSynced2627, cloudGameweeksBySeason, cloudGwTimestampsBySeason]);

  const seasonsById = useMemo<Record<string, ComputedSeason>>(() => {
    const map: Record<string, ComputedSeason> = {};
    for (const cfg of cloudSeasonConfigs) {
      map[cfg.id] = computeSeasonFromConfig(cfg, cloudGameweeksBySeason[cfg.id] ?? {});
    }
    for (const id of SEASON_ORDER) {
      if (id === '2627') {
        map[id] = computeSeasonFromConfig(SEASON_CONFIGS['2627'], merged2627Gameweeks);
      } else {
        map[id] = COMPUTED_SEASONS[id];
      }
    }
    return map;
  }, [cloudSeasonConfigs, cloudGameweeksBySeason, merged2627Gameweeks]);

  const allSeasons = useMemo<ComputedSeason[]>(
    () => allSeasonOrder.map((id) => seasonsById[id]).filter(Boolean),
    [allSeasonOrder, seasonsById]
  );

  const resolvedCupsBySeason = useMemo<Record<string, Record<string, CupCompetition>>>(() => {
    const map: Record<string, Record<string, CupCompetition>> = {};
    for (const s of allSeasons) {
      const resolved = resolveSeasonCups(
        s,
        cloudCupsBySeason[s.id] ?? {},
        cloudChampionsLeaguesBySeason[s.id] ?? null,
        s.id === '2627' ? autoSynced2627 : null
      );
      if (resolved) {
        map[s.id] = resolved;
      }
    }
    return map;
  }, [allSeasons, cloudCupsBySeason, cloudChampionsLeaguesBySeason, autoSynced2627]);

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
  const activeCloudGameweeks =
    effectiveSeasonId === '2627'
      ? merged2627Gameweeks
      : cloudGameweeksBySeason[effectiveSeasonId] ?? {};
  const activeLastScoreUpdatedAt = useMemo<number | null>(() => {
    const cloudTimestamps = Object.values(cloudGwTimestampsBySeason[effectiveSeasonId] ?? {});
    let latest = cloudTimestamps.length > 0 ? Math.max(...cloudTimestamps) : 0;
    if (effectiveSeasonId === '2627' && autoSynced2627?.updatedAtMs) {
      latest = Math.max(latest, autoSynced2627.updatedAtMs);
    }
    return latest > 0 ? latest : null;
  }, [effectiveSeasonId, cloudGwTimestampsBySeason, autoSynced2627]);
  const activeCloudCups = cloudCupsBySeason[effectiveSeasonId] ?? {};
  const resolvedSeasonCups = resolvedCupsBySeason[effectiveSeasonId];

  const availablePredictionSeasonIds = useMemo<SeasonId[]>(() => {
    const idSet = new Set<string>([
      ...Object.keys(cloudPredictionConfigs),
      ...PREDICTION_SEASON_IDS,
    ]);
    return Array.from(idSet).sort((a, b) => Number(b) - Number(a));
  }, [cloudPredictionConfigs]);

  const allHistoricalPredictionParticipants = useMemo<string[]>(() => {
    const seen = new Map<string, string>();
    const addName = (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) seen.set(key, trimmed);
    };

    for (const cfg of Object.values(cloudPredictionConfigs)) {
      cfg.participants.forEach(addName);
    }
    for (const staticSeason of Object.values(PREDICTION_SEASONS)) {
      staticSeason.managers.forEach((m) => addName(m.name));
    }
    for (const s of allSeasons) {
      if (s.config.roster && s.config.roster.length > 0) {
        s.config.roster.forEach((r) => addName(r.manager));
      } else {
        s.config.managers.forEach(addName);
      }
    }

    return Array.from(seen.values());
  }, [cloudPredictionConfigs, allSeasons]);

  const activePredictionConfig = cloudPredictionConfigs[effectiveSeasonId] ?? null;
  const activePredictionEntries = cloudPredictionEntriesBySeason[effectiveSeasonId] ?? [];
  const activeResolvedPredictionSeason = useMemo(
    () =>
      resolvePredictionSeason(
        effectiveSeasonId,
        activePredictionConfig,
        activePredictionEntries
      ),
    [effectiveSeasonId, activePredictionConfig, activePredictionEntries]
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
      setNewSeasonOpen(false);
      setEditingSeasonConfig(null);
      setPredictionSetupOpen(false);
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
          lastScoreUpdatedAt={activeLastScoreUpdatedAt}
          draftData={effectiveSeasonId === '2627' ? autoSynced2627 : null}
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
          seasonCups={resolvedSeasonCups}
          championsLeagueRecord={cloudChampionsLeaguesBySeason[effectiveSeasonId] ?? null}
          pinnedManager={pinnedManager}
          isAdmin={isAdmin}
          lastScoreUpdatedAt={activeLastScoreUpdatedAt}
          draftData={effectiveSeasonId === '2627' ? autoSynced2627 : null}
          onSelectManager={(mgr) => setSelectedManagerCol(mgr.colIndex)}
          onEditGw={(gw) => openScoreEntry(gw)}
        />
      )}

      {activeTab === 'cups' && (
        <CupView
          season={season}
          seasonCups={resolvedSeasonCups}
          championsLeagueRecord={cloudChampionsLeaguesBySeason[effectiveSeasonId] ?? null}
          draftData={effectiveSeasonId === '2627' ? autoSynced2627 : null}
          pinnedManager={pinnedManager}
          isAdmin={isAdmin}
          notice={cupNotice}
          onNotice={(msg) => setCupNotice(msg)}
          onJumpToSeason={(id) => {
            setSelectedSeason(id);
            setActiveTab('cups');
          }}
          onEditCup={openCupEditor}
        />
      )}

      {activeTab === 'predictions' && (
        <PredictionsView
          season={season}
          cloudPredictionConfig={activePredictionConfig}
          cloudPredictionEntries={activePredictionEntries}
          availablePredictionSeasonIds={availablePredictionSeasonIds}
          pinnedManager={pinnedManager}
          isAdmin={isAdmin}
          notice={predictionNotice}
          onJumpToSeason={(id) => {
            setSelectedSeason(id);
            setActiveTab('predictions');
          }}
          onOpenSetup={() => {
            if (isAdmin) setPredictionSetupOpen(true);
          }}
          onOpenEntry={(participantName) => {
            setPredictionEntryParticipant(participantName ?? null);
            setPredictionEntryOpen(true);
          }}
          onNotice={(msg) => setPredictionNotice(msg)}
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
        draftData={effectiveSeasonId === '2627' ? autoSynced2627 : null}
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

      {isAdmin && (
        <PredictionSetupSheet
          open={predictionSetupOpen}
          season={season}
          existingConfig={activePredictionConfig}
          allHistoricalParticipants={allHistoricalPredictionParticipants}
          onSaved={(msg) => setPredictionNotice(msg)}
          onClose={() => setPredictionSetupOpen(false)}
        />
      )}

      {activeResolvedPredictionSeason && (
        <PredictionEntrySheet
          open={predictionEntryOpen}
          predictionSeason={activeResolvedPredictionSeason}
          initialParticipant={predictionEntryParticipant}
          user={user}
          isAdmin={isAdmin}
          authBusy={authBusy}
          onSignIn={handleSignIn}
          onSaved={(_participant, msg) => setPredictionNotice(msg)}
          onClose={() => {
            setPredictionEntryOpen(false);
            setPredictionEntryParticipant(null);
          }}
        />
      )}
    </NavigationShell>
  );
}
