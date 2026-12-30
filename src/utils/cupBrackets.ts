import {
  CUP_SEASONS,
  CupCompetition,
  CupRound,
  CupSide,
  CupTie,
  SeasonId,
  normalizeName,
} from '../data/seasonsData';
import type { SyncedFplDraftData } from '../types/draftAnalytics';
import type { ComputedSeason } from './calculations';
import {
  ChampionsLeagueRecord,
  ComputedChampionsLeague,
  buildChampionsLeagueCupCompetition,
  computeChampionsLeague,
} from './championsLeague';

export type EditableCupKey = 'league_cup' | 'fa_cup';

export const BYE_TEAM = '__BYE__';

export function isByeTeam(team: string | undefined): boolean {
  return team === BYE_TEAM;
}

export interface CupBracketRecord {
  seasonId: SeasonId;
  cupKey: EditableCupKey;
  legsPerRound: 1 | 2;
  qfTeams: string[]; // 8 team slots (4 QFs x 2 sides), '' = unassigned, '__BYE__' = bye
  scores: number[]; // 28 ints (7 ties x 2 sides x 2 legs), -1 = blank, 0..300 = score
  tieBreakers: number[]; // 7 ints (0 = none, 1 = side A wins draw, 2 = side B wins draw)
}

export interface ComputedTieState {
  tieIndex: number;
  roundIndex: 0 | 1 | 2;
  label: string;
  sideATeam: string;
  sideBTeam: string;
  sideAPlaceholder: string;
  sideBPlaceholder: string;
  legsA: (number | null)[];
  legsB: (number | null)[];
  totalA: number | null;
  totalB: number | null;
  allLegsEntered: boolean;
  isByeTie: boolean;
  isDraw: boolean;
  tieBreaker: number;
  winnerSide: 'a' | 'b' | null;
  winnerTeam: string | null;
  runnerUpTeam: string | null;
}

export const CUP_NAME_TO_KEY: Record<string, EditableCupKey> = {
  'League Cup': 'league_cup',
  'FA Cup': 'fa_cup',
};

export const CUP_KEY_TO_NAME: Record<EditableCupKey, string> = {
  league_cup: 'League Cup',
  fa_cup: 'FA Cup',
};

export const CUP_ROUND_META: Record<
  EditableCupKey,
  {
    legsPerRound: 1 | 2;
    scheduleText: string;
    roundNames: [string, string, string];
    roundGws: [string, string, string];
    defaultRoundGws: [[number, number], [number, number], [number, number]];
  }
> = {
  league_cup: {
    legsPerRound: 2,
    scheduleText: 'Runs from GW 9 to GW 14 (Two-legged ties)',
    roundNames: ['Quarter-finals', 'Semi-finals', 'Final'],
    roundGws: ['GW 9 & 10', 'GW 11 & 12', 'GW 13 & 14'],
    defaultRoundGws: [
      [9, 10],
      [11, 12],
      [13, 14],
    ],
  },
  fa_cup: {
    legsPerRound: 1,
    scheduleText: 'Runs from GW 19 to GW 21 (Single-gameweek knockout)',
    roundNames: ['Quarter-finals', 'Semi-finals', 'Final'],
    roundGws: ['GW 19', 'GW 20', 'GW 21'],
    defaultRoundGws: [
      [19, 19],
      [20, 20],
      [21, 21],
    ],
  },
};

const TEAM_FULL_MANAGERS: Record<string, string> = {
  'Le Saux Solid Crew': 'Chris Richards',
  CrazyNdlovu: 'Max Barnard',
  'Torp of the League': 'Paul Rodney Sant',
  'Schrute Farms F.C.': 'Michael Hooper',
  "Papa Lloyd's Wives": 'Nicholas Lloyd',
  'Team Nog': 'Michael Norris',
  'Aston Thrillerus': 'Chris Mitchell',
  Wales: 'Ed Roberts',
};

export function normalizeTeamName(raw: string | undefined): string {
  if (!raw) return '';
  if (raw === BYE_TEAM) return BYE_TEAM;
  return raw.replace(/[\u2018\u2019]/g, "'").trim();
}

