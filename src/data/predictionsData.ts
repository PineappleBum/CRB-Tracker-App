import { SeasonId } from './seasonsData';

/**
 * Exact points curve from the 24/25, 25/26, and 26/27 Results spreadsheet:
 * index = Math.abs(predictedPos - actualPos) from 0 to 19.
 */
export const PREDICTION_POINTS_BY_DIFF: readonly number[] = [
  100, // 0 off (exact)
  80,  // 1 off
  68,  // 2 off
  58,  // 3 off
  50,  // 4 off
  43,  // 5 off
  37,  // 6 off
  32,  // 7 off
  27,  // 8 off
  23,  // 9 off
  19,  // 10 off
  16,  // 11 off
  13,  // 12 off
  10,  // 13 off
  8,   // 14 off
  6,   // 15 off
  4,   // 16 off
  3,   // 17 off
  2,   // 18 off
  1,   // 19 off
] as const;

export interface LivePlTeamRow {
  rank: number;
  team: string;
  gp: number;
  w: number;
  d: number;
  l: number;
  gd: string;
  pts: number;
}

export interface PredictionSeasonData {
  seasonId: SeasonId;
  shortLabel: string;
  title: string;
  isLive: boolean;
  /** Ordered list of manager columns as in the spreadsheet */
  managers: { name: string; picks: string[] }[];
  /**
   * Final actual table for completed seasons, or latest verified live PL snapshot
   * used as an immediate fallback for the live 26/27 season before/if the API responds.
   */
  fallbackActual: string[];
  fallbackLiveTable?: LivePlTeamRow[];
}

