import {
  LivePlTeamRow,
  PREDICTION_POINTS_BY_DIFF,
  PREDICTION_SEASONS,
  PredictionSeasonData,
} from '../data/predictionsData';
import { SeasonId } from '../data/seasonsData';

const ESPN_PL_STANDINGS_URL =
  'https://site.api.espn.com/apis/v2/sports/soccer/eng.1/standings';

const LIVE_PL_CACHE_KEY = 'crb_draft_live_pl_table_2627';

export interface CloudPredictionSeasonConfig {
  seasonId: SeasonId;
  shortLabel: string;
  title: string;
  participants: string[];
  teams: string[];
  locked: boolean;
}

export interface CloudPredictionEntry {
  entryId: string;
  seasonId: SeasonId;
  participantName: string;
  picks: string[];
}

export interface ResolvedPredictionSeason {
  seasonId: SeasonId;
  shortLabel: string;
  title: string;
  isLiveEligible: boolean;
  participants: string[];
  teams: string[];
  locked: boolean;
  hasCloudConfig: boolean;
  submittedByParticipant: Record<string, string[]>;
  pendingParticipants: string[];
  seasonData: PredictionSeasonData;
}

export function makePredictionEntryId(seasonId: SeasonId, participantName: string): string {
  const slug = participantName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  return `${seasonId}_${slug || 'player'}`;
}

export function resolvePredictionSeason(
  seasonId: SeasonId,
  cloudConfig?: CloudPredictionSeasonConfig | null,
  cloudEntries: CloudPredictionEntry[] = []
): ResolvedPredictionSeason | null {
  const staticSeason = PREDICTION_SEASONS[seasonId];
  if (!staticSeason && !cloudConfig) return null;

  const shortLabel = cloudConfig?.shortLabel ?? staticSeason!.shortLabel;
  const title = cloudConfig?.title ?? staticSeason!.title;
  const teams =
    cloudConfig?.teams && cloudConfig.teams.length === 20
      ? cloudConfig.teams
      : staticSeason!.fallbackActual;

  // Build merged participant list preserving configured order
  const participants: string[] = [];
  const seenLower = new Set<string>();
  const addParticipant = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seenLower.has(key)) return;
    seenLower.add(key);
    participants.push(clean);
  };

  if (cloudConfig?.participants?.length) {
    cloudConfig.participants.forEach(addParticipant);
  } else if (staticSeason) {
    staticSeason.managers.forEach((m) => addParticipant(m.name));
  }

  // Merge submitted predictions: static baseline first, then cloud overrides
  const submittedByParticipant: Record<string, string[]> = {};
  if (staticSeason) {
    staticSeason.managers.forEach((m) => {
      submittedByParticipant[m.name] = m.picks;
    });
  }
  cloudEntries.forEach((entry) => {
    if (entry.seasonId === seasonId && entry.picks.length === 20) {
      // Match canonical casing from participants list if present
      const canonical =
        participants.find(
          (p) => p.toLowerCase() === entry.participantName.trim().toLowerCase()
        ) ?? entry.participantName.trim();
      submittedByParticipant[canonical] = entry.picks;
    }
  });

  const pendingParticipants = participants.filter((p) => !submittedByParticipant[p]);

  const submittedManagers = participants
    .filter((p) => Boolean(submittedByParticipant[p]))
    .map((p) => ({ name: p, picks: submittedByParticipant[p] }));

  // Historical seasons (2526, 2425) are closed; 2627 and any future cloud seasons are live-eligible
  const isLiveEligible =
    seasonId === '2627' || (!staticSeason && Boolean(cloudConfig));

  const seasonData: PredictionSeasonData = {
    seasonId,
    shortLabel,
    title,
    isLive: isLiveEligible,
    managers: submittedManagers,
    fallbackActual: staticSeason ? staticSeason.fallbackActual : teams,
    fallbackLiveTable: staticSeason?.fallbackLiveTable,
  };

  return {
    seasonId,
    shortLabel,
    title,
    isLiveEligible,
    participants,
    teams,
    locked: cloudConfig ? cloudConfig.locked : true,
    hasCloudConfig: Boolean(cloudConfig),
    submittedByParticipant,
    pendingParticipants,
    seasonData,
  };
}