export function getTeamManagerSubtitle(teamName: string, season?: ComputedSeason): string {
  const clean = normalizeTeamName(teamName);
  if (season) {
    const matched = season.managers.find(
      (m) =>
        (m.teamName && normalizeTeamName(m.teamName).toLowerCase() === clean.toLowerCase()) ||
        m.name.toLowerCase() === clean.toLowerCase()
    );
    if (matched) {
      return TEAM_FULL_MANAGERS[clean] || matched.name;
    }
  }
  return TEAM_FULL_MANAGERS[clean] || normalizeName(clean);
}

export function getScoreSlotIndex(
  tieIndex: number,
  sideIndex: 0 | 1,
  legIndex: 0 | 1
): number {
  return tieIndex * 4 + sideIndex * 2 + legIndex;
}

export function createEmptyCupBracket(
  seasonId: SeasonId,
  cupKey: EditableCupKey
): CupBracketRecord {
  return {
    seasonId,
    cupKey,
    legsPerRound: CUP_ROUND_META[cupKey].legsPerRound,
    qfTeams: Array(8).fill(''),
    scores: Array(28).fill(-1),
    tieBreakers: Array(7).fill(0),
  };
}

/**
 * Seeds the editable bracket state from the static baseline data (e.g. 26/27 League Cup)
 * or returns a blank ready-to-edit 8-team knockout bracket (e.g. FA Cup or custom seasons).
 */
export function getBaselineCupBracket(
  seasonId: SeasonId,
  cupKey: EditableCupKey
): CupBracketRecord {
  const empty = createEmptyCupBracket(seasonId, cupKey);
  const compName = CUP_KEY_TO_NAME[cupKey];
  const staticComp = CUP_SEASONS[seasonId]?.[compName];
  if (!staticComp?.rounds || staticComp.rounds.length < 3) {
    return empty;
  }

  const qfTeams = Array<string>(8).fill('');
  const scores = Array<number>(28).fill(-1);
  const tieBreakers = Array<number>(7).fill(0);

  const qfTies = staticComp.rounds[0]?.ties ?? [];
  for (let t = 0; t < Math.min(4, qfTies.length); t++) {
    qfTeams[t * 2] = normalizeTeamName(qfTies[t].a.team);
    qfTeams[t * 2 + 1] = normalizeTeamName(qfTies[t].b.team);
  }

  const flatTies: (CupTie | undefined)[] = [
    staticComp.rounds[0]?.ties[0],
    staticComp.rounds[0]?.ties[1],
    staticComp.rounds[0]?.ties[2],
    staticComp.rounds[0]?.ties[3],
    staticComp.rounds[1]?.ties[0],
    staticComp.rounds[1]?.ties[1],
    staticComp.rounds[2]?.ties[0],
  ];

  flatTies.forEach((tie, tieIndex) => {
    if (!tie) return;
    const legsA = tie.a.legs ?? [];
    const legsB = tie.b.legs ?? [];
    for (let leg = 0; leg < empty.legsPerRound; leg++) {
      const va = legsA[leg];
      const vb = legsB[leg];
      if (typeof va === 'number' && Number.isInteger(va) && va >= 0 && va <= 300) {
        scores[getScoreSlotIndex(tieIndex, 0, leg as 0 | 1)] = va;
      }
      if (typeof vb === 'number' && Number.isInteger(vb) && vb >= 0 && vb <= 300) {
        scores[getScoreSlotIndex(tieIndex, 1, leg as 0 | 1)] = vb;
      }
    }
  });

  return {
    ...empty,
    qfTeams,
    scores,
    tieBreakers,
  };
}

function readLegs(
  scores: number[],
  tieIndex: number,
  sideIndex: 0 | 1,
  legsPerRound: 1 | 2
): (number | null)[] {
  const result: (number | null)[] = [];
  for (let leg = 0; leg < legsPerRound; leg++) {
    const raw = scores[getScoreSlotIndex(tieIndex, sideIndex, leg as 0 | 1)];
    result.push(typeof raw === 'number' && raw >= 0 ? raw : null);
  }
  return result;
}

