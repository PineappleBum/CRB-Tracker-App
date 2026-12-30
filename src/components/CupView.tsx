import { useEffect, useState } from 'react';
import { Check, Pencil, Star, Trophy } from 'lucide-react';
import { CupCompetition, CupSide, CupTie, SeasonId } from '../data/seasonsData';
import { SyncedFplDraftData } from '../types/draftAnalytics';
import { ComputedSeason } from '../utils/calculations';
import { ChampionsLeagueRecord } from '../utils/championsLeague';
import { CUP_NAME_TO_KEY, EditableCupKey } from '../utils/cupBrackets';
import { ChampionsLeagueView } from './ChampionsLeagueView';

interface CupViewProps {
  season: ComputedSeason;
  seasonCups?: Record<string, CupCompetition>;
  championsLeagueRecord?: ChampionsLeagueRecord | null;
  draftData?: SyncedFplDraftData | null;
  pinnedManager?: string | null;
  isAdmin: boolean;
  notice?: string | null;
  onNotice?: (msg: string) => void;
  onJumpToSeason: (season: SeasonId) => void;
  onEditCup?: (cupKey: EditableCupKey) => void;
}

function getSideTotal(side: CupSide): number | null {
  if (!side.legs) return null;
  const played = side.legs.filter((v): v is number => v !== null && v !== undefined);
  return played.length ? played.reduce((a, b) => a + b, 0) : null;
}

