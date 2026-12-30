#!/usr/bin/env node
/**
 * Syncs live FPL Draft data for the configured team/league into
 * public/data/fpl-draft-2627.json so GitHub Pages serves fresh scores,
 * squads, bench points, draft board, and waiver logs automatically on
 * every scheduled GitHub Actions run.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const TEAM_ID = Number(process.env.FPL_DRAFT_TEAM_ID || 135573);
const FALLBACK_LEAGUE_ID = Number(process.env.FPL_DRAFT_LEAGUE_ID || 25486);
const SEASON_ID = String(process.env.FPL_SEASON_ID || '2627');
const OUTPUT_PATH = path.join(ROOT_DIR, 'public', 'data', `fpl-draft-${SEASON_ID}.json`);

// Exact column order matching SEASON_CONFIGS["2627"].managers
const MANAGER_COLUMNS = [
  { colIndex: 0, label: 'Le Saux Solid Crew', entryId: 135573 },
  { colIndex: 1, label: 'CrazyNdlovu', entryId: 130560 },
  { colIndex: 2, label: 'Torp of the League', entryId: 153304 },
  { colIndex: 3, label: 'Schrute Farms F.C.', entryId: 130670 },
  { colIndex: 4, label: "Papa Lloyd's Wives", entryId: 180441 },
  { colIndex: 5, label: 'Team Nog', entryId: 265591 },
  { colIndex: 6, label: 'Aston Thrillerus', entryId: 132191 },
  { colIndex: 7, label: 'Wales', entryId: 238946 },
];

const POS_BY_TYPE = {
  1: 'GKP',
  2: 'DEF',
  3: 'MID',
  4: 'FWD',
};

const POS_ORDER = { GKP: 1, DEF: 2, MID: 3, FWD: 4 };

const HEADERS = {
  'User-Agent': 'CRB-Draft-Tracker-Sync/2.0 (+https://pineapplebum.github.io/CRB-Tracker-App/)',
  Accept: 'application/json',
};

function cleanTeamKey(name) {
  return String(name || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function runner() {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => runner());
  await Promise.all(runners);
  return results;
}

async function main() {
  console.log(`Fetching FPL Draft bootstrap & entry ${TEAM_ID}...`);
  const [entryPublic, gameInfo, bootstrap] = await Promise.all([
    fetchJson(`https://draft.premierleague.com/api/entry/${TEAM_ID}/public`),
    fetchJson('https://draft.premierleague.com/api/game'),
    fetchJson('https://draft.premierleague.com/api/bootstrap-static'),
  ]);

  const leagueId =
    Array.isArray(entryPublic?.entry?.league_set) && entryPublic.entry.league_set.length > 0
      ? Number(entryPublic.entry.league_set[0])
      : FALLBACK_LEAGUE_ID;

  console.log(`Fetching league ${leagueId} details, draft board, ownership & transactions...`);
  const [leagueDetails, draftChoicesData, elementStatusData, transactionsData] = await Promise.all([
    fetchJson(`https://draft.premierleague.com/api/league/${leagueId}/details`),
    fetchJson(`https://draft.premierleague.com/api/draft/${leagueId}/choices`),
    fetchJson(`https://draft.premierleague.com/api/league/${leagueId}/element-status`),
    fetchJson(`https://draft.premierleague.com/api/draft/league/${leagueId}/transactions`),
  ]);

  // Build player lookup from bootstrap-static
  const teamShortById = new Map();
  for (const t of bootstrap?.teams || []) {
    teamShortById.set(Number(t.id), String(t.short_name || t.name || '').slice(0, 4));
  }

  const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const GOAL_PTS_BY_POS = { GKP: 6, DEF: 6, MID: 5, FWD: 4 };

  const allPlayersById = new Map();
  for (const el of bootstrap?.elements || []) {
    const firstName = String(el.first_name || '').trim();
    const secondName = String(el.second_name || '').trim();
    const webName = String(el.web_name || `Player ${el.id}`).trim();
    const combinedFullName = `${firstName} ${secondName}`.trim();
    const webAlreadyFull =
      firstName.length > 0 &&
      webName.includes(' ') &&
      webName.toLowerCase().startsWith(firstName.toLowerCase());
    const fullName = webAlreadyFull ? webName : combinedFullName;

    allPlayersById.set(Number(el.id), {
      n: webName,
      ...(fullName && fullName !== webName ? { fn: fullName } : {}),
      t: teamShortById.get(Number(el.team)) || 'PL',
      p: POS_BY_TYPE[Number(el.element_type)] || 'MID',
      pts: typeof el.total_points === 'number' ? Math.round(el.total_points) : 0,
      g: Math.round(Number(el.goals_scored) || 0),
      a: Math.round(Number(el.assists) || 0),
      cs: Math.round(Number(el.clean_sheets) || 0),
      xg: round2(el.expected_goals),
      xa: round2(el.expected_assists),
      xgi: round2(el.expected_goal_involvements),
      gc: Math.round(Number(el.goals_conceded) || 0),
      xgc: round2(el.expected_goals_conceded),
      min: Math.round(Number(el.minutes) || 0),
    });
  }

  const leagueEntries = Array.isArray(leagueDetails?.league_entries)
    ? leagueDetails.league_entries
    : [];
  const standings = Array.isArray(leagueDetails?.standings) ? leagueDetails.standings : [];

  if (leagueEntries.length === 0) {
    throw new Error(`No league_entries returned for league ${leagueId}`);
  }

  const liveEventTotalByLeagueEntry = new Map();
  for (const row of standings) {
    if (typeof row?.league_entry === 'number' && typeof row?.event_total === 'number') {
      liveEventTotalByLeagueEntry.set(row.league_entry, row.event_total);
    }
  }

  // Resolve each league entry to canonical column index 0..7
  const resolvedColumns = MANAGER_COLUMNS.map((col) => {
    const byId = leagueEntries.find((e) => Number(e.entry_id) === col.entryId);
    if (byId) return { col, entry: byId };

    const targetKey = cleanTeamKey(col.label);
    const byName = leagueEntries.find((e) => {
      const k = cleanTeamKey(e.entry_name);
      return k === targetKey || k.startsWith(targetKey) || targetKey.startsWith(k);
    });
    if (byName) return { col, entry: byName };

    throw new Error(`Could not match manager column "${col.label}" (entry ${col.entryId})`);
  });

  const colIndexByEntryId = new Map();
  const colIndexByLeagueEntryId = new Map();
  for (const { col, entry } of resolvedColumns) {
    colIndexByEntryId.set(Number(entry.entry_id), col.colIndex);
    colIndexByLeagueEntryId.set(Number(entry.id), col.colIndex);
  }

  console.log(`Fetching GW history & public profiles for ${resolvedColumns.length} managers...`);
  const histories = await Promise.all(
    resolvedColumns.map(async ({ col, entry }) => {
      const [histData, pubData] = await Promise.all([
        fetchJson(`https://draft.premierleague.com/api/entry/${entry.entry_id}/history`),
        fetchJson(`https://draft.premierleague.com/api/entry/${entry.entry_id}/public`),
      ]);
      const byGw = new Map();
      if (Array.isArray(histData?.history)) {
        for (const item of histData.history) {
          if (typeof item?.event === 'number' && typeof item?.points === 'number') {
            byGw.set(item.event, Math.round(item.points));
          }
        }
      }
      const transactionsTotal =
        typeof pubData?.entry?.transactions_total === 'number'
          ? Math.max(0, Math.round(pubData.entry.transactions_total))
          : 0;
      return {
        colIndex: col.colIndex,
        entryId: Number(entry.entry_id),
        leagueEntryId: Number(entry.id),
        transactionsTotal,
        byGw,
      };
    })
  );

  const currentEvent = Number(gameInfo?.current_event || 0);
  const currentEventFinished = Boolean(gameInfo?.current_event_finished);

  const allGws = new Set();
  for (const h of histories) {
    for (const gw of h.byGw.keys()) {
      if (gw >= 1 && gw <= 38) allGws.add(gw);
    }
  }

  const sortedGws = Array.from(allGws).sort((a, b) => a - b);
  const gameweeks = {};
  const syncedGws = [];
  let latestSyncedGw = 0;

  for (const gw of sortedGws) {
    const row = histories.map((h) => {
      const histPts = h.byGw.get(gw);
      let pts = typeof histPts === 'number' ? histPts : 0;

      if (gw === currentEvent && pts === 0) {
        const livePts = liveEventTotalByLeagueEntry.get(h.leagueEntryId);
        if (typeof livePts === 'number' && livePts > 0) {
          pts = Math.round(livePts);
        }
      }
      return Math.max(0, Math.min(300, pts));
    });

    const allZero = row.every((v) => v === 0);
    if (allZero && gw >= currentEvent && !currentEventFinished) {
      continue;
    }

    gameweeks[String(gw)] = row;
    syncedGws.push(gw);
    if (gw > latestSyncedGw) latestSyncedGw = gw;
  }

  // Track which player IDs we need to include in the compact output dictionary
  const referencedPlayerIds = new Set();

  // Fetch live event player points, per-stat explain rows & Opta expected stats for every synced GW
  console.log(`Fetching player points & expected stats for ${syncedGws.length} gameweeks...`);
  const livePointsByGw = new Map();
  const liveExplainByGw = new Map();
  const liveExpectedByGw = new Map();
  await runPool(syncedGws, 8, async (gw) => {
    const liveData = await fetchJson(`https://draft.premierleague.com/api/event/${gw}/live`);
    const ptsMap = new Map();
    const explainMap = new Map();
    const expMap = new Map();
    if (liveData?.elements && typeof liveData.elements === 'object') {
      for (const [elIdStr, elObj] of Object.entries(liveData.elements)) {
        const elId = Number(elIdStr);
        const st = elObj?.stats;
        const pts = st?.total_points;
        if (typeof pts === 'number') {
          ptsMap.set(elId, Math.round(pts));
        }
        if (st && typeof st === 'object') {
          const minutes = Number(st.minutes) || 0;
          const xg = Number(st.expected_goals) || 0;
          const xa = Number(st.expected_assists) || 0;
          const xgi = Number(st.expected_goal_involvements) || xg + xa;
          const xgc = Number(st.expected_goals_conceded) || 0;
          const goals = Number(st.goals_scored) || 0;
          const assists = Number(st.assists) || 0;
          const cs = Number(st.clean_sheets) || 0;
          const gc = Number(st.goals_conceded) || 0;
          if (minutes > 0 || xgi > 0 || goals > 0 || assists > 0) {
            expMap.set(elId, { minutes, goals, assists, xg, xa, xgi, cs, gc, xgc });
          }
        }
        if (Array.isArray(elObj?.explain) && elObj.explain.length > 0) {
          const statRows = [];
          for (const fixtureEntry of elObj.explain) {
            const rows = Array.isArray(fixtureEntry?.[0]) ? fixtureEntry[0] : [];
            for (const r of rows) {
              if (r && typeof r.stat === 'string' && typeof r.points === 'number') {
                statRows.push({
                  stat: r.stat,
                  points: Math.round(r.points),
                  value: typeof r.value === 'number' ? Math.round(r.value) : 0,
                });
              }
            }
          }
          if (statRows.length > 0) {
            explainMap.set(elId, statRows);
          }
        }
      }
    }
    livePointsByGw.set(gw, ptsMap);
    liveExplainByGw.set(gw, explainMap);
    liveExpectedByGw.set(gw, expMap);
  });

  // Fetch every manager's 15-man picks for every synced GW
  const pickJobs = [];
  for (const gw of syncedGws) {
    for (const h of histories) {
      pickJobs.push({ gw, colIndex: h.colIndex, entryId: h.entryId });
    }
  }

  console.log(`Fetching ${pickJobs.length} manager GW lineups...`);
  const gwBreakdowns = {};
  for (const gw of syncedGws) {
    gwBreakdowns[String(gw)] = new Array(MANAGER_COLUMNS.length);
  }

  // Track per-manager per-player starting points & starts across the season
  const playerStatsByManager = MANAGER_COLUMNS.map(() => new Map());
  const benchTotalByManager = new Array(MANAGER_COLUMNS.length).fill(0);
  const worstBenchByManager = new Array(MANAGER_COLUMNS.length).fill(null);
  const scoringByManager = MANAGER_COLUMNS.map(() => ({
    points: {},
    values: {},
  }));
  const expectedByManager = MANAGER_COLUMNS.map(() => ({
    goals: 0,
    assists: 0,
    xg: 0,
    xa: 0,
    xgi: 0,
    defCs: 0,
    defXcs: 0,
    defGc: 0,
    defXgc: 0,
    attLuckPts: 0,
    defLuckPts: 0,
  }));

  await runPool(pickJobs, 12, async ({ gw, colIndex, entryId }) => {
    const data = await fetchJson(
      `https://draft.premierleague.com/api/entry/${entryId}/event/${gw}`
    );
    const ptsMap = livePointsByGw.get(gw) || new Map();
    const explainMap = liveExplainByGw.get(gw) || new Map();
    const expMap = liveExpectedByGw.get(gw) || new Map();
    const picks = Array.isArray(data?.picks)
      ? [...data.picks].sort((a, b) => Number(a.position) - Number(b.position))
      : [];

    const xi = [];
    const bench = [];
    let benchPoints = 0;

    for (const p of picks) {
      const elId = Number(p.element);
      const pos = Number(p.position);
      const pts = ptsMap.get(elId) ?? 0;
      referencedPlayerIds.add(elId);

      if (pos <= 11) {
        xi.push([elId, pts]);
        const statsMap = playerStatsByManager[colIndex];
        const prev = statsMap.get(elId) || { points: 0, starts: 0 };
        prev.points += pts;
        prev.starts += 1;
        statsMap.set(elId, prev);

        const statRows = explainMap.get(elId);
        if (statRows) {
          const mgrScoring = scoringByManager[colIndex];
          for (const row of statRows) {
            mgrScoring.points[row.stat] = (mgrScoring.points[row.stat] || 0) + row.points;
            mgrScoring.values[row.stat] = (mgrScoring.values[row.stat] || 0) + row.value;
          }
        }

        const exp = expMap.get(elId);
        if (exp) {
          const pInfo = allPlayersById.get(elId);
          const pPos = pInfo?.p || 'MID';
          const goalPts = GOAL_PTS_BY_POS[pPos] || 5;
          const mgrExp = expectedByManager[colIndex];
          mgrExp.goals += exp.goals;
          mgrExp.assists += exp.assists;
          mgrExp.xg += exp.xg;
          mgrExp.xa += exp.xa;
          mgrExp.xgi += exp.xgi;
          mgrExp.attLuckPts += (exp.goals - exp.xg) * goalPts + (exp.assists - exp.xa) * 3;

          if (pPos === 'GKP' || pPos === 'DEF') {
            mgrExp.defCs += exp.cs;
            mgrExp.defGc += exp.gc;
            mgrExp.defXgc += exp.xgc;
            const xcs = exp.minutes >= 60 ? Math.exp(-exp.xgc) : 0;
            mgrExp.defXcs += xcs;
            mgrExp.defLuckPts += (exp.cs - xcs) * 4 + (exp.xgc - exp.gc) * 0.5;
          }
        }
      } else {
        bench.push([elId, pts]);
        benchPoints += pts;
      }
    }

    gwBreakdowns[String(gw)][colIndex] = {
      benchPoints,
      xi,
      bench,
    };

    benchTotalByManager[colIndex] += benchPoints;
    const prevWorst = worstBenchByManager[colIndex];
    if (!prevWorst || benchPoints > prevWorst.points) {
      worstBenchByManager[colIndex] = { gw, points: benchPoints };
    }
  });

  // Current ownership from element-status (owner is entry_id!)
  const currentOwnerByElement = new Map();
  const currentSquadByManager = MANAGER_COLUMNS.map(() => []);
  for (const st of elementStatusData?.element_status || []) {
    const elId = Number(st.element);
    const ownerEntryId = st.owner === null || st.owner === undefined ? null : Number(st.owner);
    if (ownerEntryId !== null) {
      const colIndex = colIndexByEntryId.get(ownerEntryId);
      if (typeof colIndex === 'number') {
        currentOwnerByElement.set(elId, colIndex);
        currentSquadByManager[colIndex].push(elId);
        referencedPlayerIds.add(elId);
      }
    }
  }

  // Original August Draft Board (all 120 picks)
  const draftedByManager = MANAGER_COLUMNS.map(() => new Map()); // elId -> round
  const rawChoices = Array.isArray(draftChoicesData?.choices) ? draftChoicesData.choices : [];
  const draftPicks = rawChoices
    .map((ch) => {
      const colIndex = colIndexByEntryId.get(Number(ch.entry));
      if (typeof colIndex !== 'number') return null;
      const elementId = Number(ch.element);
      const round = Number(ch.round);
      const pickInRound = Number(ch.pick);
      const overall = Number(ch.index);
      referencedPlayerIds.add(elementId);
      draftedByManager[colIndex].set(elementId, round);
      const statsForDrafter = playerStatsByManager[colIndex].get(elementId);
      return {
        overall,
        round,
        pickInRound,
        colIndex,
        elementId,
        currentOwnerCol: currentOwnerByElement.has(elementId)
          ? currentOwnerByElement.get(elementId)
          : null,
        pointsForDrafter: statsForDrafter ? statsForDrafter.points : 0,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.overall - b.overall);

  // Waiver & Free Agent transaction log
  const waiversApprovedByMgr = new Array(MANAGER_COLUMNS.length).fill(0);
  const freeAgentsApprovedByMgr = new Array(MANAGER_COLUMNS.length).fill(0);
  const waiversSnipedByMgr = new Array(MANAGER_COLUMNS.length).fill(0);

  const rawTx = Array.isArray(transactionsData?.transactions) ? transactionsData.transactions : [];
  const transactionLog = rawTx
    .map((t) => {
      const colIndex = colIndexByEntryId.get(Number(t.entry));
      if (typeof colIndex !== 'number') return null;
      const elementIn = Number(t.element_in);
      const elementOut = Number(t.element_out);
      const kind = t.kind === 'f' ? 'f' : 'w';
      const result = t.result === 'a' ? 'a' : t.result === 'di' ? 'di' : 'do';

      referencedPlayerIds.add(elementIn);
      referencedPlayerIds.add(elementOut);

      if (result === 'a') {
        if (kind === 'w') waiversApprovedByMgr[colIndex] += 1;
        else freeAgentsApprovedByMgr[colIndex] += 1;
      } else if (result === 'di') {
        waiversSnipedByMgr[colIndex] += 1;
      }

      return {
        id: Number(t.id),
        gw: Number(t.event),
        colIndex,
        elementIn,
        elementOut,
        kind,
        result,
        added: String(t.added || ''),
      };
    })
    .filter(Boolean);

  // Compute Pts In vs Pts Out for every approved transaction across its ownership window
  const txPointsInByMgr = new Array(MANAGER_COLUMNS.length).fill(0);
  const txPointsOutByMgr = new Array(MANAGER_COLUMNS.length).fill(0);

  for (let colIndex = 0; colIndex < MANAGER_COLUMNS.length; colIndex++) {
    const approvedForMgr = transactionLog
      .filter((tx) => tx.colIndex === colIndex && tx.result === 'a')
      .sort((a, b) => a.gw - b.gw || a.added.localeCompare(b.added) || a.id - b.id);

    for (let i = 0; i < approvedForMgr.length; i++) {
      const tx = approvedForMgr[i];
      let endGw = latestSyncedGw;
      for (let j = i + 1; j < approvedForMgr.length; j++) {
        if (approvedForMgr[j].elementOut === tx.elementIn) {
          endGw = Math.min(latestSyncedGw, approvedForMgr[j].gw - 1);
          break;
        }
      }

      let ptsIn = 0;
      let ptsOut = 0;
      if (tx.gw <= endGw) {
        for (let g = tx.gw; g <= endGw; g++) {
          const ptsMap = livePointsByGw.get(g);
          if (!ptsMap) continue;
          ptsIn += ptsMap.get(tx.elementIn) ?? 0;
          ptsOut += ptsMap.get(tx.elementOut) ?? 0;
        }
      }

      tx.ptsIn = ptsIn;
      tx.ptsOut = ptsOut;
      txPointsInByMgr[colIndex] += ptsIn;
      txPointsOutByMgr[colIndex] += ptsOut;
    }
  }

  // Sort transaction log newest first for UI display
  transactionLog.sort((a, b) => {
    if (b.gw !== a.gw) return b.gw - a.gw;
    return b.added.localeCompare(a.added) || b.id - a.id;
  });

  // Build per-manager insights (Draft vs Waiver points, Original Picks Retained, MVP, Current 15-man Squad)
  const managerInsights = MANAGER_COLUMNS.map((col, colIndex) => {
    const statsMap = playerStatsByManager[colIndex];
    const draftedMap = draftedByManager[colIndex];

    let draftPointsEarned = 0;
    let waiverPointsEarned = 0;
    let mvp = null;

    for (const [elId, st] of statsMap.entries()) {
      if (draftedMap.has(elId)) {
        draftPointsEarned += st.points;
      } else {
        waiverPointsEarned += st.points;
      }
      if (!mvp || st.points > mvp.pointsForManager) {
        mvp = {
          elementId: elId,
          pointsForManager: st.points,
          starts: st.starts,
        };
      }
    }

    const squadIds = currentSquadByManager[colIndex];
    let originalPicksRetained = 0;
    const squad = squadIds
      .map((elId) => {
        const draftedRound = draftedMap.has(elId) ? draftedMap.get(elId) : null;
        if (draftedRound !== null) originalPicksRetained += 1;
        const st = statsMap.get(elId);
        return {
          elementId: elId,
          pointsForManager: st ? st.points : 0,
          starts: st ? st.starts : 0,
          draftedRound,
          origin: draftedRound !== null ? 'draft' : 'waiver',
        };
      })
      .sort((a, b) => {
        const pA = allPlayersById.get(a.elementId);
        const pB = allPlayersById.get(b.elementId);
        const ordA = POS_ORDER[pA?.p || 'MID'] || 3;
        const ordB = POS_ORDER[pB?.p || 'MID'] || 3;
        if (ordA !== ordB) return ordA - ordB;
        return b.pointsForManager - a.pointsForManager || (pB?.pts || 0) - (pA?.pts || 0);
      });

    return {
      colIndex,
      transactionsTotal: histories[colIndex].transactionsTotal,
      waiversApproved: waiversApprovedByMgr[colIndex],
      freeAgentsApproved: freeAgentsApprovedByMgr[colIndex],
      waiversSniped: waiversSnipedByMgr[colIndex],
      totalBenchPoints: benchTotalByManager[colIndex],
      worstBenchGw: worstBenchByManager[colIndex],
      draftPointsEarned,
      waiverPointsEarned,
      originalPicksRetained,
      txPointsIn: txPointsInByMgr[colIndex],
      txPointsOut: txPointsOutByMgr[colIndex],
      txNetDiff: txPointsInByMgr[colIndex] - txPointsOutByMgr[colIndex],
      scoringBreakdown: scoringByManager[colIndex],
      expectedStats: {
        goals: expectedByManager[colIndex].goals,
        assists: expectedByManager[colIndex].assists,
        xg: round2(expectedByManager[colIndex].xg),
        xa: round2(expectedByManager[colIndex].xa),
        xgi: round2(expectedByManager[colIndex].xgi),
        defCs: expectedByManager[colIndex].defCs,
        defXcs: round2(expectedByManager[colIndex].defXcs),
        defGc: expectedByManager[colIndex].defGc,
        defXgc: round2(expectedByManager[colIndex].defXgc),
        attLuckPts: round2(expectedByManager[colIndex].attLuckPts),
        defLuckPts: round2(expectedByManager[colIndex].defLuckPts),
        totalLuckPts: round2(
          expectedByManager[colIndex].attLuckPts + expectedByManager[colIndex].defLuckPts
        ),
      },
      mvp,
      squad,
    };
  });

  // Compact referenced players dictionary
  const players = {};
  for (const elId of Array.from(referencedPlayerIds).sort((a, b) => a - b)) {
    const info = allPlayersById.get(elId);
    if (info) {
      players[String(elId)] = info;
    }
  }

  const payload = {
    seasonId: SEASON_ID,
    leagueId,
    leagueName: String(leagueDetails?.league?.name || "No Ali's Club"),
    teamId: TEAM_ID,
    updatedAt: new Date().toISOString(),
    currentEvent,
    currentEventFinished,
    latestSyncedGw,
    managers: MANAGER_COLUMNS.map((c) => c.label),
    transactions: histories.map((h) => h.transactionsTotal),
    gameweeks,
    players,
    managerInsights,
    gwBreakdowns,
    draftPicks,
    transactionLog,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(payload)}\n`, 'utf8');

  const sizeKb = (Buffer.byteLength(JSON.stringify(payload)) / 1024).toFixed(1);
  console.log(
    `Synced ${syncedGws.length} GWs, ${draftPicks.length} draft picks, ${transactionLog.length} transactions, ${Object.keys(
      players
    ).length} players (${sizeKb} KB) -> ${path.relative(ROOT_DIR, OUTPUT_PATH)}`
  );
}

main().catch((err) => {
  console.error('FPL Draft sync failed:', err?.message || err);
  process.exit(1);
});
