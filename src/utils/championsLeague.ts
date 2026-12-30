import { CupCompetition, CupRound, CupTie, SeasonId } from '../data/seasonsData';
import { SyncedFplDraftData } from '../types/draftAnalytics';
import { ComputedSeason } from './calculations';
import { getTeamManagerSubtitle, lookupTeamGwScore, normalizeTeamName } from './cupBrackets';

export interface ChampionsLeagueRecord {
  seasonId: SeasonId;
  startGw: number;
  groupGws: number[]; // length 7
  sfGws: [number, number]; // length 2
  finalGw: number;
  teams: string[]; // length 8
  fixturesCsv: string; // 7 rounds x 4 pairs (exact 111 chars)
  koTieBreakers: [number, number, number]; // [sf1, sf2, final]: 0 = auto, 1 = A, 2 = B
  elKoTieBreakers?: [number, number, number]; // [elSf1, elSf2, elFinal]: 0 = auto, 1 = A, 2 = B
}

export interface ClSchedule {
  startGw: number;
  groupGws: number[];
  sfGws: [number, number];
  finalGw: number;
}

export interface ClFixture {
  roundIndex: number; // 0..6
  gw: number;
  matchIndex: number; // 0..3
  teamAIdx: number;
  teamBIdx: number;
  teamA: string;
  teamB: string;
  mgrA: string;
  mgrB: string;
  scoreA: number | null;
  scoreB: number | null;
  played: boolean;
  winner: 'a' | 'b' | 'draw' | null;
}

export interface ClRoundFixtures {
  roundIndex: number;
  roundNumber: number;
  gw: number;
  played: boolean;
  matches: ClFixture[];
}

export interface ClStandingRow {
  teamIdx: number;
  team: string;
  mgr: string;
  colIndex: number;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  pointsFor: number;
  pointsAgainst: number;
  pointsDiff: number;
  tablePoints: number;
  form: ('W' | 'D' | 'L')[];
  qualified: boolean;
}

export interface ClKnockoutTie {
  id: 'sf1' | 'sf2' | 'final';
  tieIndex: 0 | 1 | 2;
  label: string;
  gws: number[];
  isTwoLegged: boolean;
  confirmed: boolean;
  projected: boolean;
  sideA: {
    seedLabel: string;
    teamIdx: number | null;
    team: string | null;
    mgr: string | null;
    legs: (number | null)[];
    total: number | null;
  };
  sideB: {
    seedLabel: string;
    teamIdx: number | null;
    team: string | null;
    mgr: string | null;
    legs: (number | null)[];
    total: number | null;
  };
  allLegsPlayed: boolean;
  isDraw: boolean;
  winnerSide: 'a' | 'b' | null;
  winnerTeamIdx: number | null;
  winnerTeam: string | null;
  runnerUpTeam: string | null;
  note?: string;
}

export interface ComputedChampionsLeague {
  record: ChampionsLeagueRecord;
  rounds: ClRoundFixtures[];
  standings: ClStandingRow[];
  groupRoundsPlayed: number;
  groupComplete: boolean;
  sf1: ClKnockoutTie;
  sf2: ClKnockoutTie;
  finalTie: ClKnockoutTie;
  champion: { team: string; mgr: string } | null;
  runnerUp: { team: string; mgr: string } | null;
  elSf1: ClKnockoutTie;
  elSf2: ClKnockoutTie;
  elFinalTie: ClKnockoutTie;
  europaChampion: { team: string; mgr: string } | null;
  europaRunnerUp: { team: string; mgr: string } | null;
}

function shuffleArray<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Computes the 10-GW Champions League schedule:
 * 7 League Phase GWs + 2 Semi-final leg GWs + 1 Final GW, skipping any selected blank GWs.
 */
export function buildChampionsLeagueSchedule(
  startGw: number,
  skippedGws: number[] = []
): ClSchedule | null {
  const clampedStart = Math.max(1, Math.min(29, Math.round(startGw)));
  const skipSet = new Set(skippedGws);
  const gws: number[] = [];

  for (let gw = clampedStart; gw <= 38 && gws.length < 10; gw++) {
    if (skipSet.has(gw)) continue;
    gws.push(gw);
  }

  if (gws.length < 10) return null;

  return {
    startGw: gws[0],
    groupGws: gws.slice(0, 7),
    sfGws: [gws[7], gws[8]],
    finalGw: gws[9],
  };
}

/**
 * Generates a genuinely random 7-round single round-robin schedule for 8 teams (indices 0..7).
 * Guarantees every team plays exactly 1 match per round and faces every other team exactly once.
 */
