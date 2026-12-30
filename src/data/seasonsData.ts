export type StaticSeasonId = '2627' | '2526' | '2425' | '2324' | '2223' | '2122' | '2021' | '1920' | '1819';
export type SeasonId = string;

export interface SeasonRosterEntry {
  manager: string;
  team: string;
}

export interface SeasonConfig {
  id: SeasonId;
  shortLabel: string;
  title: string;
  managers: string[];
  roster?: SeasonRosterEntry[];
  type: 'full' | 'monthly';
  boundaries?: number[];
  prefill?: number[][];
  monthlyData?: number[][];
  finalTotals?: number[];
  forcedRanks?: number[];
  isCovid?: boolean;
  gwsCovered?: number;
  readonly?: boolean;
  includeInRecords: boolean;
  isCustom?: boolean;
}

export interface CupSide {
  team?: string;
  mgr?: string;
  star?: boolean;
  legs?: (number | null)[];
  placeholder?: string;
}

export interface CupTie {
  a: CupSide;
  b: CupSide;
  note?: string;
  winnerSide?: 'a' | 'b' | null;
}

export interface CupRound {
  name: string;
  gws: string;
  ties: CupTie[];
}

export interface CupCompetition {
  subtitle?: string;
  rounds?: CupRound[];
}

export interface ManualSingleSeasonRecord {
  record: string;
  holder: string;
  score: string;
  season: string;
}

export const SEASON_ORDER: SeasonId[] = ["2627", "2526", "2425", "2324", "2223", "2122", "2021", "1920", "1819"];

