import { useMemo, useState } from 'react';
import { BarChart3, Check, Plus, Radar as RadarIcon, RotateCcw, X } from 'lucide-react';
import { ScoringStatKey, SyncedFplDraftData } from '../types/draftAnalytics';
import { ComputedSeason, ManagerSeasonStats } from '../utils/calculations';

type ChartMode = 'bars' | 'radar';
type DetailMode = 'simple' | 'detailed';
type VsSelection = number | 'avg' | 'none';

interface StatCategoryDef {
  id: string;
  label: string;
  shortLabel: string;
  keys: ScoringStatKey[];
  isDeduction?: boolean;
  unitLabel?: string;
}

const DETAILED_CATEGORIES: StatCategoryDef[] = [
  { id: 'assists', label: 'Assists', shortLabel: 'Assists', keys: ['assists'] },
  { id: 'bonus', label: 'Bonus', shortLabel: 'Bonus', keys: ['bonus'] },
  { id: 'clean_sheets', label: 'Clean sheets', shortLabel: 'Clean sheets', keys: ['clean_sheets'] },
  {
    id: 'defensive_contribution',
    label: 'Defensive Contribution',
    shortLabel: 'Def. Contrib.',
    keys: ['defensive_contribution'],
  },
  {
    id: 'goals_conceded',
    label: 'Goals conceded',
    shortLabel: 'Goals conceded',
    keys: ['goals_conceded'],
    isDeduction: true,
  },
  { id: 'goals_scored', label: 'Goals scored', shortLabel: 'Goals scored', keys: ['goals_scored'] },
  {
    id: 'minutes',
    label: 'Minutes played',
    shortLabel: 'Minutes played',
    keys: ['minutes'],
    unitLabel: 'min',
  },
  {
    id: 'own_goals',
    label: 'Own goals',
    shortLabel: 'Own goals',
    keys: ['own_goals'],
    isDeduction: true,
  },
  {
    id: 'penalties_missed',
    label: 'Penalties missed',
    shortLabel: 'Pen. missed',
    keys: ['penalties_missed'],
    isDeduction: true,
  },
  {
    id: 'penalties_saved',
    label: 'Penalties saved',
    shortLabel: 'Pen. saved',
    keys: ['penalties_saved'],
  },
  {
    id: 'red_cards',
    label: 'Red cards',
    shortLabel: 'Red cards',
    keys: ['red_cards'],
    isDeduction: true,
  },
  { id: 'saves', label: 'Saves', shortLabel: 'Saves', keys: ['saves'] },
  {
    id: 'yellow_cards',
    label: 'Yellow cards',
    shortLabel: 'Yellow cards',
    keys: ['yellow_cards'],
    isDeduction: true,
  },
];

const SIMPLE_CATEGORIES: StatCategoryDef[] = [
  { id: 's_goals', label: 'Goals', shortLabel: 'Goals', keys: ['goals_scored'] },
  { id: 's_assists', label: 'Assists', shortLabel: 'Assists', keys: ['assists'] },
  { id: 's_cs', label: 'Clean sheets', shortLabel: 'Clean sheets', keys: ['clean_sheets'] },
  {
    id: 's_def',
    label: 'Defending & Saves',
    shortLabel: 'Def. & Saves',
    keys: ['defensive_contribution', 'saves', 'penalties_saved'],
  },
  { id: 's_bonus', label: 'Bonus', shortLabel: 'Bonus', keys: ['bonus'] },
  {
    id: 's_minutes',
    label: 'Minutes',
    shortLabel: 'Minutes',
    keys: ['minutes'],
    unitLabel: 'min',
  },
  {
    id: 's_deductions',
    label: 'Cards & Conceded',
    shortLabel: 'Deductions',
    keys: ['goals_conceded', 'yellow_cards', 'red_cards', 'own_goals', 'penalties_missed'],
    isDeduction: true,
  },
];

interface HowPointsScoredCardProps {
  season: ComputedSeason;
  draftData: SyncedFplDraftData;
  pinnedManager: string | null;
  managerColors: string[];
  onSelectManager: (manager: ManagerSeasonStats) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 3).toUpperCase();
}

function formatPts(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  if (rounded > 0) return `+${rounded}`;
  return String(rounded);
}