export interface LivePlTableSnapshot {
  rows: LivePlTeamRow[];
  seasonName: string;
  fetchedAt: number;
  source: 'live' | 'cache' | 'fallback';
}

export interface ManagerPickEvaluation {
  predictedPos: number; // 1..20
  team: string;
  actualPos: number | null; // 1..20
  diff: number | null; // predictedPos - actualPos (positive = finished higher than predicted)
  absDiff: number | null;
  points: number;
}

export interface ManagerPredictionSummary {
  name: string;
  rank: number;
  totalPoints: number;
  gapToLeader: number;
  exactHits: number;
  withinOne: number;
  avgAbsDiff: number;
  picks: ManagerPickEvaluation[];
  worstPick: ManagerPickEvaluation | null;
}

export interface ConsensusRow {
  rank: number;
  team: string;
  avgPredictedPos: number;
  actualPos: number | null;
  deltaFromConsensus: number | null; // avgPredictedPos - actualPos (positive = overachieving vs predictions)
}

export interface ClubBreakdownRow {
  actualPos: number;
  team: string;
  avgPredictedPos: number | null;
  deltaFromConsensus: number | null; // positive = beating expectations
  totalPointsEarned: number;
  avgPointsEarned: number;
  liveStats: LivePlTeamRow | null;
}

export interface ComputedPredictionResults {
  managers: ManagerPredictionSummary[];
  /** Preserves original spreadsheet column order for the matrix */
  managersByCol: ManagerPredictionSummary[];
  consensusTable: ConsensusRow[];
  clubBreakdown: ClubBreakdownRow[];
  actualOrder: string[];
}

/**
 * Normalizes ESPN / external Premier League club names into the exact club names
 * used in the 26/27 Predictions sheet.
 */
const PL_CLUB_ALIASES: Record<string, string> = {
  arsenal: 'Arsenal',
  'aston villa': 'Aston Villa',
  'afc bournemouth': 'Bournemouth',
  bournemouth: 'Bournemouth',
  brentford: 'Brentford',
  'brighton & hove albion': 'Brighton',
  'brighton and hove albion': 'Brighton',
  brighton: 'Brighton',
  chelsea: 'Chelsea',
  'coventry city': 'Coventry',
  coventry: 'Coventry',
  'crystal palace': 'Crystal Palace',
  'c palace': 'Crystal Palace',
  everton: 'Everton',
  fulham: 'Fulham',
  'hull city': 'Hull City',
  hull: 'Hull City',
  'ipswich town': 'Ipswich',
  ipswich: 'Ipswich',
  'leeds united': 'Leeds',
  leeds: 'Leeds',
  liverpool: 'Liverpool',
  'manchester city': 'Man City',
  'man city': 'Man City',
  'manchester united': 'Man Utd',
  'man utd': 'Man Utd',
  'man united': 'Man Utd',
  'newcastle united': 'Newcastle',
  newcastle: 'Newcastle',
  'nottingham forest': 'Notts Forest',
  'nottm forest': 'Notts Forest',
  'notts forest': 'Notts Forest',
  sunderland: 'Sunderland',
  'tottenham hotspur': 'Tottenham',
  tottenham: 'Tottenham',
  spurs: 'Tottenham',
};

export function normalizePlTeamForSeason(rawName: string, seasonTeams: string[]): string {
  const clean = rawName.trim();
  const exact = seasonTeams.find((t) => t.toLowerCase() === clean.toLowerCase());
  if (exact) return exact;

  const aliased = PL_CLUB_ALIASES[clean.toLowerCase()];
  if (aliased) {
    const matched = seasonTeams.find((t) => t.toLowerCase() === aliased.toLowerCase());
    if (matched) return matched;
    return aliased;
  }

  return clean;
}

export function getPointsForDiff(absDiff: number): number {
  if (absDiff < 0 || absDiff >= PREDICTION_POINTS_BY_DIFF.length) return 0;
  return PREDICTION_POINTS_BY_DIFF[absDiff];
}