export const MONTH_NAMES: string[] = ["Aug", "Sept", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May"];

export const NAME_MAP: Record<string, string> = {
  "Le Saux Solid Crew": "CRB",
  "CrazyNdlovu": "Max",
  "Torp of the League": "Sant",
  "Schrute Farms F.C.": "Hoops",
  "Papa Lloyd's Wives": "Nick",
  "Team Nog": "Noggo",
  "Aston Thrillerus": "Mitch",
  "Wales": "Ed",
  "Charlie": "Chaz",
  "Chris": "CRB"
};

export function normalizeName(name: string): string {
  const clean = name.replace(/[\u2018\u2019]/g, "'").trim();
  return NAME_MAP[clean] || clean;
}

export interface HistoricalPlayerInfo {
  manager: string;
  lastTeamName: string;
  lastSeasonLabel: string;
  seasonsCount: number;
}

export function getHistoricalPlayerDirectory(
  extraSeasons: SeasonConfig[] = []
): HistoricalPlayerInfo[] {
  const orderedConfigs: SeasonConfig[] = [
    ...extraSeasons,
    ...SEASON_ORDER.map((id) => SEASON_CONFIGS[id]),
  ];

  const byManager = new Map<string, HistoricalPlayerInfo>();

  for (const cfg of orderedConfigs) {
    const entries: { manager: string; team: string }[] = cfg.roster
      ? cfg.roster.map((r) => ({
          manager: normalizeName(r.manager),
          team: r.team.trim() || normalizeName(r.manager),
        }))
      : cfg.managers.map((raw) => {
          const team = raw.replace(/[\u2018\u2019]/g, "'").trim();
          return {
            manager: normalizeName(team),
            team,
          };
        });

    for (const entry of entries) {
      const existing = byManager.get(entry.manager);
      if (!existing) {
        byManager.set(entry.manager, {
          manager: entry.manager,
          lastTeamName: entry.team,
          lastSeasonLabel: cfg.shortLabel,
          seasonsCount: 1,
        });
      } else {
        existing.seasonsCount += 1;
      }
    }
  }

  return Array.from(byManager.values()).sort((a, b) => {
    if (b.seasonsCount !== a.seasonsCount) return b.seasonsCount - a.seasonsCount;
    return a.manager.localeCompare(b.manager);
  });
}

export const MANUAL_SINGLE_SEASON_RECORDS: ManualSingleSeasonRecord[] = [
  { record: 'Invincibles', holder: 'CRB', score: '0', season: '22/23' },
  { record: 'Most Transfers', holder: 'Ali', score: '233', season: '25/26' },
  { record: 'Least Transfers', holder: 'Rich', score: '1', season: '22/23' },
];

export const SEASON_CONFIGS: Record<string, SeasonConfig> = {
  "2627": {"id": "2627", "shortLabel": "26/27", "title": "No Ali's Club 26/27", "managers": ["Le Saux Solid Crew", "CrazyNdlovu", "Torp of the League", "Schrute Farms F.C.", "Papa Lloyd's Wives", "Team Nog", "Aston Thrillerus", "Wales"], "boundaries": [2, 5, 9, 12, 18, 23, 27, 30, 33, 38], "type": "full", "prefill": [[34, 25, 49, 43, 52, 50, 35, 53], [57, 65, 60, 41, 36, 34, 53, 39], [52, 41, 33, 34, 30, 38, 36, 40], [53, 48, 59, 58, 56, 31, 52, 35], [61, 70, 44, 47, 33, 36, 20, 48], [35, 52, 46, 46, 49, 52, 45, 29], [65, 41, 46, 54, 48, 35, 32, 20], [53, 39, 32, 45, 35, 47, 38, 36], [38, 46, 51, 60, 41, 45, 35, 30], [61, 60, 53, 35, 32, 28, 77, 23], [36, 34, 45, 38, 44, 47, 26, 31], [32, 33, 52, 43, 44, 59, 36, 35], [35, 28, 69, 30, 45, 33, 19, 30], [19, 57, 44, 37, 38, 42, 38, 25], [50, 79, 31, 34, 45, 68, 59, 27], [45, 41, 70, 40, 44, 62, 37, 32]], "readonly": true, "includeInRecords": false},
  "2526": {"id": "2526", "shortLabel": "25/26", "title": "Exclusively US 25/26", "managers": ["Ali", "Hoops", "Sant", "Chris", "Mitch", "Nick", "Noggo", "Max"], "boundaries": [3, 6, 9, 12, 16, 20, 24, 28, 32, 38], "type": "full", "prefill": [[46, 28, 50, 50, 51, 39, 40, 51], [41, 20, 35, 48, 28, 51, 65, 46], [43, 31, 59, 35, 37, 32, 54, 29], [62, 51, 51, 36, 50, 50, 48, 57], [28, 32, 55, 46, 46, 28, 30, 25], [48, 52, 40, 41, 19, 48, 19, 26], [30, 46, 49, 58, 49, 32, 64, 37], [37, 52, 33, 50, 60, 48, 36, 52], [34, 36, 47, 43, 38, 35, 45, 48], [46, 40, 33, 51, 43, 49, 35, 46], [39, 41, 32, 40, 56, 50, 54, 25], [38, 49, 48, 41, 33, 41, 44, 60], [28, 53, 40, 32, 39, 22, 50, 37], [49, 37, 66, 28, 30, 37, 33, 49], [44, 40, 33, 74, 54, 44, 76, 37], [54, 46, 47, 60, 57, 50, 42, 27], [70, 34, 54, 48, 36, 60, 45, 45], [76, 33, 28, 22, 25, 65, 45, 43], [53, 51, 39, 55, 35, 29, 35, 34], [59, 51, 31, 39, 24, 44, 40, 30], [28, 55, 52, 41, 47, 48, 49, 35], [40, 27, 26, 40, 37, 31, 44, 48], [41, 41, 51, 35, 37, 43, 48, 33], [50, 49, 40, 64, 31, 44, 36, 43], [43, 56, 39, 49, 43, 33, 46, 60], [53, 41, 45, 37, 48, 26, 49, 52], [48, 49, 47, 25, 55, 58, 38, 23], [38, 36, 51, 66, 33, 34, 32, 33], [44, 41, 39, 44, 29, 33, 66, 49], [32, 46, 38, 57, 47, 46, 44, 25], [23, 24, 43, 40, 23, 50, 39, 34], [38, 51, 47, 30, 45, 39, 42, 51], [66, 52, 60, 48, 56, 66, 60, 55], [53, 41, 60, 28, 35, 40, 27, 32], [34, 44, 26, 40, 51, 72, 45, 28], [44, 45, 44, 38, 69, 58, 51, 73], [56, 46, 40, 52, 46, 37, 34, 38], [54, 39, 41, 53, 31, 36, 31, 23]], "readonly": true, "includeInRecords": true},
  "2425": {"id": "2425", "shortLabel": "24/25", "title": "Exclusively US 24/25", "managers": ["Ali", "Hoops", "Sant", "Chris", "Mitch", "Nick", "Noggo", "Max"], "boundaries": [3, 6, 9, 13, 20, 23, 27, 30, 34, 38], "type": "full", "prefill": [[51, 51, 32, 32, 45, 35, 48, 56], [38, 65, 51, 26, 59, 56, 60, 40], [19, 34, 31, 30, 38, 43, 74, 32], [44, 41, 49, 46, 23, 40, 38, 29], [46, 46, 55, 47, 36, 51, 52, 44], [27, 39, 32, 60, 42, 28, 39, 37], [49, 45, 19, 40, 48, 37, 40, 43], [43, 43, 37, 36, 43, 20, 57, 30], [17, 58, 30, 30, 43, 37, 52, 37], [48, 34, 59, 30, 36, 19, 34, 36], [30, 36, 42, 34, 43, 45, 56, 43], [37, 42, 38, 40, 33, 23, 34, 53], [72, 41, 47, 39, 55, 34, 40, 39], [41, 27, 31, 63, 66, 27, 40, 56], [31, 60, 23, 42, 24, 29, 34, 45], [48, 36, 56, 24, 22, 45, 34, 57], [51, 30, 40, 24, 40, 30, 70, 44], [36, 48, 27, 30, 23, 35, 57, 52], [37, 49, 53, 41, 58, 59, 46, 38], [51, 32, 34, 37, 52, 47, 53, 55], [40, 56, 46, 55, 48, 36, 26, 49], [51, 59, 55, 69, 39, 43, 30, 31], [69, 50, 49, 36, 20, 49, 52, 54], [65, 60, 20, 39, 47, 54, 50, 45], [40, 62, 47, 67, 49, 64, 60, 36], [35, 48, 47, 55, 46, 35, 62, 36], [47, 26, 32, 41, 70, 49, 40, 46], [41, 41, 34, 31, 37, 47, 31, 32], [22, 21, 47, 25, 31, 35, 42, 49], [35, 51, 31, 37, 43, 40, 46, 70], [58, 36, 57, 47, 47, 19, 29, 31], [69, 52, 33, 39, 95, 35, 37, 38], [78, 45, 25, 98, 56, 32, 59, 56], [41, 71, 58, 18, 47, 44, 51, 44], [47, 35, 34, 38, 45, 41, 41, 29], [31, 40, 40, 44, 42, 42, 45, 47], [40, 42, 29, 41, 43, 48, 36, 45], [43, 33, 38, 43, 27, 26, 59, 43]], "readonly": true, "includeInRecords": true},
  "2324": {"id": "2324", "shortLabel": "23/24", "title": "Soccer Ball Draft 23/24", "managers": ["Mitch", "Chris", "Sant", "Max", "Will", "Hoops", "Noggo", "Nick", "Ali"], "boundaries": [3, 6, 9, 13, 20, 22, 26, 30, 35, 38], "type": "full", "prefill": [[36, 32, 31, 30, 28, 60, 49, 35, 76], [57, 64, 32, 30, 52, 43, 28, 36, 37], [32, 49, 42, 35, 45, 46, 42, 63, 43], [50, 26, 42, 34, 53, 32, 64, 33, 43], [48, 42, 47, 41, 32, 35, 40, 40, 27], [43, 26, 62, 28, 55, 56, 37, 37, 72], [28, 36, 62, 45, 53, 37, 42, 68, 34], [43, 29, 53, 36, 33, 59, 27, 35, 51], [50, 27, 40, 43, 43, 58, 38, 55, 48], [25, 40, 37, 40, 32, 47, 63, 52, 49], [30, 43, 45, 34, 48, 21, 46, 34, 57], [43, 42, 47, 45, 21, 47, 59, 30, 32], [33, 28, 30, 31, 52, 32, 14, 31, 47], [54, 26, 42, 30, 52, 30, 24, 36, 36], [49, 48, 26, 17, 37, 55, 36, 41, 29], [20, 37, 53, 32, 27, 44, 40, 39, 16], [65, 54, 40, 35, 48, 31, 35, 37, 39], [30, 34, 46, 24, 28, 21, 19, 27, 27], [32, 29, 38, 21, 46, 38, 34, 28, 37], [31, 55, 42, 23, 46, 63, 18, 43, 54], [73, 47, 25, 53, 36, 50, 39, 44, 62], [46, 34, 51, 46, 35, 53, 13, 29, 59], [16, 38, 42, 32, 46, 50, 40, 43, 39], [44, 28, 32, 46, 39, 38, 43, 24, 56], [49, 37, 54, 42, 53, 47, 41, 63, 74], [44, 28, 49, 43, 34, 21, 52, 51, 51], [47, 59, 30, 59, 64, 60, 33, 49, 45], [46, 38, 56, 44, 39, 36, 30, 51, 51], [7, 23, 15, 35, 28, 8, 24, 18, 12], [29, 52, 32, 27, 34, 52, 37, 20, 55], [29, 52, 49, 36, 64, 42, 30, 34, 29], [40, 52, 53, 22, 25, 65, 22, 46, 46], [25, 60, 36, 41, 48, 49, 37, 32, 58], [103, 77, 92, 64, 75, 73, 42, 65, 55], [22, 63, 48, 29, 32, 64, 48, 54, 50], [60, 64, 47, 39, 49, 51, 57, 48, 56], [60, 78, 51, 49, 64, 61, 66, 62, 81], [51, 48, 50, 23, 67, 58, 53, 31, 47]], "readonly": true, "includeInRecords": true},
  "2223": {"id": "2223", "shortLabel": "22/23", "title": "CRB Draft 22/23", "managers": ["Max", "Hoops", "Sant", "Nick", "Ali", "Will", "Chris", "Noggo", "Mitch", "Jo", "Rich"], "boundaries": [5, 8, 14, 16, 17, 21, 25, 28, 34, 38], "type": "full", "prefill": [[29, 14, 44, 42, 44, 31, 60, 14, 60, 33, 31], [39, 31, 22, 35, 53, 45, 28, 30, 52, 31, 15], [29, 37, 48, 37, 13, 36, 57, 27, 62, 32, 36], [35, 50, 55, 38, 45, 37, 61, 34, 44, 43, 53], [46, 30, 39, 33, 43, 47, 38, 23, 46, 20, 38], [34, 21, 56, 43, 42, 39, 23, 33, 38, 30, 41], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [35, 16, 28, 26, 49, 38, 43, 22, 36, 15, 46], [25, 45, 14, 30, 36, 24, 44, 41, 56, 52, 40], [47, 39, 49, 29, 66, 46, 36, 38, 48, 42, 38], [41, 28, 56, 35, 16, 60, 36, 20, 68, 27, 32], [37, 42, 30, 43, 43, 34, 26, 20, 33, 23, 25], [40, 39, 27, 45, 58, 27, 34, 48, 51, 12, 30], [54, 29, 45, 38, 57, 37, 53, 26, 63, 43, 32], [34, 43, 42, 45, 39, 37, 47, 24, 68, 26, 19], [51, 31, 33, 39, 17, 31, 58, 23, 35, 69, 25], [47, 41, 48, 34, 17, 39, 36, 36, 52, 30, 46], [37, 29, 56, 31, 22, 20, 44, 42, 39, 33, 44], [32, 37, 34, 34, 22, 55, 30, 36, 49, 25, 62], [43, 38, 35, 41, 25, 33, 60, 38, 64, 26, 60], [49, 44, 41, 39, 37, 30, 56, 55, 26, 28, 54], [27, 59, 23, 42, 11, 46, 32, 42, 40, 26, 49], [24, 39, 59, 27, 55, 40, 52, 40, 44, 24, 62], [35, 49, 42, 32, 34, 24, 41, 33, 26, 27, 52], [43, 35, 66, 47, 28, 37, 74, 33, 75, 48, 19], [45, 27, 53, 45, 55, 27, 38, 67, 62, 34, 23], [49, 41, 62, 30, 44, 72, 64, 43, 69, 33, 43], [25, 28, 40, 17, 28, 38, 31, 30, 25, 33, 14], [91, 64, 58, 64, 56, 51, 65, 90, 73, 43, 46], [38, 44, 33, 33, 26, 30, 34, 52, 53, 11, 30], [37, 43, 28, 28, 47, 36, 39, 56, 54, 7, 41], [37, 34, 55, 41, 30, 41, 42, 32, 36, 10, 14], [31, 35, 28, 31, 40, 39, 41, 52, 39, 20, 36], [60, 55, 55, 37, 54, 48, 57, 69, 79, 42, 55], [34, 33, 54, 31, 54, 30, 48, 26, 33, 15, 28], [56, 58, 48, 56, 26, 56, 60, 38, 81, 23, 29], [51, 33, 33, 54, 30, 49, 61, 42, 56, 39, 44], [38, 50, 33, 48, 16, 70, 21, 26, 31, 31, 30]], "readonly": true, "includeInRecords": true},
  "2122": {"id": "2122", "shortLabel": "21/22", "title": "Draft 21/22", "managers": ["Max", "Hoops", "Sant", "Nick", "Ali", "Will", "CRB", "Noggo", "Mitch", "Jo"], "boundaries": [3, 6, 10, 13, 20, 23, 27, 30, 35, 38], "type": "full", "prefill": [[46, 67, 54, 42, 49, 44, 37, 24, 33, 63], [37, 59, 28, 46, 43, 39, 44, 65, 60, 36], [28, 42, 52, 31, 55, 48, 45, 37, 51, 47], [62, 44, 42, 47, 47, 55, 26, 52, 37, 22], [26, 69, 27, 41, 34, 41, 36, 37, 40, 40], [38, 40, 39, 35, 43, 45, 28, 30, 33, 40], [19, 28, 37, 33, 52, 33, 43, 44, 37, 39], [38, 51, 33, 33, 49, 50, 42, 63, 39, 44], [24, 56, 29, 45, 47, 28, 51, 30, 73, 53], [30, 44, 43, 55, 27, 23, 45, 16, 73, 40], [18, 47, 43, 34, 43, 31, 38, 31, 35, 40], [19, 47, 50, 31, 45, 42, 62, 49, 49, 38], [22, 43, 49, 69, 48, 46, 43, 37, 22, 21], [52, 45, 37, 48, 45, 25, 40, 35, 17, 36], [31, 28, 41, 31, 57, 39, 39, 42, 32, 53], [46, 58, 40, 58, 37, 39, 39, 43, 48, 43], [35, 34, 27, 26, 45, 41, 64, 40, 28, 33], [15, 49, 25, 18, 33, 56, 28, 34, 10, 18], [22, 28, 53, 29, 59, 41, 30, 46, 18, 61], [38, 20, 30, 25, 24, 41, 35, 20, 15, 37], [64, 32, 57, 49, 32, 25, 29, 31, 27, 35], [31, 33, 39, 40, 74, 53, 48, 39, 34, 30], [28, 40, 57, 53, 33, 50, 41, 29, 38, 44], [42, 30, 61, 38, 36, 28, 51, 42, 48, 41], [48, 42, 50, 46, 52, 39, 52, 54, 40, 34], [54, 83, 51, 57, 47, 80, 53, 51, 60, 78], [26, 37, 28, 35, 56, 44, 46, 34, 39, 58], [91, 89, 65, 41, 66, 72, 98, 41, 73, 39], [76, 56, 59, 59, 75, 56, 69, 49, 55, 36], [11, 14, 18, 29, 24, 33, 9, 6, 31, 26], [46, 31, 39, 33, 45, 42, 46, 34, 43, 48], [28, 25, 23, 18, 55, 41, 58, 37, 52, 75], [71, 55, 45, 57, 73, 56, 63, 47, 39, 62], [59, 55, 43, 45, 58, 36, 46, 55, 28, 55], [32, 52, 35, 23, 48, 32, 47, 45, 27, 49], [47, 58, 46, 75, 92, 72, 93, 103, 91, 66], [41, 48, 60, 51, 64, 33, 53, 33, 49, 34], [26, 52, 29, 40, 41, 53, 37, 40, 68, 67]], "readonly": true, "includeInRecords": true},
  "2021": {"id": "2021", "shortLabel": "20/21", "title": "Draft 20/21", "managers": ["Max", "Hoops", "Sant", "Nick", "Ali", "Will", "CRB", "Noggo", "Mitch"], "boundaries": [3, 6, 10, 16, 21, 26, 29, 33, 38], "type": "full", "prefill": [[16, 44, 72, 28, 53, 36, 34, 20, 25], [61, 65, 59, 33, 25, 47, 59, 29, 32], [32, 52, 43, 28, 20, 26, 22, 40, 57], [35, 54, 44, 41, 43, 33, 52, 73, 39], [36, 38, 43, 50, 35, 24, 38, 62, 41], [29, 44, 29, 28, 44, 32, 48, 45, 31], [31, 75, 46, 55, 42, 35, 47, 48, 43], [26, 41, 24, 34, 59, 36, 61, 48, 82], [37, 26, 48, 32, 42, 57, 39, 49, 50], [35, 51, 42, 55, 26, 39, 47, 37, 33], [39, 54, 39, 29, 54, 29, 57, 66, 33], [54, 54, 38, 40, 26, 35, 38, 38, 34], [28, 28, 33, 38, 39, 43, 26, 48, 34], [45, 71, 49, 44, 54, 42, 42, 49, 38], [55, 53, 34, 44, 44, 21, 31, 38, 43], [42, 27, 52, 39, 27, 42, 22, 26, 27], [58, 32, 28, 28, 47, 27, 47, 65, 43], [19, 8, 30, 35, 25, 37, 35, 22, 15], [95, 73, 64, 100, 76, 66, 86, 81, 80], [54, 63, 39, 32, 33, 46, 49, 40, 28], [23, 55, 63, 60, 42, 33, 29, 49, 39], [45, 33, 46, 60, 36, 39, 41, 60, 57], [48, 36, 64, 57, 22, 21, 46, 46, 53], [49, 46, 44, 74, 94, 56, 31, 42, 60], [33, 48, 65, 51, 28, 43, 49, 43, 45], [78, 56, 57, 66, 65, 68, 68, 80, 101], [55, 45, 56, 52, 40, 40, 75, 36, 62], [34, 59, 40, 36, 50, 40, 43, 51, 33], [34, 27, 48, 9, 19, 19, 26, 19, 5], [39, 30, 32, 42, 34, 30, 27, 34, 53], [44, 28, 53, 32, 52, 70, 29, 51, 28], [30, 46, 41, 48, 39, 40, 59, 40, 38], [33, 26, 46, 31, 45, 49, 28, 18, 37], [36, 48, 46, 22, 62, 24, 48, 39, 59], [59, 82, 67, 56, 54, 72, 57, 52, 83], [40, 40, 52, 34, 44, 33, 33, 31, 29], [55, 38, 35, 42, 20, 59, 23, 24, 44], [54, 68, 39, 58, 48, 63, 40, 27, 47]], "readonly": true, "includeInRecords": true},
  "1920": {"id": "1920", "shortLabel": "19/20", "title": "Draft 19/20 (COVID)", "managers": ["Sant", "Nick", "Max", "Noggo", "Ali", "CRB", "Hoops", "Chaz", "Mitch"], "type": "monthly", "isCovid": true, "forcedRanks": [1, 2, 3, 4, 5, 6, 7, 8, 9], "monthlyData": [[162, 218, 177, 154, 119, 181, 194, 142, 106], [136, 148, 106, 160, 133, 143, 114, 130, 132], [158, 112, 97, 85, 144, 127, 120, 115, 96], [189, 190, 168, 200, 205, 147, 104, 135, 140], [255, 248, 272, 211, 226, 202, 240, 195, 204], [201, 165, 197, 163, 180, 199, 157, 177, 125], [217, 154, 176, 199, 139, 113, 177, 164, 149]], "finalTotals": [1775, 1735, 1548, 1675, 1570, 1483, 1571, 1458, 1449], "gwsCovered": 38, "includeInRecords": true},
  "1819": {"id": "1819", "shortLabel": "18/19", "title": "Draft 18/19", "managers": ["Max", "Hoops", "Sant", "Nick", "Ali", "Chaz", "CRB"], "type": "monthly", "monthlyData": [[99, 173, 95, 130, 146, 132, 149], [124, 109, 144, 128, 120, 149, 150], [163, 208, 181, 215, 197, 140, 171], [173, 139, 203, 169, 193, 180, 239], [195, 281, 298, 197, 253, 343, 237], [182, 153, 176, 176, 182, 162, 172], [140, 152, 182, 195, 188, 191, 247], [173, 156, 164, 177, 204, 190, 195], [253, 169, 193, 220, 194, 171, 219], [99, 82, 90, 114, 73, 102, 105]], "gwsCovered": 38, "includeInRecords": true},
};

export const CUP_SEASONS: Partial<Record<SeasonId, Record<string, CupCompetition>>> = {
  "2627": {
    "League Cup": {
      "subtitle": "Runs from GW 9 to GW 14 (Two-legged ties)   Winner: Torp of the League (Paul Sant)   Runner-up: Le Saux Solid Crew (CRB)  ",
      "rounds": [
        {
          "name": "Quarter-finals",
          "gws": "GW 9 & 10",
          "ties": [
            {
              "a": {
                "team": "Team Nog",
                "mgr": "Michael Norris",
                "star": true,
                "legs": [
                  45,
                  28
                ]
              },
              "b": {
                "team": "Le Saux Solid Crew",
                "mgr": "Chris Richards",
                "legs": [
                  38,
                  61
                ]
              }
            },
            {
              "a": {
                "team": "CrazyNdlovu",
                "mgr": "Max Barnard",
                "legs": [
                  46,
                  60
                ]
              },
              "b": {
                "team": "Wales",
                "mgr": "Ed Roberts",
                "legs": [
                  30,
                  23
                ]
              }
            },
            {
              "a": {
                "team": "Papa Lloyd\u2019s Wives",
                "mgr": "Nicholas Lloyd",
                "legs": [
                  41,
                  32
                ]
              },
              "b": {
                "team": "Aston Thrillerus",
                "mgr": "Chris Mitchell",
                "legs": [
                  35,
                  77
                ]
              }
            },
            {
              "a": {
                "team": "Schrute Farms F.C.",
                "mgr": "Michael Hooper",
                "legs": [
                  60,
                  35
                ]
              },
              "b": {
                "team": "Torp of the League",
                "mgr": "Paul Rodney Sant",
                "legs": [
                  51,
                  53
                ]
              }
            }
          ]
        },
        {
          "name": "Semi-finals",
          "gws": "GW 11 & 12",
          "ties": [
            {
              "a": {
                "team": "Le Saux Solid Crew",
                "mgr": "Chris Richards",
                "legs": [
                  36,
                  32
                ]
              },
              "b": {
                "team": "CrazyNdlovu",
                "mgr": "Max Barnard",
                "star": true,
                "legs": [
                  34,
                  33
                ]
              }
            },
            {
              "a": {
                "team": "Aston Thrillerus",
                "mgr": "Chris Mitchell",
                "legs": [
                  26,
                  36
                ]
              },
              "b": {
                "team": "Torp of the League",
                "mgr": "Paul Rodney Sant",
                "legs": [
                  45,
                  52
                ]
              }
            }
          ]
        },
        {
          "name": "Final",
          "gws": "GW 13 & 14",
          "ties": [
            {
              "a": {
                "team": "Le Saux Solid Crew",
                "mgr": "Chris Richards",
                "legs": [
                  35,
                  19
                ]
              },
              "b": {
                "team": "Torp of the League",
                "mgr": "Paul Rodney Sant",
                "legs": [
                  69,
                  44
                ]
              }
            }
          ]
        }
      ]
    },
    "FA Cup": {
      "subtitle": "Runs from GW 19 to GW 21 (Straight knockout)"
    },
    "Champions League": {
      "subtitle": "Runs from GW 23 to GW 33 (Group: Everyone plays everyone once · Top 4 CL & Bottom 4 Europa League Knockouts)"
    },
    "Europa League": {
      "subtitle": "Bottom 4 from Champions League Phase (5th vs 8th, 6th vs 7th · 2-Legged SFs · 1-Leg Final)"
    }
  }
};