function sumLegs(legs: (number | null)[]): number | null {
  const entered = legs.filter((v): v is number => v !== null);
  if (entered.length === 0) return null;
  return entered.reduce((acc, n) => acc + n, 0);
}

/**
 * Computes all 7 knockout ties (4 QFs -> 2 SFs -> 1 Final) with automatic totals,
 * automatic bye advancement, and automatic winner advancement into the next round.
 */
export function computeBracketTies(bracket: CupBracketRecord): ComputedTieState[] {
  const { legsPerRound, qfTeams, scores, tieBreakers } = bracket;
  const ties: ComputedTieState[] = [];

  const evaluateTie = (
    tieIndex: number,
    roundIndex: 0 | 1 | 2,
    label: string,
    sideATeam: string,
    sideBTeam: string,
    sideAPlaceholder: string,
    sideBPlaceholder: string
  ): ComputedTieState => {
    const byeA = isByeTeam(sideATeam);
    const byeB = isByeTeam(sideBTeam);
    const realA = Boolean(sideATeam && !byeA);
    const realB = Boolean(sideBTeam && !byeB);
    const isByeTie = (realA && byeB) || (realB && byeA);

    const legsA = readLegs(scores, tieIndex, 0, legsPerRound);
    const legsB = readLegs(scores, tieIndex, 1, legsPerRound);
    const totalA = sumLegs(legsA);
    const totalB = sumLegs(legsB);

    const allLegsEntered =
      legsA.every((v) => v !== null) && legsB.every((v) => v !== null);
    const bothRealTeams = realA && realB;
    const isDraw =
      !isByeTie &&
      bothRealTeams &&
      allLegsEntered &&
      totalA !== null &&
      totalB !== null &&
      totalA === totalB;
    const tb = tieBreakers[tieIndex] ?? 0;

    let winnerSide: 'a' | 'b' | null = null;
    if (realA && byeB) {
      winnerSide = 'a';
    } else if (realB && byeA) {
      winnerSide = 'b';
    } else if (bothRealTeams && allLegsEntered && totalA !== null && totalB !== null) {
      if (totalA > totalB) {
        winnerSide = 'a';
      } else if (totalB > totalA) {
        winnerSide = 'b';
      } else if (tb === 1) {
        winnerSide = 'a';
      } else if (tb === 2) {
        winnerSide = 'b';
      }
    }

    const winnerTeam =
      winnerSide === 'a'
        ? realA
          ? sideATeam
          : null
        : winnerSide === 'b'
        ? realB
          ? sideBTeam
          : null
        : null;
    const runnerUpTeam =
      winnerSide === 'a'
        ? realB
          ? sideBTeam
          : null
        : winnerSide === 'b'
        ? realA
          ? sideATeam
          : null
        : null;

    return {
      tieIndex,
      roundIndex,
      label,
      sideATeam,
      sideBTeam,
      sideAPlaceholder,
      sideBPlaceholder,
      legsA,
      legsB,
      totalA,
      totalB,
      allLegsEntered,
      isByeTie,
      isDraw,
      tieBreaker: tb,
      winnerSide,
      winnerTeam,
      runnerUpTeam,
    };
  };

  // Quarter-finals (ties 0..3)
  for (let i = 0; i < 4; i++) {
    ties.push(
      evaluateTie(
        i,
        0,
        `QF ${i + 1}`,
        normalizeTeamName(qfTeams[i * 2]),
        normalizeTeamName(qfTeams[i * 2 + 1]),
        'TBD',
        'TBD'
      )
    );
  }

  // Semi-finals (ties 4..5) auto-populated from QF winners (including Byes)
  ties.push(
    evaluateTie(
      4,
      1,
      'SF 1',
      ties[0].winnerTeam ?? '',
      ties[1].winnerTeam ?? '',
      'Winner of QF 1',
      'Winner of QF 2'
    )
  );
  ties.push(
    evaluateTie(
      5,
      1,
      'SF 2',
      ties[2].winnerTeam ?? '',
      ties[3].winnerTeam ?? '',
      'Winner of QF 3',
      'Winner of QF 4'
    )
  );

  // Final (tie 6) auto-populated from SF winners
  ties.push(
    evaluateTie(
      6,
      2,
      'Final',
      ties[4].winnerTeam ?? '',
      ties[5].winnerTeam ?? '',
      'Winner of SF 1',
      'Winner of SF 2'
    )
  );

  return ties;
}