export function computePredictionResults(
  seasonData: PredictionSeasonData,
  liveTableRows?: LivePlTeamRow[]
): ComputedPredictionResults {
  const actualOrder =
    liveTableRows && liveTableRows.length === 20
      ? liveTableRows.map((r) => normalizePlTeamForSeason(r.team, seasonData.fallbackActual))
      : seasonData.fallbackActual;

  const actualPosByTeam = new Map<string, number>();
  actualOrder.forEach((team, idx) => {
    actualPosByTeam.set(team.toLowerCase(), idx + 1);
  });

  const liveByTeam = new Map<string, LivePlTeamRow>();
  if (liveTableRows) {
    liveTableRows.forEach((r) => {
      const normalized = normalizePlTeamForSeason(r.team, seasonData.fallbackActual);
      liveByTeam.set(normalized.toLowerCase(), { ...r, team: normalized });
    });
  }

  // Evaluate each manager's 20 picks
  const rawManagers: ManagerPredictionSummary[] = seasonData.managers.map((mgr) => {
    let totalPoints = 0;
    let exactHits = 0;
    let withinOne = 0;
    let absDiffSum = 0;
    let validCount = 0;

    const picks: ManagerPickEvaluation[] = mgr.picks.map((team, idx) => {
      const predictedPos = idx + 1;
      const actualPos = actualPosByTeam.get(team.toLowerCase()) ?? null;
      const diff = actualPos !== null ? predictedPos - actualPos : null;
      const absDiff = diff !== null ? Math.abs(diff) : null;
      const points = absDiff !== null ? getPointsForDiff(absDiff) : 0;

      totalPoints += points;
      if (absDiff !== null) {
        absDiffSum += absDiff;
        validCount++;
        if (absDiff === 0) exactHits++;
        if (absDiff <= 1) withinOne++;
      }

      return {
        predictedPos,
        team,
        actualPos,
        diff,
        absDiff,
        points,
      };
    });

    const worstPick =
      picks.length > 0
        ? [...picks].sort((a, b) => (b.absDiff ?? 0) - (a.absDiff ?? 0))[0]
        : null;

    return {
      name: mgr.name,
      rank: 1,
      totalPoints,
      gapToLeader: 0,
      exactHits,
      withinOne,
      avgAbsDiff: validCount > 0 ? absDiffSum / validCount : 0,
      picks,
      worstPick,
    };
  });

  // Compute competition ranks (ties share rank)
  const sortedScores = [...new Set(rawManagers.map((m) => m.totalPoints))].sort((a, b) => b - a);
  const topScore = sortedScores[0] ?? 0;

  rawManagers.forEach((m) => {
    m.rank = rawManagers.filter((other) => other.totalPoints > m.totalPoints).length + 1;
    m.gapToLeader = m.totalPoints - topScore;
  });

  const rankedManagers = [...rawManagers].sort(
    (a, b) =>
      b.totalPoints - a.totalPoints ||
      b.exactHits - a.exactHits ||
      a.avgAbsDiff - b.avgAbsDiff
  );

  // Compute Group Average (Consensus) predicted table — matches spreadsheet columns O & P
  const teamPosSum = new Map<string, { team: string; sum: number; count: number }>();
  const teamPointsSum = new Map<string, number>();

  rawManagers.forEach((mgr) => {
    mgr.picks.forEach((p) => {
      const key = p.team.toLowerCase();
      const prev = teamPosSum.get(key) ?? { team: p.team, sum: 0, count: 0 };
      prev.sum += p.predictedPos;
      prev.count += 1;
      teamPosSum.set(key, prev);

      teamPointsSum.set(key, (teamPointsSum.get(key) ?? 0) + p.points);
    });
  });

  const consensusSorted = Array.from(teamPosSum.values())
    .map((entry) => {
      const avgPredictedPos = entry.sum / entry.count;
      const actualPos = actualPosByTeam.get(entry.team.toLowerCase()) ?? null;
      return {
        team: entry.team,
        avgPredictedPos,
        actualPos,
        deltaFromConsensus: actualPos !== null ? avgPredictedPos - actualPos : null,
      };
    })
    .sort((a, b) => a.avgPredictedPos - b.avgPredictedPos || a.team.localeCompare(b.team));

  const consensusTable: ConsensusRow[] = consensusSorted.map((row, idx) => ({
    rank: idx + 1,
    ...row,
  }));

  const avgPosByTeam = new Map<string, number>();
  consensusTable.forEach((c) => avgPosByTeam.set(c.team.toLowerCase(), c.avgPredictedPos));

  const mgrCount = Math.max(1, rawManagers.length);
  const clubBreakdown: ClubBreakdownRow[] = actualOrder.map((team, idx) => {
    const actualPos = idx + 1;
    const key = team.toLowerCase();
    const avgPredictedPos = avgPosByTeam.get(key) ?? null;
    const totalPointsEarned = teamPointsSum.get(key) ?? 0;

    return {
      actualPos,
      team,
      avgPredictedPos,
      deltaFromConsensus:
        avgPredictedPos !== null ? avgPredictedPos - actualPos : null,
      totalPointsEarned,
      avgPointsEarned: totalPointsEarned / mgrCount,
      liveStats: liveByTeam.get(key) ?? null,
    };
  });

  return {
    managers: rankedManagers,
    managersByCol: rawManagers,
    consensusTable,
    clubBreakdown,
    actualOrder,
  };
}

