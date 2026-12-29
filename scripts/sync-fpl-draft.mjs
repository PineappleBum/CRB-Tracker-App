#!/usr/bin/env node
/**
 * Syncs live FPL Draft gameweek scores for the configured team/league
 * into public/data/fpl-draft-2627.json so GitHub Pages serves fresh scores
 * automatically on every scheduled GitHub Actions run.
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

const HEADERS = {
  'User-Agent': 'CRB-Draft-Tracker-Sync/1.0 (+https://pineapplebum.github.io/CRB-Tracker-App/)',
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

async function main() {
  console.log(`Fetching FPL Draft public entry ${TEAM_ID}...`);
  const [entryPublic, gameInfo] = await Promise.all([
    fetchJson(`https://draft.premierleague.com/api/entry/${TEAM_ID}/public`),
    fetchJson('https://draft.premierleague.com/api/game'),
  ]);

  const leagueId =
    Array.isArray(entryPublic?.entry?.league_set) && entryPublic.entry.league_set.length > 0
      ? Number(entryPublic.entry.league_set[0])
      : FALLBACK_LEAGUE_ID;

  console.log(`Fetching league ${leagueId} details...`);
  const leagueDetails = await fetchJson(
    `https://draft.premierleague.com/api/league/${leagueId}/details`
  );

  const leagueEntries = Array.isArray(leagueDetails?.league_entries)
    ? leagueDetails.league_entries
    : [];
  const standings = Array.isArray(leagueDetails?.standings)
    ? leagueDetails.standings
    : [];

  if (leagueEntries.length === 0) {
    throw new Error(`No league_entries returned for league ${leagueId}`);
  }

  // Map league_entry internal id -> current event_total from standings (useful during live matches)
  const liveEventTotalByLeagueEntry = new Map();
  for (const row of standings) {
    if (typeof row?.league_entry === 'number' && typeof row?.event_total === 'number') {
      liveEventTotalByLeagueEntry.set(row.league_entry, row.event_total);
    }
  }

  // Match each league entry to our canonical column index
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

  console.log(`Fetching GW history & transactions for ${resolvedColumns.length} managers...`);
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
        entryId: entry.entry_id,
        leagueEntryId: entry.id,
        transactionsTotal,
        byGw,
      };
    })
  );

  const currentEvent = Number(gameInfo?.current_event || 0);
  const currentEventFinished = Boolean(gameInfo?.current_event_finished);

  // Collect all GW numbers present across managers
  const allGws = new Set();
  for (const h of histories) {
    for (const gw of h.byGw.keys()) {
      if (gw >= 1 && gw <= 38) allGws.add(gw);
    }
  }

  const sortedGws = Array.from(allGws).sort((a, b) => a - b);
  const gameweeks = {};
  let latestSyncedGw = 0;

  for (const gw of sortedGws) {
    const row = histories.map((h) => {
      const histPts = h.byGw.get(gw);
      let pts = typeof histPts === 'number' ? histPts : 0;

      // If this is the active in-progress GW and standings already has live points, use it
      if (gw === currentEvent && pts === 0) {
        const livePts = liveEventTotalByLeagueEntry.get(h.leagueEntryId);
        if (typeof livePts === 'number' && livePts > 0) {
          pts = Math.round(livePts);
        }
      }

      return Math.max(0, Math.min(300, pts));
    });

    // Skip an upcoming / not-yet-started GW where nobody has scored any points yet
    const allZero = row.every((v) => v === 0);
    if (allZero && gw >= currentEvent && !currentEventFinished) {
      continue;
    }

    gameweeks[String(gw)] = row;
    if (gw > latestSyncedGw) latestSyncedGw = gw;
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
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  console.log(
    `Synced ${Object.keys(gameweeks).length} gameweeks (latest GW ${latestSyncedGw}) to ${path.relative(
      ROOT_DIR,
      OUTPUT_PATH
    )}`
  );
}

main().catch((err) => {
  console.error('FPL Draft sync failed:', err?.message || err);
  process.exit(1);
});