/**
 * Automatically fills blank (-1) cup score slots from the season's synced gameweeks,
 * progressing round-by-round (QF -> SF -> Final) while preserving any manually entered scores.
 */
export function autoSyncBracketWithSeason(
  bracket: CupBracketRecord,
  season?: ComputedSeason
): { record: CupBracketRecord; autoFilledCount: number } {
  if (!season) return { record: bracket, autoFilledCount: 0 };
  const hasAnyTeam = bracket.qfTeams.some((t) => normalizeTeamName(t).length > 0);
  if (!hasAnyTeam) return { record: bracket, autoFilledCount: 0 };

  const meta = CUP_ROUND_META[bracket.cupKey];
  const nextScores = [...bracket.scores];
  let autoFilledCount = 0;

  for (let roundIdx = 0 as 0 | 1 | 2; roundIdx <= 2; roundIdx = (roundIdx + 1) as 0 | 1 | 2) {
    const tiesNow = computeBracketTies({ ...bracket, scores: nextScores });
    const roundTies = tiesNow.filter((t) => t.roundIndex === roundIdx);
    const roundGws = meta.defaultRoundGws[roundIdx];

    for (const tie of roundTies) {
      if (tie.isByeTie) continue;
      const sides: { sideIdx: 0 | 1; team: string }[] = [
        { sideIdx: 0, team: tie.sideATeam },
        { sideIdx: 1, team: tie.sideBTeam },
      ];

      for (const { sideIdx, team } of sides) {
        if (!team || isByeTeam(team)) continue;
        for (let leg = 0; leg < bracket.legsPerRound; leg++) {
          const slot = getScoreSlotIndex(tie.tieIndex, sideIdx, leg as 0 | 1);
          if (nextScores[slot] >= 0) continue; // Keep manual overrides untouched
          const gw = roundGws[leg];
          const syncedScore = lookupTeamGwScore(season, team, gw);
          if (syncedScore !== null) {
            nextScores[slot] = Math.min(300, syncedScore);
            autoFilledCount += 1;
          }
        }
      }
    }
  }

  return {
    record: autoFilledCount > 0 ? { ...bracket, scores: nextScores } : bracket,
    autoFilledCount,
  };
}

/**
 * Converts a CupBracketRecord into the CupCompetition display model used by CupView & StandingsView.
 * Automatically syncs blank score slots from played season gameweeks so FA Cup & League Cup
 * update live without manual score entry once QF teams are set in the bracket.
 */