export function loadCachedPlTable(): LivePlTableSnapshot | null {
  try {
    const raw = localStorage.getItem(LIVE_PL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LivePlTableSnapshot;
    if (
      parsed &&
      Array.isArray(parsed.rows) &&
      parsed.rows.length === 20 &&
      typeof parsed.fetchedAt === 'number'
    ) {
      return { ...parsed, source: 'cache' };
    }
  } catch {
    // ignore cache errors
  }
  return null;
}

/**
 * Fetches the live 2026-27 Premier League table from ESPN's public standings API
 * (CORS-enabled, no API key required) and maps all 20 clubs to our 26/27 team names.
 */
export async function fetchLivePremierLeagueTable(
  expectedTeams: string[]
): Promise<LivePlTableSnapshot> {
  const res = await fetch(ESPN_PL_STANDINGS_URL, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Standings request failed (${res.status})`);
  }

  const json = await res.json();
  const standings = json?.children?.[0]?.standings;
  const entries = standings?.entries;
  if (!Array.isArray(entries) || entries.length !== 20) {
    throw new Error('Unexpected Premier League standings response');
  }

  const rows: LivePlTeamRow[] = entries.map((entry: Record<string, unknown>, idx: number) => {
    const teamObj = (entry.team ?? {}) as {
      displayName?: string;
      shortDisplayName?: string;
    };
    const statsList = Array.isArray(entry.stats)
      ? (entry.stats as { name?: string; value?: number; displayValue?: string }[])
      : [];

    const getNum = (name: string): number => {
      const found = statsList.find((s) => s.name === name);
      return typeof found?.value === 'number' ? Math.round(found.value) : 0;
    };
    const getStr = (name: string): string => {
      const found = statsList.find((s) => s.name === name);
      return found?.displayValue ?? '0';
    };

    const rawName = teamObj.displayName || teamObj.shortDisplayName || '';
    const team = normalizePlTeamForSeason(rawName, expectedTeams);

    return {
      rank: idx + 1,
      team,
      gp: getNum('gamesPlayed'),
      w: getNum('wins'),
      d: getNum('ties'),
      l: getNum('losses'),
      gd: getStr('pointDifferential'),
      pts: getNum('points'),
    };
  });

  // Verify the returned league matches the 26/27 Premier League roster (at least 18/20 teams match)
  const expectedLower = new Set(expectedTeams.map((t) => t.toLowerCase()));
  const matchCount = rows.filter((r) => expectedLower.has(r.team.toLowerCase())).length;
  if (matchCount < 18) {
    throw new Error('Live API returned a different Premier League season roster');
  }

  const snapshot: LivePlTableSnapshot = {
    rows,
    seasonName:
      typeof standings?.seasonDisplayName === 'string'
        ? standings.seasonDisplayName
        : '2026-27 Premier League',
    fetchedAt: Date.now(),
    source: 'live',
  };

  try {
    localStorage.setItem(LIVE_PL_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }

  return snapshot;
}