export function generateRandomRoundRobinFixtures(): string {
  const perm = shuffleArray([0, 1, 2, 3, 4, 5, 6, 7]);
  const fixed = perm[0];
  let rotating = perm.slice(1); // 7 elements

  const rawRounds: [number, number][][] = [];

  for (let r = 0; r < 7; r++) {
    const roundPairs: [number, number][] = [
      [fixed, rotating[0]],
      [rotating[1], rotating[6]],
      [rotating[2], rotating[5]],
      [rotating[3], rotating[4]],
    ];

    // Randomly orient each pairing and shuffle display order within the round
    const randomizedRound = shuffleArray(
      roundPairs.map(([a, b]): [number, number] => (Math.random() < 0.5 ? [a, b] : [b, a]))
    );
    rawRounds.push(randomizedRound);

    // Rotate clockwise by 1 for next round
    rotating = [rotating[6], ...rotating.slice(0, 6)];
  }

  // Shuffle the order of the 7 rounds themselves
  const shuffledRounds = shuffleArray(rawRounds);

  // Verify mathematical integrity: 28 unique unordered pairs, 8 distinct teams per round
  const seenPairs = new Set<string>();
  for (const round of shuffledRounds) {
    const used = new Set<number>();
    for (const [a, b] of round) {
      if (a === b || used.has(a) || used.has(b)) {
        throw new Error('Invalid round-robin draw generated');
      }
      used.add(a);
      used.add(b);
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (seenPairs.has(key)) {
        throw new Error('Duplicate pairing detected in round-robin draw');
      }
      seenPairs.add(key);
    }
  }
  if (seenPairs.size !== 28) {
    throw new Error('Incomplete round-robin draw');
  }

  return shuffledRounds
    .map((round) => round.map(([a, b]) => `${a}-${b}`).join(','))
    .join(';');
}

export function parseFixturesCsv(fixturesCsv: string): [number, number][][] | null {
  if (typeof fixturesCsv !== 'string' || fixturesCsv.length !== 111) return null;
  const roundParts = fixturesCsv.split(';');
  if (roundParts.length !== 7) return null;

  const rounds: [number, number][][] = [];
  for (const part of roundParts) {
    const matchParts = part.split(',');
    if (matchParts.length !== 4) return null;
    const matches: [number, number][] = [];
    for (const mp of matchParts) {
      const [aStr, bStr] = mp.split('-');
      const a = Number(aStr);
      const b = Number(bStr);
      if (
        !Number.isInteger(a) ||
        !Number.isInteger(b) ||
        a < 0 ||
        a > 7 ||
        b < 0 ||
        b > 7 ||
        a === b
      ) {
        return null;
      }
      matches.push([a, b]);
    }
    rounds.push(matches);
  }
  return rounds;
}

function resolveTeamColIndex(season: ComputedSeason, teamName: string, fallbackIdx: number): number {
  const clean = normalizeTeamName(teamName).toLowerCase();
  const matched = season.managers.find(
    (m) =>
      (m.teamName && normalizeTeamName(m.teamName).toLowerCase() === clean) ||
      normalizeTeamName(m.rawName).toLowerCase() === clean ||
      m.name.toLowerCase() === clean
  );
  return matched ? matched.colIndex : fallbackIdx;
}

function lookupBenchPointsForGws(
  draftData: SyncedFplDraftData | null | undefined,
  colIndex: number,
  gws: number[]
): number | null {
  if (!draftData?.gwBreakdowns) return null;
  let total = 0;
  let foundAny = false;
  for (const gw of gws) {
    const lineup = draftData.gwBreakdowns[gw]?.[colIndex];
    if (lineup && typeof lineup.benchPoints === 'number') {
      total += lineup.benchPoints;
      foundAny = true;
    }
  }
  return foundAny ? total : null;
}

/**
 * Computes the complete Champions League table, round-by-round fixtures, 2-legged Semi-finals,
 * and 1-leg Final directly from the season's synced gameweek scores.
 */