export function buildCupCompetitionFromBracket(
  bracket: CupBracketRecord,
  season?: ComputedSeason
): CupCompetition {
  const meta = CUP_ROUND_META[bracket.cupKey];
  const hasAnyTeam = bracket.qfTeams.some((t) => normalizeTeamName(t).length > 0);
  const hasAnyScore = bracket.scores.some((s) => s >= 0);

  if (!hasAnyTeam && !hasAnyScore) {
    return {
      subtitle: meta.scheduleText,
    };
  }

  const { record: syncedBracket } = autoSyncBracketWithSeason(bracket, season);
  const ties = computeBracketTies(syncedBracket);

  const resolveDisplayMgr = (team: string): string => {
    const clean = normalizeTeamName(team);
    if (season) {
      const matched = season.managers.find(
        (m) =>
          (m.teamName && normalizeTeamName(m.teamName).toLowerCase() === clean.toLowerCase()) ||
          m.name.toLowerCase() === clean.toLowerCase()
      );
      if (matched) return matched.name;
    }
    return normalizeName(clean);
  };

  const toSide = (
    team: string,
    placeholder: string,
    legs: (number | null)[],
    isByeTie: boolean
  ): CupSide => {
    if (isByeTeam(team)) {
      return { placeholder: 'BYE' };
    }
    if (!team) {
      return { placeholder };
    }
    return {
      team,
      mgr: getTeamManagerSubtitle(team, season),
      legs: isByeTie ? undefined : legs,
    };
  };

  const toCupTie = (t: ComputedTieState): CupTie => {
    let note: string | undefined;
    if (t.isByeTie && t.winnerTeam) {
      note = `${t.winnerTeam} (${resolveDisplayMgr(t.winnerTeam)}) receives a bye to the next round`;
    } else if (t.isDraw && t.winnerTeam) {
      note = `Tie-breaker won by ${t.winnerTeam} (${resolveDisplayMgr(t.winnerTeam)})`;
    } else if (t.isDraw && !t.winnerTeam) {
      note = 'Aggregate tied — tie-breaker required';
    }
    return {
      a: toSide(t.sideATeam, t.sideAPlaceholder, t.legsA, t.isByeTie),
      b: toSide(t.sideBTeam, t.sideBPlaceholder, t.legsB, t.isByeTie),
      note,
      winnerSide: t.winnerSide,
    };
  };

  const rounds: CupRound[] = [
    {
      name: meta.roundNames[0],
      gws: meta.roundGws[0],
      ties: [toCupTie(ties[0]), toCupTie(ties[1]), toCupTie(ties[2]), toCupTie(ties[3])],
    },
    {
      name: meta.roundNames[1],
      gws: meta.roundGws[1],
      ties: [toCupTie(ties[4]), toCupTie(ties[5])],
    },
    {
      name: meta.roundNames[2],
      gws: meta.roundGws[2],
      ties: [toCupTie(ties[6])],
    },
  ];

  const finalTie = ties[6];
  let subtitle = meta.scheduleText;
  if (finalTie.winnerTeam && finalTie.runnerUpTeam) {
    subtitle = `${meta.scheduleText} · Winner: ${finalTie.winnerTeam} (${resolveDisplayMgr(
      finalTie.winnerTeam
    )}) · Runner-up: ${finalTie.runnerUpTeam} (${resolveDisplayMgr(finalTie.runnerUpTeam)})`;
  }

  return {
    subtitle,
    rounds,
  };
}

/**
 * Merges static CUP_SEASONS (or default custom-season cup shells) with live Firestore cup overrides.
 */
export function resolveSeasonCups(
  season: ComputedSeason,
  cloudCupsForSeason: Partial<Record<EditableCupKey, CupBracketRecord>> = {},
  cloudChampionsLeague?: ChampionsLeagueRecord | null,
  draftData?: SyncedFplDraftData | null
): Record<string, CupCompetition> | undefined {
  const staticCups = CUP_SEASONS[season.id];
  const supportsEditableCups = season.id === '2627' || Boolean(season.config.isCustom);

  if (!staticCups && !supportsEditableCups) return undefined;

  const baseCups: Record<string, CupCompetition> = staticCups
    ? { ...staticCups }
    : {
        'League Cup': { subtitle: CUP_ROUND_META.league_cup.scheduleText },
        'FA Cup': { subtitle: CUP_ROUND_META.fa_cup.scheduleText },
        'Champions League': {
          subtitle: '7-GW League Phase (GW 23–29) · 2-Legged SFs · 1-Leg Final',
        },
      };

  if (!supportsEditableCups) return baseCups;

  (['league_cup', 'fa_cup'] as EditableCupKey[]).forEach((key) => {
    const cloudDoc = cloudCupsForSeason[key];
    if (cloudDoc) {
      baseCups[CUP_KEY_TO_NAME[key]] = buildCupCompetitionFromBracket(cloudDoc, season);
    }
  });

  if (cloudChampionsLeague) {
    const computedCl = computeChampionsLeague(cloudChampionsLeague, season, draftData);
    if (computedCl) {
      baseCups['Champions League'] = buildChampionsLeagueCupCompetition(computedCl);
    }
  }

  return baseCups;
}

