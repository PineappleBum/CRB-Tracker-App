import {
  CUP_SEASONS,
  CupCompetition,
  CupRound,
  CupSide,
  CupTie,
  SEASON_CONFIGS,
  SeasonId,
  normalizeName,
} from '../data/seasonsData';

export type EditableCupKey = 'league_cup' | 'fa_cup';

export const BYE_TEAM = '__BYE__';

export function isByeTeam(team: string | undefined): boolean {
  return team === BYE_TEAM;
}

export interface CupBracketRecord {
  seasonId: '2627';
  cupKey: EditableCupKey;
  legsPerRound: 1 | 2;
  qfTeams: string[];      // 8 team slots (4 QFs x 2 sides), '' = unassigned, '__BYE__' = bye
  scores: number[];       // 28 ints (7 ties x 2 sides x 2 legs), -1 = blank, 0..300 = score
  tieBreakers: number[];  // 7 ints (0 = none, 1 = side A wins draw, 2 = side B wins draw)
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
  }
> = {
  league_cup: {
    legsPerRound: 2,
    scheduleText: 'Runs from GW 9 to GW 14 (Two-legged ties)',
    roundNames: ['Quarter-finals', 'Semi-finals', 'Final'],
    roundGws: ['GW 9 & 10', 'GW 11 & 12', 'GW 13 & 14'],
  },
  fa_cup: {
    legsPerRound: 1,
    scheduleText: 'Runs from GW 19 to GW 21 (Single-gameweek knockout)',
    roundNames: ['Quarter-finals', 'Semi-finals', 'Final'],
    roundGws: ['GW 19', 'GW 20', 'GW 21'],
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

export function getTeamManagerSubtitle(teamName: string): string {
  const clean = normalizeTeamName(teamName);
  return TEAM_FULL_MANAGERS[clean] || normalizeName(clean);
}

export function getScoreSlotIndex(
  tieIndex: number,
  sideIndex: 0 | 1,
  legIndex: 0 | 1
): number {
  return tieIndex * 4 + sideIndex * 2 + legIndex;
}

export function createEmptyCupBracket(cupKey: EditableCupKey): CupBracketRecord {
  return {
    seasonId: '2627',
    cupKey,
    legsPerRound: CUP_ROUND_META[cupKey].legsPerRound,
    qfTeams: Array(8).fill(''),
    scores: Array(28).fill(-1),
    tieBreakers: Array(7).fill(0),
  };
}

/**
 * Seeds the editable bracket state from the static baseline data (e.g. 26/27 League Cup)
 * or returns a blank ready-to-edit 8-team knockout bracket (e.g. 26/27 FA Cup).
 */
export function getBaselineCupBracket(cupKey: EditableCupKey): CupBracketRecord {
  const empty = createEmptyCupBracket(cupKey);
  const compName = CUP_KEY_TO_NAME[cupKey];
  const staticComp = CUP_SEASONS['2627']?.[compName];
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
      winnerSide === 'a' ? (realA ? sideATeam : null) : winnerSide === 'b' ? (realB ? sideBTeam : null) : null;
    const runnerUpTeam =
      winnerSide === 'a' ? (realB ? sideBTeam : null) : winnerSide === 'b' ? (realA ? sideATeam : null) : null;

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
 * Converts a CupBracketRecord into the CupCompetition display model used by CupView & StandingsView.
 */
export function buildCupCompetitionFromBracket(bracket: CupBracketRecord): CupCompetition {
  const meta = CUP_ROUND_META[bracket.cupKey];
  const hasAnyTeam = bracket.qfTeams.some((t) => normalizeTeamName(t).length > 0);
  const hasAnyScore = bracket.scores.some((s) => s >= 0);

  if (!hasAnyTeam && !hasAnyScore) {
    return {
      subtitle: meta.scheduleText,
    };
  }

  const ties = computeBracketTies(bracket);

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
      mgr: getTeamManagerSubtitle(team),
      legs: isByeTie ? undefined : legs,
    };
  };

  const toCupTie = (t: ComputedTieState): CupTie => {
    let note: string | undefined;
    if (t.isByeTie && t.winnerTeam) {
      note = `${t.winnerTeam} (${normalizeName(t.winnerTeam)}) receives a bye to the next round`;
    } else if (t.isDraw && t.winnerTeam) {
      note = `Tie-breaker won by ${t.winnerTeam} (${normalizeName(t.winnerTeam)})`;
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
    subtitle = `${meta.scheduleText} · Winner: ${finalTie.winnerTeam} (${normalizeName(
      finalTie.winnerTeam
    )}) · Runner-up: ${finalTie.runnerUpTeam} (${normalizeName(finalTie.runnerUpTeam)})`;
  }

  return {
    subtitle,
    rounds,
  };
}

/**
 * Merges static CUP_SEASONS with live Firestore cup overrides for a given season.
 */
export function resolveSeasonCups(
  seasonId: SeasonId,
  cloudCups: Partial<Record<EditableCupKey, CupBracketRecord>>
): Record<string, CupCompetition> | undefined {
  const staticCups = CUP_SEASONS[seasonId];
  if (!staticCups) return undefined;
  if (seasonId !== '2627') return staticCups;

  const merged: Record<string, CupCompetition> = { ...staticCups };

  (['league_cup', 'fa_cup'] as EditableCupKey[]).forEach((key) => {
    const cloudDoc = cloudCups[key];
    if (cloudDoc) {
      merged[CUP_KEY_TO_NAME[key]] = buildCupCompetitionFromBracket(cloudDoc);
    }
  });

  return merged;
}

/**
 * Returns the participating team names for a season (used to populate the QF bracket dropdowns).
 */
export function getSeasonTeamOptions(seasonId: SeasonId): { team: string; manager: string }[] {
  const cfg = SEASON_CONFIGS[seasonId];
  return cfg.managers.map((raw) => {
    const team = normalizeTeamName(raw);
    return {
      team,
      manager: normalizeName(team),
    };
  });
}