export function computeChampionsLeague(
  record: ChampionsLeagueRecord,
  season: ComputedSeason,
  draftData?: SyncedFplDraftData | null
): ComputedChampionsLeague | null {
  const parsedRounds = parseFixturesCsv(record.fixturesCsv);
  if (!parsedRounds || record.teams.length !== 8 || record.groupGws.length !== 7) {
    return null;
  }

  const teams = record.teams.map((t) => normalizeTeamName(t));
  const mgrs = teams.map((t) => getTeamManagerSubtitle(t, season));
  const colIndices = teams.map((t, idx) => resolveTeamColIndex(season, t, idx));

  const tableStats = teams.map((team, idx) => ({
    teamIdx: idx,
    team,
    mgr: mgrs[idx],
    colIndex: colIndices[idx],
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    tablePoints: 0,
    form: [] as ('W' | 'D' | 'L')[],
  }));

  // Map head-to-head outcomes for secondary tie-breaking when Table Pts & PF are identical
  const h2hWinner = new Map<string, number>();

  let groupRoundsPlayed = 0;
  const rounds: ClRoundFixtures[] = parsedRounds.map((pairs, roundIndex) => {
    const gw = record.groupGws[roundIndex];
    const gwRow = season.gameweeks.find((g) => g.gw === gw && g.played);
    const isRoundPlayed = Boolean(gwRow);
    if (isRoundPlayed) groupRoundsPlayed += 1;

    const matches: ClFixture[] = pairs.map(([aIdx, bIdx], matchIndex) => {
      const scoreA = isRoundPlayed
        ? lookupTeamGwScore(season, teams[aIdx], gw) ?? gwRow?.scores[colIndices[aIdx]]?.value ?? null
        : null;
      const scoreB = isRoundPlayed
        ? lookupTeamGwScore(season, teams[bIdx], gw) ?? gwRow?.scores[colIndices[bIdx]]?.value ?? null
        : null;
      const played = scoreA !== null && scoreB !== null;

      let winner: 'a' | 'b' | 'draw' | null = null;
      if (played) {
        const stA = tableStats[aIdx];
        const stB = tableStats[bIdx];
        stA.played += 1;
        stB.played += 1;
        stA.pointsFor += scoreA;
        stA.pointsAgainst += scoreB;
        stB.pointsFor += scoreB;
        stB.pointsAgainst += scoreA;

        const pairKey = aIdx < bIdx ? `${aIdx}-${bIdx}` : `${bIdx}-${aIdx}`;
        if (scoreA > scoreB) {
          winner = 'a';
          stA.won += 1;
          stA.tablePoints += 3;
          stA.form.push('W');
          stB.lost += 1;
          stB.form.push('L');
          h2hWinner.set(pairKey, aIdx);
        } else if (scoreB > scoreA) {
          winner = 'b';
          stB.won += 1;
          stB.tablePoints += 3;
          stB.form.push('W');
          stA.lost += 1;
          stA.form.push('L');
          h2hWinner.set(pairKey, bIdx);
        } else {
          winner = 'draw';
          stA.drawn += 1;
          stA.tablePoints += 1;
          stA.form.push('D');
          stB.drawn += 1;
          stB.tablePoints += 1;
          stB.form.push('D');
        }
      }

      return {
        roundIndex,
        gw,
        matchIndex,
        teamAIdx: aIdx,
        teamBIdx: bIdx,
        teamA: teams[aIdx],
        teamB: teams[bIdx],
        mgrA: mgrs[aIdx],
        mgrB: mgrs[bIdx],
        scoreA,
        scoreB,
        played,
        winner,
      };
    });

    return {
      roundIndex,
      roundNumber: roundIndex + 1,
      gw,
      played: isRoundPlayed,
      matches,
    };
  });

  // Sort standings: 1) Table Pts (3/1/0), 2) Total FPL Points Scored (PF), 3) H2H, 4) Pts Diff, 5) League rank
  const sorted = [...tableStats].sort((a, b) => {
    if (b.tablePoints !== a.tablePoints) return b.tablePoints - a.tablePoints;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
    const pairKey = a.teamIdx < b.teamIdx ? `${a.teamIdx}-${b.teamIdx}` : `${b.teamIdx}-${a.teamIdx}`;
    const h2h = h2hWinner.get(pairKey);
    if (h2h === a.teamIdx) return -1;
    if (h2h === b.teamIdx) return 1;
    const diffA = a.pointsFor - a.pointsAgainst;
    const diffB = b.pointsFor - b.pointsAgainst;
    if (diffB !== diffA) return diffB - diffA;
    const seasonRankA = season.managers[a.colIndex]?.rank ?? a.teamIdx + 1;
    const seasonRankB = season.managers[b.colIndex]?.rank ?? b.teamIdx + 1;
    return seasonRankA - seasonRankB;
  });

  const groupComplete = groupRoundsPlayed === 7;
  const standings: ClStandingRow[] = sorted.map((st, idx) => ({
    ...st,
    rank: idx + 1,
    pointsDiff: st.pointsFor - st.pointsAgainst,
    qualified: idx < 4,
  }));

  const standingByTeamIdx = new Map<number, ClStandingRow>();
  for (const row of standings) standingByTeamIdx.set(row.teamIdx, row);

  const evaluateKnockoutTie = (
    id: 'sf1' | 'sf2' | 'final',
    tieIndex: 0 | 1 | 2,
    label: string,
    gws: number[],
    sideASeedLabel: string,
    sideBSeedLabel: string,
    sideATeamIdx: number | null,
    sideBTeamIdx: number | null,
    confirmed: boolean,
    projected: boolean,
    tieBreakersList: [number, number, number]
  ): ClKnockoutTie => {
    const isTwoLegged = gws.length === 2;
    const teamA = sideATeamIdx !== null ? teams[sideATeamIdx] : null;
    const teamB = sideBTeamIdx !== null ? teams[sideBTeamIdx] : null;
    const mgrA = sideATeamIdx !== null ? mgrs[sideATeamIdx] : null;
    const mgrB = sideBTeamIdx !== null ? mgrs[sideBTeamIdx] : null;

    const legsA: (number | null)[] = gws.map((gw) => {
      if (!confirmed || sideATeamIdx === null || !teamA) return null;
      const gwRow = season.gameweeks.find((g) => g.gw === gw && g.played);
      if (!gwRow) return null;
      return lookupTeamGwScore(season, teamA, gw) ?? gwRow.scores[colIndices[sideATeamIdx]]?.value ?? null;
    });
    const legsB: (number | null)[] = gws.map((gw) => {
      if (!confirmed || sideBTeamIdx === null || !teamB) return null;
      const gwRow = season.gameweeks.find((g) => g.gw === gw && g.played);
      if (!gwRow) return null;
      return lookupTeamGwScore(season, teamB, gw) ?? gwRow.scores[colIndices[sideBTeamIdx]]?.value ?? null;
    });

    const enteredA = legsA.filter((v): v is number => v !== null);
    const enteredB = legsB.filter((v): v is number => v !== null);
    const totalA = enteredA.length > 0 ? enteredA.reduce((acc, n) => acc + n, 0) : null;
    const totalB = enteredB.length > 0 ? enteredB.reduce((acc, n) => acc + n, 0) : null;

    const allLegsPlayed =
      confirmed &&
      sideATeamIdx !== null &&
      sideBTeamIdx !== null &&
      legsA.every((v) => v !== null) &&
      legsB.every((v) => v !== null);

    const isDraw = allLegsPlayed && totalA !== null && totalB !== null && totalA === totalB;
    const manualTb = tieBreakersList[tieIndex] ?? 0;

    let winnerSide: 'a' | 'b' | null = null;
    let note: string | undefined;

    if (allLegsPlayed && totalA !== null && totalB !== null && sideATeamIdx !== null && sideBTeamIdx !== null) {
      if (totalA > totalB) {
        winnerSide = 'a';
      } else if (totalB > totalA) {
        winnerSide = 'b';
      } else if (manualTb === 1) {
        winnerSide = 'a';
        note = `Tie-breaker awarded to ${teamA}`;
      } else if (manualTb === 2) {
        winnerSide = 'b';
        note = `Tie-breaker awarded to ${teamB}`;
      } else {
        // Automatic tie-breaker: 1) Bench points across tie GWs, 2) League Phase PF, 3) Higher League Phase seed
        const benchA = lookupBenchPointsForGws(draftData, colIndices[sideATeamIdx], gws);
        const benchB = lookupBenchPointsForGws(draftData, colIndices[sideBTeamIdx], gws);
        if (benchA !== null && benchB !== null && benchA !== benchB) {
          winnerSide = benchA > benchB ? 'a' : 'b';
          note = `Level on points — decided on bench points (${benchA} vs ${benchB})`;
        } else {
          const rowA = standingByTeamIdx.get(sideATeamIdx);
          const rowB = standingByTeamIdx.get(sideBTeamIdx);
          if (rowA && rowB && rowA.pointsFor !== rowB.pointsFor) {
            winnerSide = rowA.pointsFor > rowB.pointsFor ? 'a' : 'b';
            note = `Level on points — decided on League Phase PF (${rowA.pointsFor} vs ${rowB.pointsFor})`;
          } else if (rowA && rowB) {
            winnerSide = rowA.rank < rowB.rank ? 'a' : 'b';
            note = `Level on points — higher League Phase seed advances (#${Math.min(
              rowA.rank,
              rowB.rank
            )})`;
          }
        }
      }
    }

    const winnerTeamIdx =
      winnerSide === 'a' ? sideATeamIdx : winnerSide === 'b' ? sideBTeamIdx : null;
    const winnerTeam =
      winnerSide === 'a' ? teamA : winnerSide === 'b' ? teamB : null;
    const runnerUpTeam =
      winnerSide === 'a' ? teamB : winnerSide === 'b' ? teamA : null;

    return {
      id,
      tieIndex,
      label,
      gws,
      isTwoLegged,
      confirmed,
      projected,
      sideA: {
        seedLabel: sideASeedLabel,
        teamIdx: sideATeamIdx,
        team: teamA,
        mgr: mgrA,
        legs: legsA,
        total: totalA,
      },
      sideB: {
        seedLabel: sideBSeedLabel,
        teamIdx: sideBTeamIdx,
        team: teamB,
        mgr: mgrB,
        legs: legsB,
        total: totalB,
      },
      allLegsPlayed,
      isDraw,
      winnerSide,
      winnerTeamIdx,
      winnerTeam,
      runnerUpTeam,
      note,
    };
  };

  const hasGroupActivity = groupRoundsPlayed > 0;
  const clTbs = record.koTieBreakers;
  const elTbs: [number, number, number] = record.elKoTieBreakers ?? [0, 0, 0];

  // Champions League (Top 4: 1st vs 4th, 2nd vs 3rd)
  const seed1 = hasGroupActivity ? standings[0]?.teamIdx ?? null : null;
  const seed2 = hasGroupActivity ? standings[1]?.teamIdx ?? null : null;
  const seed3 = hasGroupActivity ? standings[2]?.teamIdx ?? null : null;
  const seed4 = hasGroupActivity ? standings[3]?.teamIdx ?? null : null;

  const sf1 = evaluateKnockoutTie(
    'sf1',
    0,
    'Semi-final 1',
    record.sfGws,
    '1st in League Phase',
    '4th in League Phase',
    seed1,
    seed4,
    groupComplete,
    hasGroupActivity && !groupComplete,
    clTbs
  );

  const sf2 = evaluateKnockoutTie(
    'sf2',
    1,
    'Semi-final 2',
    record.sfGws,
    '2nd in League Phase',
    '3rd in League Phase',
    seed2,
    seed3,
    groupComplete,
    hasGroupActivity && !groupComplete,
    clTbs
  );

  const finalConfirmed = sf1.winnerTeamIdx !== null && sf2.winnerTeamIdx !== null;
  const finalTie = evaluateKnockoutTie(
    'final',
    2,
    'Champions League Final',
    [record.finalGw],
    'Winner of SF 1',
    'Winner of SF 2',
    sf1.winnerTeamIdx,
    sf2.winnerTeamIdx,
    finalConfirmed,
    false,
    clTbs
  );

  const champion =
    finalTie.winnerTeamIdx !== null
      ? { team: teams[finalTie.winnerTeamIdx], mgr: mgrs[finalTie.winnerTeamIdx] }
      : null;
  const runnerUpIdx =
    finalTie.winnerSide === 'a'
      ? finalTie.sideB.teamIdx
      : finalTie.winnerSide === 'b'
      ? finalTie.sideA.teamIdx
      : null;
  const runnerUp =
    runnerUpIdx !== null ? { team: teams[runnerUpIdx], mgr: mgrs[runnerUpIdx] } : null;

  // Europa League (Bottom 4: 5th vs 8th, 6th vs 7th)
  const seed5 = hasGroupActivity ? standings[4]?.teamIdx ?? null : null;
  const seed6 = hasGroupActivity ? standings[5]?.teamIdx ?? null : null;
  const seed7 = hasGroupActivity ? standings[6]?.teamIdx ?? null : null;
  const seed8 = hasGroupActivity ? standings[7]?.teamIdx ?? null : null;

  const elSf1 = evaluateKnockoutTie(
    'sf1',
    0,
    'Europa Semi-final 1',
    record.sfGws,
    '5th in League Phase',
    '8th in League Phase',
    seed5,
    seed8,
    groupComplete,
    hasGroupActivity && !groupComplete,
    elTbs
  );

  const elSf2 = evaluateKnockoutTie(
    'sf2',
    1,
    'Europa Semi-final 2',
    record.sfGws,
    '6th in League Phase',
    '7th in League Phase',
    seed6,
    seed7,
    groupComplete,
    hasGroupActivity && !groupComplete,
    elTbs
  );

  const elFinalConfirmed = elSf1.winnerTeamIdx !== null && elSf2.winnerTeamIdx !== null;
  const elFinalTie = evaluateKnockoutTie(
    'final',
    2,
    'Europa League Final',
    [record.finalGw],
    'Winner of EL SF 1',
    'Winner of EL SF 2',
    elSf1.winnerTeamIdx,
    elSf2.winnerTeamIdx,
    elFinalConfirmed,
    false,
    elTbs
  );

  const europaChampion =
    elFinalTie.winnerTeamIdx !== null
      ? { team: teams[elFinalTie.winnerTeamIdx], mgr: mgrs[elFinalTie.winnerTeamIdx] }
      : null;
  const europaRunnerUpIdx =
    elFinalTie.winnerSide === 'a'
      ? elFinalTie.sideB.teamIdx
      : elFinalTie.winnerSide === 'b'
      ? elFinalTie.sideA.teamIdx
      : null;
  const europaRunnerUp =
    europaRunnerUpIdx !== null
      ? { team: teams[europaRunnerUpIdx], mgr: mgrs[europaRunnerUpIdx] }
      : null;

  return {
    record,
    rounds,
    standings,
    groupRoundsPlayed,
    groupComplete,
    sf1,
    sf2,
    finalTie,
    champion,
    runnerUp,
    elSf1,
    elSf2,
    elFinalTie,
    europaChampion,
    europaRunnerUp,
  };
}