export const PREDICTION_SEASONS: Record<string, PredictionSeasonData> = {
  '2627': {
    seasonId: '2627',
    shortLabel: '26/27',
    title: '26/27 Premier League Predictions',
    isLive: true,
    managers: [
      {
        name: 'Max',
        picks: [
          'Arsenal', 'Man City', 'Man Utd', 'Chelsea', 'Aston Villa',
          'Liverpool', 'Bournemouth', 'Brighton', 'Notts Forest', 'Newcastle',
          'Tottenham', 'Fulham', 'Brentford', 'Sunderland', 'Everton',
          'Leeds', 'Coventry', 'Crystal Palace', 'Ipswich', 'Hull City',
        ],
      },
      {
        name: 'Hoops',
        picks: [
          'Arsenal', 'Man City', 'Chelsea', 'Liverpool', 'Man Utd',
          'Tottenham', 'Aston Villa', 'Notts Forest', 'Sunderland', 'Newcastle',
          'Everton', 'Leeds', 'Brighton', 'Brentford', 'Bournemouth',
          'Fulham', 'Crystal Palace', 'Ipswich', 'Hull City', 'Coventry',
        ],
      },
      {
        name: 'Ali',
        picks: [
          'Man City', 'Arsenal', 'Chelsea', 'Liverpool', 'Tottenham',
          'Man Utd', 'Brighton', 'Notts Forest', 'Aston Villa', 'Newcastle',
          'Everton', 'Bournemouth', 'Brentford', 'Fulham', 'Sunderland',
          'Coventry', 'Crystal Palace', 'Leeds', 'Ipswich', 'Hull City',
        ],
      },
      {
        name: 'CRB',
        picks: [
          'Arsenal', 'Man City', 'Liverpool', 'Chelsea', 'Man Utd',
          'Tottenham', 'Aston Villa', 'Brighton', 'Fulham', 'Notts Forest',
          'Bournemouth', 'Leeds', 'Crystal Palace', 'Brentford', 'Everton',
          'Coventry', 'Newcastle', 'Sunderland', 'Ipswich', 'Hull City',
        ],
      },
      {
        name: 'Nick',
        picks: [
          'Arsenal', 'Chelsea', 'Man City', 'Man Utd', 'Tottenham',
          'Liverpool', 'Brighton', 'Bournemouth', 'Aston Villa', 'Brentford',
          'Notts Forest', 'Fulham', 'Crystal Palace', 'Leeds', 'Newcastle',
          'Sunderland', 'Coventry', 'Everton', 'Ipswich', 'Hull City',
        ],
      },
      {
        name: 'Noggo',
        picks: [
          'Man City', 'Arsenal', 'Man Utd', 'Liverpool', 'Chelsea',
          'Tottenham', 'Aston Villa', 'Newcastle', 'Sunderland', 'Notts Forest',
          'Bournemouth', 'Brighton', 'Everton', 'Crystal Palace', 'Brentford',
          'Fulham', 'Ipswich', 'Leeds', 'Coventry', 'Hull City',
        ],
      },
    ],
    fallbackActual: [
      'Arsenal', 'Man City', 'Brighton', 'Liverpool', 'Aston Villa',
      'Leeds', 'Brentford', 'Chelsea', 'Hull City', 'Newcastle',
      'Tottenham', 'Bournemouth', 'Notts Forest', 'Everton', 'Sunderland',
      'Coventry', 'Man Utd', 'Fulham', 'Crystal Palace', 'Ipswich',
    ],
    fallbackLiveTable: [
      { rank: 1, team: 'Arsenal', gp: 17, w: 11, d: 5, l: 1, gd: '+14', pts: 38 },
      { rank: 2, team: 'Man City', gp: 17, w: 10, d: 4, l: 3, gd: '+12', pts: 34 },
      { rank: 3, team: 'Brighton', gp: 17, w: 10, d: 3, l: 4, gd: '+25', pts: 33 },
      { rank: 4, team: 'Liverpool', gp: 17, w: 8, d: 6, l: 3, gd: '+7', pts: 30 },
      { rank: 5, team: 'Aston Villa', gp: 17, w: 7, d: 7, l: 3, gd: '+8', pts: 28 },
      { rank: 6, team: 'Leeds', gp: 17, w: 7, d: 6, l: 4, gd: '+8', pts: 27 },
      { rank: 7, team: 'Brentford', gp: 17, w: 6, d: 8, l: 3, gd: '+12', pts: 26 },
      { rank: 8, team: 'Chelsea', gp: 17, w: 8, d: 2, l: 7, gd: '+3', pts: 26 },
      { rank: 9, team: 'Hull City', gp: 17, w: 6, d: 7, l: 4, gd: '+6', pts: 25 },
      { rank: 10, team: 'Newcastle', gp: 17, w: 7, d: 4, l: 6, gd: '+3', pts: 25 },
      { rank: 11, team: 'Tottenham', gp: 17, w: 6, d: 5, l: 6, gd: '+1', pts: 23 },
      { rank: 12, team: 'Bournemouth', gp: 17, w: 6, d: 5, l: 6, gd: '-1', pts: 23 },
      { rank: 13, team: 'Notts Forest', gp: 17, w: 4, d: 6, l: 7, gd: '-6', pts: 18 },
      { rank: 14, team: 'Everton', gp: 17, w: 4, d: 6, l: 7, gd: '-7', pts: 18 },
      { rank: 15, team: 'Sunderland', gp: 17, w: 4, d: 5, l: 8, gd: '-9', pts: 17 },
      { rank: 16, team: 'Coventry', gp: 17, w: 5, d: 1, l: 11, gd: '-19', pts: 16 },
      { rank: 17, team: 'Man Utd', gp: 17, w: 3, d: 5, l: 9, gd: '-12', pts: 14 },
      { rank: 18, team: 'Fulham', gp: 17, w: 2, d: 7, l: 8, gd: '-12', pts: 13 },
      { rank: 19, team: 'Crystal Palace', gp: 17, w: 3, d: 4, l: 10, gd: '-16', pts: 13 },
      { rank: 20, team: 'Ipswich', gp: 17, w: 3, d: 4, l: 10, gd: '-17', pts: 13 },
    ],
  },
  '2526': {
    seasonId: '2526',
    shortLabel: '25/26',
    title: '25/26 Premier League Predictions',
    isLive: false,
    managers: [
      {
        name: 'Max',
        picks: [
          'Liverpool', 'Arsenal', 'Man City', 'Chelsea', 'Aston Villa',
          'Newcastle', 'Nottm Forest', 'Tottenham', 'Crystal Palace', 'Brighton',
          'Man United', 'Everton', 'Brentford', 'Fulham', 'Bournemouth',
          'West Ham', 'Wolves', 'Leeds', 'Burnley', 'Sunderland',
        ],
      },
      {
        name: 'Hoops',
        picks: [
          'Liverpool', 'Arsenal', 'Chelsea', 'Man City', 'Aston Villa',
          'Man United', 'Tottenham', 'Newcastle', 'Crystal Palace', 'Everton',
          'West Ham', 'Brighton', 'Fulham', 'Nottm Forest', 'Bournemouth',
          'Leeds', 'Wolves', 'Sunderland', 'Brentford', 'Burnley',
        ],
      },
      {
        name: 'Ali',
        picks: [
          'Arsenal', 'Liverpool', 'Man City', 'Chelsea', 'Man United',
          'Newcastle', 'Tottenham', 'Aston Villa', 'Brighton', 'Bournemouth',
          'Everton', 'Fulham', 'Leeds', 'Crystal Palace', 'Nottm Forest',
          'West Ham', 'Wolves', 'Sunderland', 'Brentford', 'Burnley',
        ],
      },
      {
        name: 'CRB',
        picks: [
          'Liverpool', 'Chelsea', 'Man City', 'Arsenal', 'Aston Villa',
          'Newcastle', 'Tottenham', 'Man United', 'Brighton', 'Crystal Palace',
          'Nottm Forest', 'Fulham', 'West Ham', 'Everton', 'Leeds',
          'Bournemouth', 'Brentford', 'Sunderland', 'Burnley', 'Wolves',
        ],
      },
      {
        name: 'Nick',
        picks: [
          'Arsenal', 'Liverpool', 'Man City', 'Chelsea', 'Aston Villa',
          'Newcastle', 'Man United', 'Tottenham', 'Nottm Forest', 'Bournemouth',
          'West Ham', 'Everton', 'Crystal Palace', 'Brighton', 'Brentford',
          'Fulham', 'Leeds', 'Wolves', 'Burnley', 'Sunderland',
        ],
      },
      {
        name: 'Sant',
        picks: [
          'Arsenal', 'Liverpool', 'Man City', 'Chelsea', 'Man United',
          'Brighton', 'Tottenham', 'Everton', 'Bournemouth', 'Aston Villa',
          'Nottm Forest', 'Newcastle', 'Brentford', 'West Ham', 'Crystal Palace',
          'Fulham', 'Leeds', 'Wolves', 'Sunderland', 'Burnley',
        ],
      },
      {
        name: 'Noggo',
        picks: [
          'Liverpool', 'Man City', 'Arsenal', 'Chelsea', 'Aston Villa',
          'Man United', 'Newcastle', 'Tottenham', 'Brighton', 'Crystal Palace',
          'Leeds', 'Brentford', 'Nottm Forest', 'Everton', 'Fulham',
          'West Ham', 'Bournemouth', 'Wolves', 'Burnley', 'Sunderland',
        ],
      },
    ],
    fallbackActual: [
      'Arsenal', 'Man City', 'Man United', 'Aston Villa', 'Liverpool',
      'Bournemouth', 'Sunderland', 'Brighton', 'Brentford', 'Chelsea',
      'Fulham', 'Newcastle', 'Everton', 'Leeds', 'Crystal Palace',
      'Nottm Forest', 'Tottenham', 'West Ham', 'Burnley', 'Wolves',
    ],
  },
  '2425': {
    seasonId: '2425',
    shortLabel: '24/25',
    title: '24/25 Premier League Predictions',
    isLive: false,
    managers: [
      {
        name: 'Max',
        picks: [
          'Man City', 'Liverpool', 'Arsenal', 'Aston Villa', 'Chelsea',
          'Man United', 'Newcastle', 'Tottenham', 'Everton', 'West Ham',
          'Crystal Palace', 'Brighton', 'Brentford', 'Fulham', 'Nottm Forest',
          'Leicester City', 'Wolves', 'Southampton', 'Bournemouth', 'Ipswich Town',
        ],
      },
      {
        name: 'Hoops',
        picks: [
          'Man City', 'Arsenal', 'Liverpool', 'Tottenham', 'Aston Villa',
          'Man United', 'Chelsea', 'Newcastle', 'West Ham', 'Everton',
          'Crystal Palace', 'Brighton', 'Brentford', 'Fulham', 'Nottm Forest',
          'Wolves', 'Bournemouth', 'Ipswich Town', 'Southampton', 'Leicester City',
        ],
      },
      {
        name: 'Ali',
        picks: [
          'Arsenal', 'Man City', 'Liverpool', 'Chelsea', 'Tottenham',
          'Newcastle', 'Man United', 'Aston Villa', 'Crystal Palace', 'Everton',
          'Fulham', 'West Ham', 'Wolves', 'Brighton', 'Brentford',
          'Bournemouth', 'Ipswich Town', 'Southampton', 'Nottm Forest', 'Leicester City',
        ],
      },
      {
        name: 'CRB',
        picks: [
          'Man City', 'Arsenal', 'Liverpool', 'Man United', 'Chelsea',
          'Tottenham', 'Aston Villa', 'Newcastle', 'West Ham', 'Wolves',
          'Crystal Palace', 'Brentford', 'Brighton', 'Fulham', 'Nottm Forest',
          'Bournemouth', 'Everton', 'Leicester City', 'Ipswich Town', 'Southampton',
        ],
      },
      {
        name: 'Nick',
        picks: [
          'Man City', 'Arsenal', 'Liverpool', 'Man United', 'Tottenham',
          'Newcastle', 'Chelsea', 'Aston Villa', 'Crystal Palace', 'Brighton',
          'Brentford', 'Bournemouth', 'Nottm Forest', 'West Ham', 'Wolves',
          'Fulham', 'Everton', 'Southampton', 'Leicester City', 'Ipswich Town',
        ],
      },
    ],
    fallbackActual: [
      'Liverpool', 'Arsenal', 'Man City', 'Chelsea', 'Newcastle',
      'Aston Villa', 'Nottm Forest', 'Brighton', 'Bournemouth', 'Brentford',
      'Fulham', 'Crystal Palace', 'Everton', 'West Ham', 'Man United',
      'Wolves', 'Tottenham', 'Leicester City', 'Ipswich Town', 'Southampton',
    ],
  },
};

export const PREDICTION_SEASON_IDS: SeasonId[] = ['2627', '2526', '2425'];