function MatchCard({ tie, compact = false }: { tie: CupTie; compact?: boolean }) {
  const ta = getSideTotal(tie.a);
  const tb = getSideTotal(tie.b);

  const computedWinner: 'a' | 'b' | null =
    tie.winnerSide !== undefined
      ? tie.winnerSide
      : Boolean(tie.a.legs && tie.b.legs) &&
        !tie.a.legs?.includes(null) &&
        !tie.b.legs?.includes(null) &&
        ta !== null &&
        tb !== null &&
        ta !== tb
      ? ta > tb
        ? 'a'
        : 'b'
      : null;

  const stateA = computedWinner ? (computedWinner === 'a' ? 'won' : 'lost') : 'open';
  const stateB = computedWinner ? (computedWinner === 'b' ? 'won' : 'lost') : 'open';

  const renderRow = (side: CupSide, state: 'won' | 'lost' | 'open', total: number | null) => {
    if (side.placeholder) {
      return (
        <div className="px-4 py-3 flex items-center justify-between text-sm italic text-slate-400 dark:text-slate-500">
          <span>{side.placeholder}</span>
          <span className="font-mono-num">—</span>
        </div>
      );
    }

    const showMultipleLegs = Boolean(side.legs && side.legs.length > 1);

    return (
      <div
        className={`${
          compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
        } flex items-center justify-between gap-3 ${
          state === 'won' ? 'bg-emerald-50 dark:bg-emerald-500/[0.08]' : ''
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`text-sm truncate ${
                state === 'lost'
                  ? 'text-slate-500 dark:text-slate-400 font-medium'
                  : 'text-slate-900 dark:text-white font-semibold'
              }`}
              title={side.team}
            >
              {side.team}
            </span>
            {side.star && (
              <Star
                className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 fill-amber-500 dark:fill-amber-400 shrink-0"
                aria-label="Seeded"
              />
            )}
            {state === 'won' && (
              <Check
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                aria-label="Winner"
              />
            )}
          </div>
          {side.mgr && (
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {side.mgr}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0 font-mono-num">
          {showMultipleLegs && side.legs && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              {side.legs.map((leg, i) => (
                <span key={i} className="w-6 text-right">
                  {leg === null || leg === undefined ? '–' : leg}
                </span>
              ))}
            </div>
          )}
          <div
            className={`min-w-[40px] text-right font-bold ${
              state === 'won' && total === null
                ? 'text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400'
                : state === 'won'
                ? 'text-base text-emerald-700 dark:text-emerald-400'
                : state === 'lost'
                ? 'text-base text-slate-400 dark:text-slate-500'
                : 'text-base text-slate-900 dark:text-white'
            }`}
          >
            {total !== null ? total : state === 'won' ? 'BYE' : '—'}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden divide-y divide-slate-200/80 dark:divide-slate-800/80 shadow-xs dark:shadow-none">
      {renderRow(tie.a, stateA, ta)}
      {renderRow(tie.b, stateB, tb)}
      {tie.note && (
        <div className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-[#0F1728]">
          {tie.note}
        </div>
      )}
    </div>
  );
}

function getDefaultRoundIndex(rounds: CupCompetition['rounds']): number {
  if (!rounds || rounds.length === 0) return 0;
  for (let i = rounds.length - 1; i >= 0; i--) {
    const hasTeam = rounds[i].ties.some((t) => Boolean(t.a.team || t.b.team));
    if (hasTeam) return i;
  }
  return 0;
}

function CompetitionBracket({
  name,
  competition,
  canEdit,
  onEdit,
}: {
  name: string;
  competition: CupCompetition;
  canEdit: boolean;
  onEdit?: () => void;
}) {
  const rounds = competition.rounds ?? [];
  const defaultIdx = getDefaultRoundIndex(rounds);
  const [selectedRoundIdx, setSelectedRoundIdx] = useState<number>(defaultIdx);

  useEffect(() => {
    setSelectedRoundIdx(defaultIdx);
  }, [name, defaultIdx]);

  const activeRound = rounds[selectedRoundIdx];

  const isSingleLeg = rounds.some((r) =>
    r.ties.some(
      (t) =>
        (t.a.legs && t.a.legs.length === 1) ||
        (t.b.legs && t.b.legs.length === 1)
    )
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white leading-none">
            {name}
          </h2>
          {competition.subtitle && (
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {competition.subtitle}
            </p>
          )}
        </div>

        {canEdit && onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 self-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{rounds.length === 0 ? `Set Up ${name}` : 'Edit Bracket'}</span>
          </button>
        )}
      </div>

      {rounds.length === 0 ? (
        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-8 text-center shadow-xs dark:shadow-none">
          <Trophy className="w-8 h-8 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
          <div className="text-base font-semibold text-slate-900 dark:text-slate-200">
            Fixtures Not Started Yet
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Bracket ties will appear here once this competition kicks off in the season schedule.
          </p>
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Pencil className="w-4 h-4" />
              <span>Set Up {name} Bracket</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Round Stepper (< lg) */}
          <div className="lg:hidden space-y-4">
            <div
              className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar"
              role="tablist"
              aria-label={`${name} rounds`}
            >
              {rounds.map((r, idx) => {
                const active = idx === selectedRoundIdx;
                return (
                  <button
                    key={r.name}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedRoundIdx(idx)}
                    className={`flex-1 min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      active
                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>

            {activeRound && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 px-1">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {activeRound.name}
                  </span>
                  <span className="font-mono-num">
                    {activeRound.gws}
                    {isSingleLeg ? ' · Score' : ' · Leg 1 · Leg 2 · Agg'}
                  </span>
                </div>
                <div className="space-y-3">
                  {activeRound.ties.map((tie, idx) => (
                    <MatchCard key={idx} tie={tie} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Desktop Connected Bracket Tree (>= lg) */}
          <div className="hidden lg:block overflow-x-auto pb-2">
            <div
              className="grid gap-x-8 items-stretch min-w-[920px]"
              style={{
                gridTemplateColumns: `repeat(${rounds.length}, minmax(280px, 1fr))`,
              }}
            >
              {rounds.map((round, rIdx) => (
                <div key={round.name} className="flex flex-col">
                  <div className="mb-4 pb-2 border-b border-slate-200 dark:border-slate-800 flex items-baseline justify-between">
                    <span className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {round.name}
                    </span>
                    <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      {round.gws}
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-around gap-4">
                    {round.ties.map((tie, tIdx) => (
                      <div key={tIdx} className="relative">
                        <MatchCard tie={tie} compact />
                        {/* Subtle connector hint between rounds */}
                        {rIdx < rounds.length - 1 && (
                          <div
                            aria-hidden="true"
                            className="hidden lg:block absolute top-1/2 -right-8 w-8 h-px bg-slate-300 dark:bg-slate-700/80"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 pt-1">
            <span className="text-emerald-700 dark:text-emerald-400 font-medium">✓ Won tie</span>
            <span aria-hidden="true">·</span>
            <span>
              {isSingleLeg
                ? 'Single-gameweek knockout scores'
                : 'Scores shown as Leg 1, Leg 2, Aggregate'}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

export function CupView({
  season,
  seasonCups,
  championsLeagueRecord = null,
  draftData = null,
  pinnedManager = null,
  isAdmin,
  notice,
  onNotice,
  onJumpToSeason,
  onEditCup,
}: CupViewProps) {
  const compNames = seasonCups ? Object.keys(seasonCups) : [];
  const [activeComp, setActiveComp] = useState<string>(compNames[0] ?? '');

  useEffect(() => {
    const names = seasonCups ? Object.keys(seasonCups) : [];
    setActiveComp((prev) => (prev && names.includes(prev) ? prev : names[0] ?? ''));
  }, [season.id, seasonCups]);

  if (!seasonCups || compNames.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
            Cup Competitions
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            {season.config.title}
          </p>
        </div>

        <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-8 sm:p-10 text-center max-w-xl mx-auto shadow-xs dark:shadow-none">
          <Trophy className="w-10 h-10 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            No Cup Brackets Recorded for {season.config.shortLabel}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Cup tracking (League Cup, FA Cup, and Champions League) starts with the 26/27 season.
          </p>
          <button
            type="button"
            onClick={() => onJumpToSeason('2627')}
            className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-sm font-semibold hover:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            View 26/27 Cup Brackets
          </button>
        </div>
      </div>
    );
  }

  const activeName = activeComp || compNames[0];
  const currentComp = seasonCups[activeName] ?? seasonCups[compNames[0]];
  const canEditSeasonCups = season.id === '2627' || Boolean(season.config.isCustom);
  const editableKey: EditableCupKey | undefined = canEditSeasonCups
    ? CUP_NAME_TO_KEY[activeName]
    : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
            Cup Competitions
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            {season.config.title} · Knockout &amp; group tournaments
          </p>
        </div>

        {/* Competition Selector */}
        <div
          className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar self-start sm:self-auto max-w-full"
          role="tablist"
          aria-label="Cup competition"
        >
          {compNames.map((name) => {
            const active = name === activeName;
            return (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveComp(name)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/35 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {activeName === 'Champions League' && canEditSeasonCups ? (
        <ChampionsLeagueView
          season={season}
          cloudRecord={championsLeagueRecord}
          draftData={draftData}
          pinnedManager={pinnedManager}
          isAdmin={isAdmin}
          canManage={canEditSeasonCups}
          onNotice={(msg) => onNotice?.(msg)}
        />
      ) : (
        currentComp && (
          <CompetitionBracket
            name={activeName}
            competition={currentComp}
            canEdit={Boolean(isAdmin && editableKey && onEditCup)}
            onEdit={editableKey && onEditCup ? () => onEditCup(editableKey) : undefined}
          />
        )
      )}
    </div>
  );
}