function buildKnockoutCupCompetition(
  record: ChampionsLeagueRecord,
  sf1: ClKnockoutTie,
  sf2: ClKnockoutTie,
  finalTie: ClKnockoutTie,
  champion: { team: string; mgr: string } | null,
  runnerUp: { team: string; mgr: string } | null,
  tierPrefix: string
): CupCompetition {
  const toCupTie = (t: ClKnockoutTie): CupTie => ({
    a: t.confirmed && t.sideA.team
      ? { team: t.sideA.team, mgr: t.sideA.mgr ?? undefined, legs: t.sideA.legs }
      : { placeholder: t.sideA.seedLabel },
    b: t.confirmed && t.sideB.team
      ? { team: t.sideB.team, mgr: t.sideB.mgr ?? undefined, legs: t.sideB.legs }
      : { placeholder: t.sideB.seedLabel },
    winnerSide: t.winnerSide,
    note: t.note,
  });

  const rounds: CupRound[] = [
    {
      name: 'Semi-finals',
      gws: `GW ${record.sfGws[0]} & ${record.sfGws[1]}`,
      ties: [toCupTie(sf1), toCupTie(sf2)],
    },
    {
      name: 'Final',
      gws: `GW ${record.finalGw}`,
      ties: [toCupTie(finalTie)],
    },
  ];

  const baseSchedule = `${tierPrefix} · League Phase GW ${record.groupGws[0]}–${record.groupGws[6]} · SFs GW ${record.sfGws[0]}–${record.sfGws[1]} · Final GW ${record.finalGw}`;
  const subtitle =
    champion && runnerUp
      ? `${baseSchedule} · Winner: ${champion.team} (${champion.mgr}) · Runner-up: ${runnerUp.team} (${runnerUp.mgr})`
      : baseSchedule;

  return {
    subtitle,
    rounds,
  };
}

/**
 * Converts a ComputedChampionsLeague into a CupCompetition object so StandingsView
 * and RecordsView Trophy Cabinet automatically recognize the Champions League winner.
 */
export function buildChampionsLeagueCupCompetition(
  cl: ComputedChampionsLeague
): CupCompetition {
  return buildKnockoutCupCompetition(
    cl.record,
    cl.sf1,
    cl.sf2,
    cl.finalTie,
    cl.champion,
    cl.runnerUp,
    'Top 4'
  );
}

/**
 * Converts the Bottom 4 Europa League knockouts of a ComputedChampionsLeague into a CupCompetition
 * so StandingsView Cup Winners card and RecordsView Trophy Cabinet automatically track Europa League wins.
 */
export function buildEuropaLeagueCupCompetition(
  cl: ComputedChampionsLeague
): CupCompetition {
  return buildKnockoutCupCompetition(
    cl.record,
    cl.elSf1,
    cl.elSf2,
    cl.elFinalTie,
    cl.europaChampion,
    cl.europaRunnerUp,
    'Bottom 4'
  );
}
