import { useEffect, useMemo, useState } from 'react';
import { ComputedSeason, ordinal } from '../utils/calculations';

interface PositionChartProps {
  season: ComputedSeason;
  pinnedManager: string | null;
}

const LINE_COLORS = [
  '#10B981', // emerald
  '#3B82F6', // blue
  '#F59E0B', // amber
  '#EF4444', // red
  '#8B5CF6', // violet
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#F97316', // orange
  '#84CC16', // lime
  '#14B8A6', // teal
  '#6366F1', // indigo
  '#EAB308', // yellow
];

export function PositionChart({ season, pinnedManager }: PositionChartProps) {
  const playedGws = useMemo(
    () => season.gameweeks.filter((g) => g.played).map((g) => g.gw),
    [season.gameweeks]
  );

  const [selectedCols, setSelectedCols] = useState<number[]>([]);
  const [inspectGw, setInspectGw] = useState<number | null>(null);

  useEffect(() => {
    setSelectedCols([]);
    setInspectGw(null);
  }, [season.id]);

  const sortedManagers = useMemo(
    () => [...season.managers].sort((a, b) => a.rank - b.rank || b.totalPoints - a.totalPoints),
    [season.managers]
  );

  const toggleManagerSelection = (colIndex: number) => {
    setSelectedCols((prev) =>
      prev.includes(colIndex) ? prev.filter((c) => c !== colIndex) : [...prev, colIndex]
    );
  };

  if (season.config.type !== 'full' || playedGws.length < 2) {
    return null;
  }

  const hasSelection = selectedCols.length > 0;

  const totalManagers = season.managers.length;
  const gwCount = playedGws.length;

  // SVG coordinate system
  const width = 760;
  const height = Math.max(220, totalManagers * 28 + 44);
  const padLeft = 36;
  const padRight = 92;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (gwIdx: number) =>
    gwCount === 1 ? padLeft + plotW / 2 : padLeft + (gwIdx / (gwCount - 1)) * plotW;

  const getY = (rank: number) => {
    if (totalManagers <= 1) return padTop + plotH / 2;
    return padTop + ((rank - 1) / (totalManagers - 1)) * plotH;
  };

  // Assign stable color by current rank order so top managers get bold primary colors
  const colorByCol = new Map<number, string>();
  sortedManagers.forEach((mgr, i) => {
    colorByCol.set(mgr.colIndex, LINE_COLORS[i % LINE_COLORS.length]);
  });

  const activeGw = inspectGw ?? playedGws[playedGws.length - 1];
  const activeGwIdx = Math.max(0, playedGws.indexOf(activeGw));

  // Prevent right-side end labels from colliding if managers are tied on rank
  const endLabelOffsets = new Map<number, number>();
  const rankUsage = new Map<number, number>();
  sortedManagers.forEach((mgr) => {
    const lastRank = mgr.rankHistory[playedGws[playedGws.length - 1] - 1] ?? mgr.rank;
    const count = rankUsage.get(lastRank) ?? 0;
    rankUsage.set(lastRank, count + 1);
    endLabelOffsets.set(mgr.colIndex, count * 11);
  });

  const xTickStep = gwCount <= 12 ? 1 : gwCount <= 24 ? 2 : 4;

  return (
    <section className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
            League Position Race
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Tap one or more managers to compare paths · Hover or tap a gameweek to inspect
          </p>
        </div>

        <div className="flex items-center gap-2.5 text-xs font-mono-num text-slate-600 dark:text-slate-400">
          <span>
            Viewing:{' '}
            <strong className="text-slate-900 dark:text-white">GW {activeGw}</strong>
          </span>
          {hasSelection && (
            <button
              type="button"
              onClick={() => setSelectedCols([])}
              className="font-sans text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Show all ({selectedCols.length} selected)
            </button>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 shadow-xs dark:shadow-none space-y-3">
        {/* Multi-Select Manager Toggle Legend */}
        <div className="flex items-center flex-wrap gap-1.5">
          {sortedManagers.map((mgr) => {
            const color = colorByCol.get(mgr.colIndex) ?? LINE_COLORS[0];
            const isSelected = selectedCols.includes(mgr.colIndex);
            const isDimmed = hasSelection && !isSelected;
            const rankAtActive = mgr.rankHistory[activeGw - 1] ?? mgr.rank;
            const isPinned = pinnedManager === mgr.name;

            return (
              <button
                key={mgr.colIndex}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleManagerSelection(mgr.colIndex)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  isSelected
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white font-semibold'
                    : isDimmed
                    ? 'bg-slate-50 dark:bg-[#0F1728] border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-60 hover:opacity-100'
                    : isPinned
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 text-slate-900 dark:text-white'
                    : 'bg-slate-50 dark:bg-[#0F1728] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span>{mgr.name}</span>
                <span className="font-mono-num text-[11px] opacity-75">
                  {ordinal(rankAtActive)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Interactive SVG Chart */}
        <div className="overflow-x-auto no-scrollbar">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[540px] h-auto select-none"
            role="img"
            aria-label={`League position progression chart across ${gwCount} gameweeks`}
            onMouseLeave={() => setInspectGw(null)}
          >
            {/* Horizontal rank gridlines */}
            {Array.from({ length: totalManagers }, (_, idx) => {
              const rank = idx + 1;
              const y = getY(rank);
              return (
                <g key={rank}>
                  <line
                    x1={padLeft}
                    x2={padLeft + plotW}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeWidth={rank === 1 ? 1.2 : 0.8}
                    strokeDasharray={rank === 1 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                    className={
                      rank === 1
                        ? 'fill-amber-600 dark:fill-amber-400 font-bold'
                        : 'fill-slate-400 dark:fill-slate-500'
                    }
                  >
                    {rank}
                  </text>
                </g>
              );
            })}

            {/* Active inspected GW vertical guide */}
            <line
              x1={getX(activeGwIdx)}
              x2={getX(activeGwIdx)}
              y1={padTop - 6}
              y2={padTop + plotH + 6}
              stroke="currentColor"
              className="text-emerald-500/40 dark:text-emerald-400/35"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />

            {/* X-axis GW labels */}
            {playedGws.map((gw, idx) => {
              const showTick =
                idx === 0 || idx === gwCount - 1 || (idx + 1) % xTickStep === 0;
              if (!showTick) return null;
              return (
                <text
                  key={gw}
                  x={getX(idx)}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  className={
                    gw === activeGw
                      ? 'fill-emerald-700 dark:fill-emerald-400 font-bold'
                      : 'fill-slate-400 dark:fill-slate-500'
                  }
                >
                  {gw}
                </text>
              );
            })}

            {/* Manager position lines (draw dimmed first, selected last so they render on top) */}
            {[...sortedManagers]
              .sort((a, b) => {
                const af = selectedCols.includes(a.colIndex) ? 1 : 0;
                const bf = selectedCols.includes(b.colIndex) ? 1 : 0;
                return af - bf;
              })
              .map((mgr) => {
                const color = colorByCol.get(mgr.colIndex) ?? LINE_COLORS[0];
                const isSelected = selectedCols.includes(mgr.colIndex);
                const isDimmed = hasSelection && !isSelected;

                const points = playedGws
                  .map((gw, idx) => {
                    const r = mgr.rankHistory[gw - 1];
                    if (r === null || r === undefined) return null;
                    return { gw, x: getX(idx), y: getY(r), rank: r };
                  })
                  .filter((p): p is { gw: number; x: number; y: number; rank: number } => p !== null);

                if (points.length === 0) return null;

                const pathD = points
                  .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                  .join(' ');
                const lastPt = points[points.length - 1];
                const activePt = points.find((p) => p.gw === activeGw) ?? lastPt;
                const labelOffset = endLabelOffsets.get(mgr.colIndex) ?? 0;

                return (
                  <g key={mgr.colIndex} opacity={isDimmed ? 0.14 : 1}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={color}
                      strokeWidth={isSelected ? 3.2 : 2.1}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {isSelected &&
                      points.map((p) => (
                        <circle
                          key={p.gw}
                          cx={p.x}
                          cy={p.y}
                          r={p.gw === activeGw ? 5 : 3.2}
                          fill={color}
                          stroke="white"
                          strokeWidth="1.5"
                        />
                      ))}
                    {!isSelected && (
                      <circle
                        cx={activePt.x}
                        cy={activePt.y}
                        r={3.5}
                        fill={color}
                      />
                    )}
                    <text
                      x={padLeft + plotW + 8}
                      y={lastPt.y + 4 + labelOffset}
                      fontSize="11"
                      fontWeight={isSelected ? 700 : 600}
                      fill={color}
                    >
                      {mgr.name}
                    </text>
                  </g>
                );
              })}

            {/* Invisible interactive hover/tap columns per GW */}
            {playedGws.map((gw, idx) => {
              const x = getX(idx);
              const colW = gwCount > 1 ? plotW / (gwCount - 1) : plotW;
              return (
                <rect
                  key={`hit-${gw}`}
                  x={x - colW / 2}
                  y={padTop - 8}
                  width={colW}
                  height={plotH + 16}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setInspectGw(gw)}
                  onClick={() => setInspectGw(gw)}
                />
              );
            })}
          </svg>
        </div>
      </div>
    </section>
  );
}