/**
 * Returns participating team options for a season (used to populate QF bracket dropdowns & GW score lookup).
 */
export function getSeasonTeamOptions(
  season: ComputedSeason
): { colIndex: number; team: string; manager: string }[] {
  return season.managers.map((mgr) => {
    const team = normalizeTeamName(mgr.teamName || mgr.rawName || mgr.name);
    return {
      colIndex: mgr.colIndex,
      team,
      manager: mgr.name,
    };
  });
}

/**
 * Looks up a team's saved Gameweek score from the active ComputedSeason.
 */
export function lookupTeamGwScore(
  season: ComputedSeason,
  teamName: string,
  gw: number
): number | null {
  const clean = normalizeTeamName(teamName);
  if (!clean || isByeTeam(clean)) return null;
  const gwRow = season.gameweeks.find((g) => g.gw === gw && g.played);
  if (!gwRow) return null;

  const matchedMgr = season.managers.find(
    (m) =>
      (m.teamName && normalizeTeamName(m.teamName).toLowerCase() === clean.toLowerCase()) ||
      normalizeTeamName(m.rawName).toLowerCase() === clean.toLowerCase() ||
      m.name.toLowerCase() === clean.toLowerCase() ||
      m.name.toLowerCase() === normalizeName(clean).toLowerCase()
  );
  if (!matchedMgr) return null;

  const val = gwRow.scores[matchedMgr.colIndex]?.value;
  return typeof val === 'number' && Number.isInteger(val) && val >= 0 ? val : null;
}

function parseRoundGwsLabel(gwsLabel: string): number[] {
  const matches = gwsLabel.match(/\d+/g);
  if (!matches) return [];
  return matches.map((m) => Number(m)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 38);
}

/**
 * Builds concise WhatsApp/chat-ready recap lines for EVERY cup competition
 * (League Cup, FA Cup, and Champions League) that has matches taking place in `gw`.
 */