export function HowPointsScoredCard({
  season,
  draftData,
  pinnedManager,
  managerColors,
  onSelectManager,
}: HowPointsScoredCardProps) {
  const defaultPrimaryCol = useMemo(() => {
    if (pinnedManager) {
      const found = season.managers.find((m) => m.name === pinnedManager);
      if (found) return found.colIndex;
    }
    return season.managers[0]?.colIndex ?? 0;
  }, [pinnedManager, season.managers]);

  const [chartMode, setChartMode] = useState<ChartMode>('radar');
  const [detailMode, setDetailMode] = useState<DetailMode>('detailed');
  const [primaryCol, setPrimaryCol] = useState<number>(defaultPrimaryCol);
  const [vsSelection, setVsSelection] = useState<VsSelection>('avg');
  const [showStatsPanel, setShowStatsPanel] = useState<boolean>(false);
  const [hiddenCategoryIds, setHiddenCategoryIds] = useState<string[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);

  const hasBreakdown = useMemo(
    () => draftData.managerInsights.some((ins) => Boolean(ins.scoringBreakdown)),
    [draftData.managerInsights]
  );

  const managerByCol = useMemo(() => {
    const map = new Map<number, ManagerSeasonStats>();
    for (const m of season.managers) map.set(m.colIndex, m);
    return map;
  }, [season.managers]);

  const insightByCol = useMemo(() => {
    const map = new Map<number, (typeof draftData.managerInsights)[number]>();
    for (const ins of draftData.managerInsights) map.set(ins.colIndex, ins);
    return map;
  }, [draftData.managerInsights]);

  const baseCategories = detailMode === 'detailed' ? DETAILED_CATEGORIES : SIMPLE_CATEGORIES;

  const activeCategories = useMemo(() => {
    const filtered = baseCategories.filter((cat) => !hiddenCategoryIds.includes(cat.id));
    // Keep at least 3 axes so radar stays a valid polygon
    return filtered.length >= 3 ? filtered : baseCategories;
  }, [baseCategories, hiddenCategoryIds]);

  const statsMatrix = useMemo(() => {
    return baseCategories.map((cat) => {
      const perCol = new Map<number, { pts: number; val: number }>();
      let sumPts = 0;
      let sumVal = 0;
      let minPts = Infinity;
      let maxPts = -Infinity;
      let maxAbsPts = 0;

      for (const m of season.managers) {
        const bd = insightByCol.get(m.colIndex)?.scoringBreakdown;
        let pts = 0;
        let val = 0;
        if (bd) {
          for (const k of cat.keys) {
            pts += bd.points[k] ?? 0;
            val += bd.values[k] ?? 0;
          }
        }
        perCol.set(m.colIndex, { pts, val });
        sumPts += pts;
        sumVal += val;
        if (pts < minPts) minPts = pts;
        if (pts > maxPts) maxPts = pts;
        if (Math.abs(pts) > maxAbsPts) maxAbsPts = Math.abs(pts);
      }

      const count = Math.max(1, season.managers.length);
      const avgPts = sumPts / count;
      const avgVal = sumVal / count;

      return {
        cat,
        perCol,
        avgPts,
        avgVal,
        minPts: Number.isFinite(minPts) ? minPts : 0,
        maxPts: Number.isFinite(maxPts) ? maxPts : 0,
        maxAbsPts: Math.max(1, maxAbsPts),
      };
    });
  }, [baseCategories, insightByCol, season.managers]);

  const statsById = useMemo(() => {
    const map = new Map<string, (typeof statsMatrix)[number]>();
    for (const row of statsMatrix) map.set(row.cat.id, row);
    return map;
  }, [statsMatrix]);

  if (!hasBreakdown) return null;

  const primaryMgr = managerByCol.get(primaryCol) ?? season.managers[0];
  const primaryColor = managerColors[primaryMgr.colIndex % managerColors.length];

  const vsMgr = typeof vsSelection === 'number' ? managerByCol.get(vsSelection) ?? null : null;
  const vsColor =
    vsSelection === 'avg'
      ? '#0EA5E9'
      : vsMgr
      ? managerColors[vsMgr.colIndex % managerColors.length]
      : '#94A3B8';
  const vsLabel =
    vsSelection === 'avg' ? 'League Avg' : vsMgr ? vsMgr.teamName || vsMgr.name : null;
  const vsShortLabel = vsSelection === 'avg' ? 'AVG' : vsMgr ? getInitials(vsMgr.name) : null;

  const getSeriesValues = (catId: string) => {
    const entry = statsById.get(catId);
    if (!entry) {
      return {
        primaryPts: 0,
        primaryVal: 0,
        vsPts: 0,
        vsVal: 0,
        primaryNorm: 0,
        vsNorm: 0,
        minPts: 0,
        maxPts: 0,
        maxAbsPts: 1,
      };
    }
    const pRec = entry.perCol.get(primaryMgr.colIndex) ?? { pts: 0, val: 0 };
    const vRec =
      vsSelection === 'avg'
        ? { pts: entry.avgPts, val: entry.avgVal }
        : vsMgr
        ? entry.perCol.get(vsMgr.colIndex) ?? { pts: 0, val: 0 }
        : { pts: 0, val: 0 };

    const span = entry.maxPts - entry.minPts;
    const norm = (val: number) => {
      if (span <= 0) return 0.5;
      return Math.max(0, Math.min(1, (val - entry.minPts) / span));
    };

    return {
      primaryPts: pRec.pts,
      primaryVal: pRec.val,
      vsPts: vRec.pts,
      vsVal: vRec.val,
      primaryNorm: norm(pRec.pts),
      vsNorm: norm(vRec.pts),
      minPts: entry.minPts,
      maxPts: entry.maxPts,
      maxAbsPts: entry.maxAbsPts,
    };
  };

  const primaryTotalPts = activeCategories.reduce(
    (acc, cat) => acc + getSeriesValues(cat.id).primaryPts,
    0
  );
  const vsTotalPts =
    vsSelection !== 'none'
      ? activeCategories.reduce((acc, cat) => acc + getSeriesValues(cat.id).vsPts, 0)
      : 0;

  const toggleCategoryVisibility = (catId: string) => {
    setHiddenCategoryIds((prev) => {
      if (prev.includes(catId)) {
        return prev.filter((id) => id !== catId);
      }
      const remaining = baseCategories.filter(
        (c) => !prev.includes(c.id) && c.id !== catId
      ).length;
      if (remaining < 3) return prev;
      return [...prev, catId];
    });
  };

  // Radar geometry (560x430 SVG canvas with generous label space)
  const cx = 280;
  const cy = 212;
  const radius = 136;
  const rings = [0.25, 0.5, 0.75, 1];
  const n = activeCategories.length;

  const polarPoint = (index: number, rFraction: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
    return {
      x: cx + Math.cos(angle) * radius * rFraction,
      y: cy + Math.sin(angle) * radius * rFraction,
      angle,
    };
  };

  const buildPolygonPoints = (getNorm: (catId: string) => number) =>
    activeCategories
      .map((cat, idx) => {
        const pt = polarPoint(idx, getNorm(cat.id));
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  const primaryPolygon = buildPolygonPoints((id) => getSeriesValues(id).primaryNorm);
  const vsPolygon =
    vsSelection !== 'none' ? buildPolygonPoints((id) => getSeriesValues(id).vsNorm) : '';

  const hoveredCat =
    activeCategoryId ? activeCategories.find((c) => c.id === activeCategoryId) ?? null : null;
  const hoveredData = hoveredCat ? getSeriesValues(hoveredCat.id) : null;

  const customHiddenCount = baseCategories.filter((c) => hiddenCategoryIds.includes(c.id)).length;

  return (
    <section className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1627] flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          {chartMode === 'radar' ? (
            <RadarIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">How Points Scored</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {chartMode === 'radar'
                ? `League-relative strengths (outer ring = league best, GW 1–${draftData.latestSyncedGw})`
                : `Starting XI FPL points by scoring category (GW 1–${draftData.latestSyncedGw})`}
            </p>
          </div>
        </div>

        {/* Bars | Radar toggle */}
        <div
          className="inline-flex p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131C2E] border border-slate-300/70 dark:border-slate-700"
          role="tablist"
          aria-label="How points scored chart view"
        >
          {(
            [
              { id: 'bars', label: 'Bars' },
              { id: 'radar', label: 'Radar' },
            ] as { id: ChartMode; label: string }[]
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={chartMode === mode.id}
              onClick={() => setChartMode(mode.id)}
              className={`min-h-[32px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                chartMode === mode.id
                  ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Controls Strip */}
      <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131C2E] space-y-2.5">
        {/* Row 1: Manager & Vs chips */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Primary Manager Selector */}
          <label className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-xl bg-sky-600 dark:bg-sky-600/90 text-white text-xs font-semibold shadow-xs cursor-pointer">
            <span
              className="w-2.5 h-2.5 rounded-xs border border-white/60 shrink-0"
              style={{ backgroundColor: primaryColor }}
            />
            <span className="opacity-85">Manager ·</span>
            <select
              value={primaryMgr.colIndex}
              onChange={(e) => {
                const nextCol = Number(e.target.value);
                setPrimaryCol(nextCol);
                if (vsSelection === nextCol) {
                  setVsSelection('avg');
                }
              }}
              aria-label="Select primary manager"
              className="bg-transparent text-white font-bold focus:outline-none cursor-pointer pr-1 [&>option]:text-slate-900"
            >
              {season.managers.map((m) => (
                <option key={m.colIndex} value={m.colIndex}>
                  {m.teamName || m.name} ({m.name})
                </option>
              ))}
            </select>
          </label>

          {/* Vs Comparison Selector */}
          {vsSelection === 'none' ? (
            <button
              type="button"
              onClick={() => setVsSelection('avg')}
              className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-sky-500 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Compare Vs</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 pl-3 pr-1.5 min-h-[34px] rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold border border-slate-700/80">
              <span
                className="w-2.5 h-2.5 rounded-xs border border-white/60 shrink-0"
                style={{ backgroundColor: vsColor }}
              />
              <span className="opacity-80">Vs ·</span>
              <select
                value={String(vsSelection)}
                onChange={(e) => {
                  const raw = e.target.value;
                  setVsSelection(raw === 'avg' ? 'avg' : Number(raw));
                }}
                aria-label="Select comparison manager"
                className="bg-transparent text-white font-bold focus:outline-none cursor-pointer pr-1 [&>option]:text-slate-900"
              >
                <option value="avg">League Average</option>
                {season.managers
                  .filter((m) => m.colIndex !== primaryMgr.colIndex)
                  .map((m) => (
                    <option key={m.colIndex} value={m.colIndex}>
                      {m.teamName || m.name} ({m.name})
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => setVsSelection('none')}
                aria-label="Remove comparison"
                title="Remove comparison"
                className="p-1 rounded-lg hover:bg-white/15 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Row 2: Simple | Detailed + Stats toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-[#0E1627] border border-slate-200 dark:border-slate-800"
            role="tablist"
            aria-label="Scoring breakdown detail level"
          >
            {(
              [
                { id: 'simple', label: 'Simple' },
                { id: 'detailed', label: 'Detailed' },
              ] as { id: DetailMode; label: string }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={detailMode === mode.id}
                onClick={() => {
                  setDetailMode(mode.id);
                  setActiveCategoryId(null);
                }}
                className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  detailMode === mode.id
                    ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowStatsPanel((v) => !v)}
            aria-expanded={showStatsPanel}
            className={`inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
              showStatsPanel
                ? 'bg-sky-500/12 border-sky-500/40 text-sky-700 dark:text-sky-300'
                : 'bg-white dark:bg-[#0E1627] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-sky-400'
            }`}
          >
            <Plus
              className={`w-3.5 h-3.5 transition-transform ${showStatsPanel ? 'rotate-45' : ''}`}
            />
            <span>Stats</span>
            {customHiddenCount > 0 && (
              <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                {activeCategories.length}/{baseCategories.length}
              </span>
            )}
          </button>

          {customHiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setHiddenCategoryIds([])}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <RotateCcw className="w-3 h-3" />
              Reset axes
            </button>
          )}
        </div>
      </div>

      {/* Main Chart Body */}
      <div className="p-4">
        {chartMode === 'radar' ? (
          <div className="space-y-3">
            {/* Interactive Stat Readout Strip */}
            <div className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0E1627] border border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between flex-wrap gap-2 text-xs">
              {hoveredCat && hoveredData ? (
                <>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {hoveredCat.label}:
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-num font-bold text-slate-800 dark:text-slate-100">
                      <span
                        className="w-2 h-2 rounded-xs inline-block"
                        style={{ backgroundColor: primaryColor }}
                      />
                      {formatPts(hoveredData.primaryPts)} pts
                      {detailMode === 'detailed' && (
                        <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          ({Math.round(hoveredData.primaryVal)}
                          {hoveredCat.unitLabel ? ` ${hoveredCat.unitLabel}` : ''})
                        </span>
                      )}
                    </span>
                    {vsSelection !== 'none' && (
                      <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-slate-600 dark:text-slate-300">
                        <span className="text-slate-400">vs</span>
                        <span
                          className="w-2 h-2 rounded-xs inline-block"
                          style={{ backgroundColor: vsColor }}
                        />
                        {formatPts(hoveredData.vsPts)} pts
                        {detailMode === 'detailed' && (
                          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            ({Math.round(hoveredData.vsVal)}
                            {hoveredCat.unitLabel ? ` ${hoveredCat.unitLabel}` : ''})
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                    League range: {formatPts(hoveredData.minPts)} to {formatPts(hoveredData.maxPts)}
                  </span>
                </>
              ) : (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tap or hover any axis label or point to inspect exact FPL points and league range
                </span>
              )}
            </div>

            {/* SVG Radar */}
            <div className="w-full max-w-[580px] mx-auto">
              <svg
                viewBox="0 0 560 424"
                className="w-full h-auto select-none overflow-visible"
                role="img"
                aria-label={`Radar chart comparing how ${primaryMgr.name} scored points`}
              >
                {/* Concentric Web Rings */}
                {rings.map((r) => {
                  const pts = activeCategories
                    .map((_, idx) => {
                      const p = polarPoint(idx, r);
                      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <polygon
                      key={r}
                      points={pts}
                      fill="none"
                      className="stroke-slate-300/80 dark:stroke-slate-700/80"
                      strokeWidth={r === 1 ? 1.25 : 0.9}
                    />
                  );
                })}

                {/* Radial Spokes */}
                {activeCategories.map((cat, idx) => {
                  const outer = polarPoint(idx, 1);
                  const isFocused = activeCategoryId === cat.id;
                  return (
                    <line
                      key={cat.id}
                      x1={cx}
                      y1={cy}
                      x2={outer.x}
                      y2={outer.y}
                      className={
                        isFocused
                          ? 'stroke-emerald-500 dark:stroke-emerald-400'
                          : 'stroke-slate-300/75 dark:stroke-slate-700/75'
                      }
                      strokeWidth={isFocused ? 1.75 : 0.9}
                    />
                  );
                })}

                {/* Comparison Polygon (drawn first so primary stays vivid on top) */}
                {vsSelection !== 'none' && vsPolygon && (
                  <polygon
                    points={vsPolygon}
                    fill={vsColor}
                    fillOpacity={0.22}
                    stroke={vsColor}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                )}

                {/* Primary Polygon */}
                <polygon
                  points={primaryPolygon}
                  fill={primaryColor}
                  fillOpacity={0.28}
                  stroke={primaryColor}
                  strokeWidth={2.25}
                  strokeLinejoin="round"
                />

                {/* Interactive Vertices & Axis Labels */}
                {activeCategories.map((cat, idx) => {
                  const vals = getSeriesValues(cat.id);
                  const pPt = polarPoint(idx, vals.primaryNorm);
                  const vPt = polarPoint(idx, vals.vsNorm);
                  const labelPt = polarPoint(idx, 1.15);
                  const cos = Math.cos(labelPt.angle);
                  const sin = Math.sin(labelPt.angle);
                  const textAnchor =
                    Math.abs(cos) < 0.14 ? 'middle' : cos > 0 ? 'start' : 'end';
                  const dy = sin > 0.5 ? '0.75em' : sin < -0.5 ? '-0.15em' : '0.32em';
                  const isFocused = activeCategoryId === cat.id;

                  return (
                    <g
                      key={cat.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveCategoryId(cat.id)}
                      onMouseLeave={() => setActiveCategoryId(null)}
                      onClick={() =>
                        setActiveCategoryId((prev) => (prev === cat.id ? null : cat.id))
                      }
                    >
                      {vsSelection !== 'none' && (
                        <circle
                          cx={vPt.x}
                          cy={vPt.y}
                          r={isFocused ? 4.5 : 2.75}
                          fill={vsColor}
                          stroke="#ffffff"
                          strokeWidth={1.25}
                        />
                      )}
                      <circle
                        cx={pPt.x}
                        cy={pPt.y}
                        r={isFocused ? 5 : 3}
                        fill={primaryColor}
                        stroke="#ffffff"
                        strokeWidth={1.25}
                      />
                      <text
                        x={labelPt.x}
                        y={labelPt.y}
                        textAnchor={textAnchor}
                        dy={dy}
                        className={`text-[11px] sm:text-[12px] transition-colors ${
                          isFocused
                            ? 'fill-slate-900 dark:fill-white font-bold'
                            : 'fill-slate-600 dark:fill-slate-300 font-medium'
                        }`}
                      >
                        {cat.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Bottom Legend */}
            <div className="flex items-center justify-center flex-wrap gap-5 pt-1 text-xs">
              <button
                type="button"
                onClick={() => onSelectManager(primaryMgr)}
                className="inline-flex items-center gap-2 hover:underline"
              >
                <span
                  className="w-3.5 h-3.5 rounded-xs shrink-0"
                  style={{ backgroundColor: primaryColor }}
                />
                <span className="font-bold text-slate-900 dark:text-white">
                  {getInitials(primaryMgr.name)}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {primaryMgr.name} ({Math.round(primaryTotalPts)} pts)
                </span>
              </button>

              {vsSelection !== 'none' && vsLabel && vsShortLabel && (
                <button
                  type="button"
                  disabled={!vsMgr}
                  onClick={() => vsMgr && onSelectManager(vsMgr)}
                  className={`inline-flex items-center gap-2 ${vsMgr ? 'hover:underline' : ''}`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-xs shrink-0"
                    style={{ backgroundColor: vsColor }}
                  />
                  <span className="font-bold text-slate-900 dark:text-white">{vsShortLabel}</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {vsMgr ? vsMgr.name : 'League Avg'} ({Math.round(vsTotalPts)} pts)
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* BARS VIEW */
          <div className="space-y-3">
            {/* Compact Legend */}
            <div className="flex items-center justify-between flex-wrap gap-2 text-xs pb-1">
              <div className="flex items-center gap-4 flex-wrap">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  <span
                    className="w-3 h-3 rounded-xs inline-block"
                    style={{ backgroundColor: primaryColor }}
                  />
                  {primaryMgr.name}
                  <span className="font-mono-num text-slate-500 dark:text-slate-400">
                    ({Math.round(primaryTotalPts)} pts)
                  </span>
                </span>
                {vsSelection !== 'none' && vsLabel && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                    <span
                      className="w-3 h-3 rounded-xs inline-block"
                      style={{ backgroundColor: vsColor }}
                    />
                    {vsMgr ? vsMgr.name : 'League Avg'}
                    <span className="font-mono-num text-slate-500 dark:text-slate-400">
                      ({Math.round(vsTotalPts)} pts)
                    </span>
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Scaled to league max per category
              </span>
            </div>

            <div className="space-y-2.5">
              {activeCategories.map((cat) => {
                const v = getSeriesValues(cat.id);
                const pWidth =
                  v.maxAbsPts > 0
                    ? Math.max(v.primaryPts === 0 ? 0 : 2.5, (Math.abs(v.primaryPts) / v.maxAbsPts) * 100)
                    : 0;
                const vWidth =
                  v.maxAbsPts > 0
                    ? Math.max(v.vsPts === 0 ? 0 : 2.5, (Math.abs(v.vsPts) / v.maxAbsPts) * 100)
                    : 0;
                const diff = v.primaryPts - v.vsPts;

                return (
                  <div
                    key={cat.id}
                    className="p-2.5 rounded-xl bg-slate-50/75 dark:bg-[#0E1627]/70 border border-slate-200/70 dark:border-slate-800/70 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {cat.label}
                        {cat.isDeduction && (
                          <span className="ml-1.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                            (deduction)
                          </span>
                        )}
                      </span>
                      {vsSelection !== 'none' && (
                        <span
                          className={`font-mono-num text-[11px] font-bold ${
                            diff > 0.05
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : diff < -0.05
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {diff > 0.05
                            ? `+${Math.round(diff * 10) / 10} edge`
                            : diff < -0.05
                            ? `${Math.round(diff * 10) / 10}`
                            : 'Level'}
                        </span>
                      )}
                    </div>

                    {/* Primary Bar */}
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                        {getInitials(primaryMgr.name)}
                      </span>
                      <div className="flex-1 h-3 rounded bg-slate-200/70 dark:bg-slate-800/90 overflow-hidden">
                        <div
                          className="h-full rounded transition-all duration-300"
                          style={{ width: `${pWidth}%`, backgroundColor: primaryColor }}
                        />
                      </div>
                      <span
                        className={`w-16 text-right font-mono-num text-xs font-bold ${
                          v.primaryPts < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {formatPts(v.primaryPts)}
                      </span>
                    </div>

                    {/* Vs Bar */}
                    {vsSelection !== 'none' && vsShortLabel && (
                      <div className="flex items-center gap-2">
                        <span className="w-10 text-[10px] font-semibold text-slate-400 dark:text-slate-500 truncate">
                          {vsShortLabel}
                        </span>
                        <div className="flex-1 h-2.5 rounded bg-slate-200/60 dark:bg-slate-800/70 overflow-hidden">
                          <div
                            className="h-full rounded opacity-80 transition-all duration-300"
                            style={{ width: `${vWidth}%`, backgroundColor: vsColor }}
                          />
                        </div>
                        <span
                          className={`w-16 text-right font-mono-num text-[11px] font-semibold ${
                            v.vsPts < 0
                              ? 'text-rose-500 dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {formatPts(v.vsPts)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Expandable + Stats Customizer & Exact Table */}
        {showStatsPanel && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            {/* Stat Visibility Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Included Categories (min 3)
                </span>
                {customHiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setHiddenCategoryIds([])}
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Show all
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {baseCategories.map((cat) => {
                  const enabled = !hiddenCategoryIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategoryVisibility(cat.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        enabled
                          ? 'bg-sky-500/12 border-sky-500/40 text-sky-800 dark:text-sky-200'
                          : 'bg-slate-100 dark:bg-[#0E1627] border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 line-through'
                      }`}
                    >
                      {enabled && <Check className="w-3 h-3 shrink-0" />}
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Exact Points & Raw Stat Breakdown Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#0E1627] border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-3 py-2 text-left font-semibold">Category</th>
                    <th className="px-3 py-2 text-right font-semibold">{primaryMgr.name}</th>
                    {vsSelection !== 'none' && (
                      <>
                        <th className="px-3 py-2 text-right font-semibold">
                          {vsMgr ? vsMgr.name : 'League Avg'}
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">Diff</th>
                      </>
                    )}
                    <th className="px-3 py-2 text-right font-semibold hidden sm:table-cell">
                      Lg Best
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                  {activeCategories.map((cat) => {
                    const v = getSeriesValues(cat.id);
                    const diff = v.primaryPts - v.vsPts;
                    return (
                      <tr
                        key={cat.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                          {cat.label}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num">
                          <span
                            className={`font-bold ${
                              v.primaryPts < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {formatPts(v.primaryPts)}
                          </span>
                          {detailMode === 'detailed' && (
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({Math.round(v.primaryVal)})
                            </span>
                          )}
                        </td>
                        {vsSelection !== 'none' && (
                          <>
                            <td className="px-3 py-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              <span>{formatPts(v.vsPts)}</span>
                              {detailMode === 'detailed' && (
                                <span className="ml-1 text-[10px] text-slate-400">
                                  ({Math.round(v.vsVal)})
                                </span>
                              )}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-mono-num font-bold ${
                                diff > 0.05
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : diff < -0.05
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {formatPts(diff)}
                            </td>
                          </>
                        )}
                        <td className="px-3 py-2 text-right font-mono-num text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                          {formatPts(v.maxPts)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