export function buildGwCupRecapLines(
  gw: number,
  seasonCups?: Record<string, CupCompetition>,
  computedCl?: ComputedChampionsLeague | null
): string[] {
  const lines: string[] = [];

  // 1. Knockout cups (League Cup & FA Cup)
  if (seasonCups) {
    for (const [cupName, comp] of Object.entries(seasonCups)) {
      if (cupName === 'Champions League') continue;
      const rounds = comp.rounds ?? [];
      for (const round of rounds) {
        const roundGws = parseRoundGwsLabel(round.gws);
        const legIdx = roundGws.indexOf(gw);
        if (legIdx === -1) continue;

        const isTwoLegged = roundGws.length > 1;
        const tieLines: string[] = [];

        for (const tie of round.ties) {
          if (tie.a.placeholder || tie.b.placeholder || !tie.a.team || !tie.b.team) continue;
          const legA = tie.a.legs?.[legIdx] ?? null;
          const legB = tie.b.legs?.[legIdx] ?? null;
          if (legA === null || legB === null) continue;

          if (isTwoLegged && legIdx === 1) {
            const aggA = (tie.a.legs ?? []).reduce<number>((s, v) => s + (v ?? 0), 0);
            const aggB = (tie.b.legs ?? []).reduce<number>((s, v) => s + (v ?? 0), 0);
            const winnerTeam =
              tie.winnerSide === 'a'
                ? tie.a.team
                : tie.winnerSide === 'b'
                ? tie.b.team
                : aggA > aggB
                ? tie.a.team
                : aggB > aggA
                ? tie.b.team
                : null;
            const suffix = winnerTeam
              ? round.name === 'Final'
                ? ` (Agg ${aggA}–${aggB} · ${winnerTeam} wins!)`
                : ` (Agg ${aggA}–${aggB} · ${winnerTeam} advances)`
              : ` (Agg ${aggA}–${aggB} · Level)`;
            tieLines.push(`• ${tie.a.team} ${legA}–${legB} ${tie.b.team}${suffix}`);
          } else if (!isTwoLegged) {
            const winnerTeam =
              tie.winnerSide === 'a'
                ? tie.a.team
                : tie.winnerSide === 'b'
                ? tie.b.team
                : legA > legB
                ? tie.a.team
                : legB > legA
                ? tie.b.team
                : null;
            const suffix = winnerTeam
              ? round.name === 'Final'
                ? ` (${winnerTeam} wins!)`
                : ` (${winnerTeam} advances)`
              : ' (Tied)';
            tieLines.push(`• ${tie.a.team} ${legA}–${legB} ${tie.b.team}${suffix}`);
          } else {
            tieLines.push(`• ${tie.a.team} ${legA}–${legB} ${tie.b.team}`);
          }
        }

        if (tieLines.length > 0) {
          const legSuffix = isTwoLegged ? ` Leg ${legIdx + 1}` : '';
          lines.push(`🏟️ ${cupName} — ${round.name}${legSuffix}:`);
          lines.push(...tieLines);
        }
      }
    }
  }

  // 2. Champions League (League Phase + 2-Legged SFs + 1-Leg Final)
  if (computedCl) {
    const { record, rounds, standings, sf1, sf2, finalTie } = computedCl;

    // Group stage round in this GW?
    const clGroupRound = rounds.find((r) => r.gw === gw && r.played);
    if (clGroupRound) {
      lines.push(`⭐ Champions League — League Phase Rd ${clGroupRound.roundNumber}:`);
      for (const m of clGroupRound.matches) {
        if (m.scoreA === null || m.scoreB === null) continue;
        const drawTag = m.winner === 'draw' ? ' (Draw)' : '';
        lines.push(`• ${m.teamA} ${m.scoreA}–${m.scoreB} ${m.teamB}${drawTag}`);
      }
      const top4 = standings
        .slice(0, 4)
        .map((s) => `${s.rank}. ${s.team} (${s.tablePoints}pts)`)
        .join(', ');
      if (top4) {
        lines.push(`  Top 4: ${top4}`);
      }
    }

    // Semi-finals leg 1 or 2?
    const sfLegIdx = record.sfGws.indexOf(gw);
    if (sfLegIdx !== -1) {
      const sfLines: string[] = [];
      for (const sf of [sf1, sf2]) {
        if (!sf.confirmed || !sf.sideA.team || !sf.sideB.team) continue;
        const lA = sf.sideA.legs[sfLegIdx];
        const lB = sf.sideB.legs[sfLegIdx];
        if (lA === null || lB === null) continue;
        if (sfLegIdx === 1 && sf.sideA.total !== null && sf.sideB.total !== null) {
          const adv = sf.winnerTeam ? ` · ${sf.winnerTeam} advances` : '';
          sfLines.push(
            `• ${sf.sideA.team} ${lA}–${lB} ${sf.sideB.team} (Agg ${sf.sideA.total}–${sf.sideB.total}${adv})`
          );
        } else {
          sfLines.push(`• ${sf.sideA.team} ${lA}–${lB} ${sf.sideB.team}`);
        }
      }
      if (sfLines.length > 0) {
        lines.push(`⭐ Champions League — Semi-finals Leg ${sfLegIdx + 1}:`);
        lines.push(...sfLines);
      }
    }

    // Final (1 leg)?
    if (
      record.finalGw === gw &&
      finalTie.confirmed &&
      finalTie.sideA.team &&
      finalTie.sideB.team &&
      finalTie.sideA.legs[0] !== null &&
      finalTie.sideB.legs[0] !== null
    ) {
      lines.push(`⭐ Champions League — Final:`);
      const champSuffix = finalTie.winnerTeam ? ` (${finalTie.winnerTeam} wins!)` : '';
      lines.push(
        `• ${finalTie.sideA.team} ${finalTie.sideA.legs[0]}–${finalTie.sideB.legs[0]} ${finalTie.sideB.team}${champSuffix}`
      );
    }
  }

  return lines;
}
